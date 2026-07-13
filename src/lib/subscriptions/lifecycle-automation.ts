import { NotificationChannel, NotificationType, TenantStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { reconcilePendingPixPayments } from '@/lib/payments/mercado-pago-reconcile'
import { processMatureTenantReferralRewards } from '@/lib/referrals/tenant-referral-rewards'

type SubscriptionAutomationInput = {
  graceDays?: number
  dryRun?: boolean
  limit?: number
}

export async function runSubscriptionLifecycleAutomation(input: SubscriptionAutomationInput = {}) {
  const graceDays = Math.max(1, Math.min(30, Number(input.graceDays || 3)))
  const limit = Math.max(10, Math.min(500, Number(input.limit || 200)))
  const dryRun = Boolean(input.dryRun)

  const now = new Date()
  const graceMs = graceDays * 24 * 60 * 60 * 1000
  const blockThreshold = new Date(now.getTime() - graceMs)

  const tenants = await prisma.tenant.findMany({
    where: {
      subscriptionEnds: { not: null },
      OR: [
        { status: TenantStatus.ACTIVE },
        { status: TenantStatus.SUSPENDED },
        { isBlocked: true },
      ],
    },
    select: {
      id: true,
      name: true,
      status: true,
      isBlocked: true,
      subscriptionPlan: true,
      subscriptionEnds: true,
    },
    orderBy: { subscriptionEnds: 'asc' },
    take: limit,
  })

  let suspended = 0
  let reactivated = 0
  let graceActive = 0
  let unchanged = 0
  let reminders24h = 0
  let remindersExpired = 0

  async function ensureReminder(args: {
    tenantId: string
    subscriptionPlan: string
    subscriptionEnds: Date
    stage: 'T24' | 'EXPIRED'
  }) {
    const since = new Date(now.getTime() - (args.stage === 'T24' ? 26 : 6) * 60 * 60 * 1000)
    const recent = await prisma.notification.findMany({
      where: {
        tenantId: args.tenantId,
        type: NotificationType.SYSTEM,
        channel: NotificationChannel.IN_APP,
        createdAt: { gte: since },
      },
      select: { title: true, message: true },
      take: 30,
      orderBy: { createdAt: 'desc' },
    })
    const marker = args.stage === 'T24' ? '[SUBSCRIPTION_T24]' : '[SUBSCRIPTION_EXPIRED]'
    if (recent.some((n) => n.message.includes(marker))) return false

    const isFree = args.subscriptionPlan === 'FREE'
    const title =
      args.stage === 'T24'
        ? isFree
          ? 'Fim do teste em menos de 24h'
          : 'Renovação em menos de 24h'
        : isFree
          ? 'Período de teste encerrado'
          : 'Mensalidade em atraso'
    const messageBase =
      args.stage === 'T24'
        ? isFree
          ? 'Seu teste grátis termina em menos de 24h. Escolha um plano para continuar usando o sistema sem interrupção.'
          : `Seu plano vence em menos de 24h (${args.subscriptionEnds.toLocaleDateString('pt-BR')}). Regularize para evitar bloqueio.`
        : isFree
          ? 'Seu período de teste terminou. Escolha um plano e finalize o pagamento para reativar imediatamente.'
          : `A renovação do seu plano venceu em ${args.subscriptionEnds.toLocaleDateString('pt-BR')}. Regularize o pagamento para liberar o acesso.`

    await prisma.notification.create({
      data: {
        tenantId: args.tenantId,
        type: NotificationType.SYSTEM,
        channel: NotificationChannel.IN_APP,
        title,
        message: `${messageBase} ${marker}`,
      },
    })
    return true
  }

  for (const tenant of tenants) {
    if (!tenant.subscriptionEnds) {
      unchanged += 1
      continue
    }

    const expired = tenant.subscriptionEnds < now
    const isFreeTrial = tenant.subscriptionPlan === 'FREE'
    const msToEnd = tenant.subscriptionEnds.getTime() - now.getTime()
    const shouldSuspend = isFreeTrial ? expired : tenant.subscriptionEnds < blockThreshold
    const shouldReactivate = tenant.subscriptionEnds >= now

    if (msToEnd > 0 && msToEnd <= 24 * 60 * 60 * 1000 && !dryRun) {
      const created = await ensureReminder({
        tenantId: tenant.id,
        subscriptionPlan: tenant.subscriptionPlan,
        subscriptionEnds: tenant.subscriptionEnds,
        stage: 'T24',
      })
      if (created) reminders24h += 1
    }

    if (expired && !shouldSuspend) {
      graceActive += 1
      if (!dryRun && tenant.status !== TenantStatus.ACTIVE) {
        await prisma.tenant.update({
          where: { id: tenant.id },
          data: { status: TenantStatus.ACTIVE, isBlocked: false, blockedReason: null },
        })
      }
      continue
    }

    if (shouldSuspend) {
      suspended += 1
      if (!dryRun) {
        const created = await ensureReminder({
          tenantId: tenant.id,
          subscriptionPlan: tenant.subscriptionPlan,
          subscriptionEnds: tenant.subscriptionEnds,
          stage: 'EXPIRED',
        })
        if (created) remindersExpired += 1
      }
      if (!dryRun) {
        const reason = isFreeTrial
          ? 'Período de teste expirado.'
          : `Assinatura vencida há mais de ${graceDays} dias.`
        await prisma.tenant.update({
          where: { id: tenant.id },
          data: {
            status: TenantStatus.SUSPENDED,
            isBlocked: true,
            blockedReason: reason,
          },
        })
      }
      continue
    }

    if (shouldReactivate && (tenant.status !== TenantStatus.ACTIVE || tenant.isBlocked)) {
      reactivated += 1
      if (!dryRun) {
        await prisma.tenant.update({
          where: { id: tenant.id },
          data: { status: TenantStatus.ACTIVE, isBlocked: false, blockedReason: null },
        })
      }
      continue
    }

    unchanged += 1
  }

  const paymentRetry = dryRun
    ? { checked: 0, approved: 0, failed: 0, skipped: 0 }
    : await reconcilePendingPixPayments()

  const tenantReferralRewards = dryRun
    ? { scanned: 0, credited: 0, cancelled: 0 }
    : await processMatureTenantReferralRewards(100)

  return {
    scanned: tenants.length,
    graceDays,
    dryRun,
    suspended,
    reactivated,
    graceActive,
    unchanged,
    reminders24h,
    remindersExpired,
    paymentRetry,
    tenantReferralRewards,
  }
}
