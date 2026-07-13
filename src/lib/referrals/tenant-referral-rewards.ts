import { createHash } from 'crypto'
import { Prisma, TenantReferralRewardStatus, TenantStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { createUniqueAffiliateCode } from '@/lib/affiliate/affiliate-code'
import { TENANT_REFERRAL_AUTO_NOTE } from '@/lib/affiliate/commercial-profile'

const REWARD_DAYS = 30
const QUALIFICATION_DELAY_DAYS = 7
const MAX_ACCUMULATED_DAYS = 365

function normalizeComparable(value: string | null | undefined): string {
  return String(value || '').trim().toLowerCase().replace(/\D/g, '') || String(value || '').trim().toLowerCase()
}

function buildIdempotencyKey(referredTenantId: string, paymentId: string | undefined): string {
  const raw = `${referredTenantId}|${paymentId || 'manual'}`
  return createHash('sha256').update(raw).digest('hex').slice(0, 40)
}

function addDays(base: Date, days: number): Date {
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000)
}

export async function ensureTenantReferralProfileForUser(userId: string): Promise<{
  code: string
  created: boolean
}> {
  const existing = await prisma.affiliateProfile.findUnique({
    where: { userId },
    select: { code: true },
  })
  if (existing?.code) return { code: existing.code, created: false }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, tenantId: true, isActive: true },
  })
  if (!user?.isActive || !user.tenantId) {
    throw new Error('Usuário não elegível para programa de indicação de lojistas.')
  }

  const code = await createUniqueAffiliateCode(async (candidate) => {
    const found = await prisma.affiliateProfile.findUnique({ where: { code: candidate } })
    return Boolean(found)
  })

  const profile = await prisma.affiliateProfile.create({
    data: {
      userId,
      code,
      // Perfil criado para lojista indicar lojista. Comissão financeira segue só para afiliados comerciais.
      commissionPercent: 0,
      isActive: true,
      notes: TENANT_REFERRAL_AUTO_NOTE,
    },
    select: { code: true },
  })

  return { code: profile.code, created: true }
}

export async function createPendingTenantReferralReward(input: {
  referredTenantId: string
  referredByUserId: string | null
  referralCode?: string | null
}): Promise<{ created: boolean; skippedReason?: string }> {
  if (!input.referredByUserId) return { created: false, skippedReason: 'no_referrer' }

  const [referredTenant, referrerUser, profile] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: input.referredTenantId },
      select: { id: true, email: true, phone: true, document: true },
    }),
    prisma.user.findUnique({
      where: { id: input.referredByUserId },
      select: {
        id: true,
        tenantId: true,
        email: true,
        phone: true,
        isActive: true,
        tenant: { select: { id: true, email: true, phone: true, document: true } },
      },
    }),
    prisma.affiliateProfile.findUnique({
      where: { userId: input.referredByUserId },
      select: { id: true },
    }),
  ])

  if (!referredTenant || !referrerUser?.isActive || !referrerUser.tenantId) {
    return { created: false, skippedReason: 'not_tenant_referrer' }
  }
  if (referrerUser.tenantId === referredTenant.id) {
    return { created: false, skippedReason: 'self_referral' }
  }

  const referrerTenant = referrerUser.tenant
  const emailMatch =
    referrerTenant?.email &&
    referredTenant.email &&
    referrerTenant.email.trim().toLowerCase() === referredTenant.email.trim().toLowerCase()
  const phoneMatch =
    normalizeComparable(referrerTenant?.phone) &&
    normalizeComparable(referrerTenant?.phone) === normalizeComparable(referredTenant.phone)
  const documentMatch =
    normalizeComparable(referrerTenant?.document) &&
    normalizeComparable(referrerTenant?.document) === normalizeComparable(referredTenant.document)

  const suspiciousReason = emailMatch
    ? 'same_email'
    : phoneMatch
      ? 'same_phone'
      : documentMatch
        ? 'same_document'
        : null

  try {
    await prisma.tenantReferralReward.create({
      data: {
        referrerTenantId: referrerUser.tenantId,
        referrerUserId: referrerUser.id,
        affiliateProfileId: profile?.id ?? null,
        referredTenantId: referredTenant.id,
        status: suspiciousReason
          ? TenantReferralRewardStatus.CANCELLED
          : TenantReferralRewardStatus.PENDING,
        rewardDays: REWARD_DAYS,
        notes: suspiciousReason
          ? `Indicação bloqueada por regra antiabuso: ${suspiciousReason}.`
          : `Aguardando primeiro pagamento aprovado do indicado. Código: ${input.referralCode || '-'}.`,
      },
    })
    return { created: true }
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return { created: false, skippedReason: 'duplicate' }
    }
    throw e
  }
}

export async function qualifyTenantReferralRewardForPayment(input: {
  referredTenantId: string
  paymentId?: string
}): Promise<{ qualified: boolean; reason?: string }> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: input.referredTenantId },
    select: { id: true, referredByUserId: true },
  })
  if (!tenant?.referredByUserId) return { qualified: false, reason: 'no_referrer' }

  await createPendingTenantReferralReward({
    referredTenantId: tenant.id,
    referredByUserId: tenant.referredByUserId,
  })

  const reward = await prisma.tenantReferralReward.findUnique({
    where: { referredTenantId: tenant.id },
    select: { id: true, status: true, qualifyingPaymentId: true },
  })
  if (!reward || reward.status !== TenantReferralRewardStatus.PENDING) {
    return { qualified: false, reason: reward?.status || 'not_found' }
  }
  if (reward.qualifyingPaymentId) {
    return { qualified: false, reason: 'already_qualified' }
  }

  const now = new Date()
  const eligibleAt = addDays(now, QUALIFICATION_DELAY_DAYS)
  await prisma.tenantReferralReward.update({
    where: { id: reward.id },
    data: {
      qualifyingPaymentId: input.paymentId || buildIdempotencyKey(tenant.id, undefined),
      qualifiedAt: now,
      eligibleAt,
      notes: `Primeiro pagamento aprovado. Bônus libera em ${QUALIFICATION_DELAY_DAYS} dias se não houver estorno/cancelamento.`,
    },
  })
  return { qualified: true }
}

export async function processMatureTenantReferralRewards(limit = 50): Promise<{
  scanned: number
  credited: number
  cancelled: number
}> {
  const now = new Date()
  const rewards = await prisma.tenantReferralReward.findMany({
    where: {
      status: TenantReferralRewardStatus.PENDING,
      eligibleAt: { lte: now },
      qualifyingPaymentId: { not: null },
    },
    orderBy: { eligibleAt: 'asc' },
    take: Math.max(1, Math.min(200, limit)),
    include: {
      referrerTenant: {
        select: {
          id: true,
          status: true,
          isBlocked: true,
          subscriptionEnds: true,
        },
      },
      referredTenant: {
        select: {
          id: true,
          status: true,
          subscriptionPlan: true,
        },
      },
    },
  })

  let credited = 0
  let cancelled = 0

  for (const reward of rewards) {
    if (
      reward.referrerTenant.isBlocked ||
      reward.referrerTenant.status === TenantStatus.BLOCKED ||
      reward.referrerTenant.status === TenantStatus.SUSPENDED
    ) {
      await prisma.tenantReferralReward.update({
        where: { id: reward.id },
        data: {
          status: TenantReferralRewardStatus.CANCELLED,
          notes: 'Bônus cancelado: loja indicadora bloqueada/suspensa no momento da liberação.',
        },
      })
      cancelled += 1
      continue
    }

    if (reward.referredTenant.subscriptionPlan === 'FREE') {
      await prisma.tenantReferralReward.update({
        where: { id: reward.id },
        data: {
          status: TenantReferralRewardStatus.CANCELLED,
          notes: 'Bônus cancelado: indicado não permaneceu com plano pago após a janela de validação.',
        },
      })
      cancelled += 1
      continue
    }

    const beforeEnd = reward.referrerTenant.subscriptionEnds
    const base = beforeEnd && beforeEnd > now ? beforeEnd : now
    const cap = addDays(now, MAX_ACCUMULATED_DAYS)
    const desiredAfter = addDays(base, reward.rewardDays)
    const afterEnd = desiredAfter > cap ? cap : desiredAfter
    const creditedDays = Math.floor((afterEnd.getTime() - base.getTime()) / (24 * 60 * 60 * 1000))

    if (creditedDays <= 0) {
      await prisma.tenantReferralReward.update({
        where: { id: reward.id },
        data: {
          status: TenantReferralRewardStatus.CANCELLED,
          notes: `Bônus não aplicado: limite de ${MAX_ACCUMULATED_DAYS} dias acumulados atingido.`,
        },
      })
      cancelled += 1
      continue
    }

    await prisma.$transaction(async (tx) => {
      const updated = await tx.tenantReferralReward.updateMany({
        where: { id: reward.id, status: TenantReferralRewardStatus.PENDING },
        data: {
          status: TenantReferralRewardStatus.APPROVED,
          creditedAt: now,
          subscriptionEndsBefore: beforeEnd,
          subscriptionEndsAfter: afterEnd,
          rewardDays: creditedDays,
          notes:
            creditedDays === REWARD_DAYS
              ? 'Bônus de indicação creditado.'
              : `Bônus creditado parcialmente (${creditedDays} dias) por limite de acumulação.`,
        },
      })
      if (updated.count === 0) return
      await tx.tenant.update({
        where: { id: reward.referrerTenantId },
        data: {
          status: TenantStatus.ACTIVE,
          isBlocked: false,
          blockedReason: null,
          subscriptionEnds: afterEnd,
        },
      })
    })
    credited += 1
  }

  return { scanned: rewards.length, credited, cancelled }
}

export async function reverseTenantReferralRewardForPayment(paymentId: string): Promise<{ reversed: boolean }> {
  const pid = String(paymentId || '').trim()
  if (!pid) return { reversed: false }

  const reward = await prisma.tenantReferralReward.findUnique({
    where: { qualifyingPaymentId: pid },
    include: { referrerTenant: { select: { subscriptionEnds: true } } },
  })
  if (!reward) return { reversed: false }

  if (reward.status === TenantReferralRewardStatus.PENDING) {
    await prisma.tenantReferralReward.update({
      where: { id: reward.id },
      data: {
        status: TenantReferralRewardStatus.REVERSED,
        reversedAt: new Date(),
        notes: 'Bônus revertido antes do crédito por estorno/cancelamento do pagamento do indicado.',
      },
    })
    return { reversed: true }
  }

  if (reward.status !== TenantReferralRewardStatus.APPROVED || !reward.creditedAt) {
    return { reversed: false }
  }

  const now = new Date()
  const currentEnd = reward.referrerTenant.subscriptionEnds
  const fallbackEnd = reward.subscriptionEndsBefore
  const nextEnd =
    currentEnd && currentEnd > now
      ? addDays(currentEnd, -Math.max(1, reward.rewardDays))
      : fallbackEnd

  await prisma.$transaction([
    prisma.tenant.update({
      where: { id: reward.referrerTenantId },
      data: { subscriptionEnds: nextEnd },
    }),
    prisma.tenantReferralReward.update({
      where: { id: reward.id },
      data: {
        status: TenantReferralRewardStatus.REVERSED,
        reversedAt: now,
        notes: 'Bônus revertido por estorno/cancelamento do pagamento do indicado.',
      },
    }),
  ])

  return { reversed: true }
}
