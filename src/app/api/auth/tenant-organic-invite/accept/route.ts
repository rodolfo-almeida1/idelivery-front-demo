import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma/client'
import { hashTenantOrganicInviteToken } from '@/lib/auth/tenant-organic-invite'
import { sendBrevoTransactionalEmail } from '@/lib/email/brevo-transactional'
import { normalizeLoginEmail } from '@/lib/auth/credentials-login-shared'
import { rateLimiter } from '@/lib/security/rate-limiter'

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function getRequestIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for') || ''
  const first = forwarded.split(',')[0]?.trim()
  return first || req.headers.get('x-real-ip') || 'unknown'
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const token = String(body?.token || '').trim()
    const newPassword = String(body?.newPassword || '')

    if (!token || token.length < 10) {
      return NextResponse.json({ ok: false, error: 'Token inválido.' }, { status: 400 })
    }
    if (newPassword.length < 6) {
      return NextResponse.json({ ok: false, error: 'A senha deve ter pelo menos 6 caracteres.' }, { status: 400 })
    }

    const ip = getRequestIp(request)
    const rl = rateLimiter.check(`tenant-invite-accept:${ip}`, { windowMs: 60_000, max: 15 })
    if (!rl.allowed) {
      return NextResponse.json({ ok: false, error: 'Muitas tentativas. Aguarde 1 minuto.' }, { status: 429 })
    }

    const hash = hashTenantOrganicInviteToken(token)
    const now = new Date()

    const user = await prisma.user.findFirst({
      where: {
        passwordInviteTokenHash: hash,
        passwordInviteExpiresAt: { gt: now },
        password: null,
        role: 'TENANT_OWNER',
      },
      include: {
        tenant: { select: { id: true, name: true, subscriptionPlan: true, subscriptionEnds: true } },
      },
    })

    if (!user) {
      return NextResponse.json({ ok: false, error: 'Convite inválido ou expirado.' }, { status: 400 })
    }

    const hashed = await bcrypt.hash(newPassword, 10)
    const trialIntakeAcquisition =
      user.tenantId != null
        ? await prisma.tenantAcquisition.findFirst({
            where: { tenantId: user.tenantId, source: 'trial_intake' },
            select: { id: true },
          })
        : null
    const skipOnboarding = Boolean(trialIntakeAcquisition)

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          password: hashed,
          passwordInviteTokenHash: null,
          passwordInviteExpiresAt: null,
        },
      })

      const t = user.tenant
      if (t && user.tenantId) {
        const tenantPatch: {
          onboardingCompleted?: boolean
        } = {}

        if (skipOnboarding) {
          tenantPatch.onboardingCompleted = true
        }

        if (Object.keys(tenantPatch).length > 0) {
          await tx.tenant.update({
            where: { id: user.tenantId },
            data: tenantPatch,
          })
        }
      }
    })

    const target = normalizeLoginEmail(user.email)
    const mail = await sendBrevoTransactionalEmail({
      to: [target],
      subject: 'Senha criada — painel iDelivery',
      html: [
        `<p>Olá, <strong>${escapeHtml(user.name)}</strong>,</p>`,
        `<p>Sua senha do <strong>painel iDelivery</strong> da loja <strong>${escapeHtml(
          String(user.tenant?.name || '')
        )}</strong> foi criada com sucesso.</p>`,
        '<p>Se você não realizou esta ação, entre em contato com o suporte imediatamente.</p>',
      ].join(''),
    })
    if (!mail.sent) {
      console.warn('[tenant-organic-invite/accept] E-mail de confirmação não enviado:', mail.message)
    }

    return NextResponse.json({
      ok: true,
      onboardingCompleted: skipOnboarding,
      redirectTo: skipOnboarding ? '/tenant-dashboard' : undefined,
    })
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : 'Erro ao definir senha.' },
      { status: 500 }
    )
  }
}
