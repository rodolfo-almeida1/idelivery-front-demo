import { NextRequest, NextResponse } from 'next/server'
import { getToken } from 'next-auth/jwt'
import { prisma } from '@/lib/prisma/client'
import { UserRole } from '@prisma/client'
import { AuditAction } from '@prisma/client'
import { createAuditLog } from '@/lib/utils/audit'
import { normalizeSignupEmail } from '@/lib/auth/signup-email-verification'
import { normalizeToBrazilPhoneDigitsForUrl } from '@/lib/utils/brazil-phone'
import { createBotClient } from '@/lib/whatsapp/bot-client'
import { getWhatsAppBotInternalBaseUrl } from '@/lib/whatsapp/bot-api-base-url'
import { hashTenantOrganicInviteToken, newOrganicInvitePlainToken } from '@/lib/auth/tenant-organic-invite'
import { ORGANIC_INVITE_VALID_DAYS, sendOrganicInviteOutreach } from '@/lib/admin/organic-invite-outreach'

function slugFromStoreName(storeName: string): string {
  return storeName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/--+/g, '-')
    .trim()
}

export async function POST(request: NextRequest) {
  try {
    const jwt = await getToken({
      req: request,
      secret: process.env.NEXTAUTH_SECRET,
    })
    if (!jwt || jwt.role !== 'SUPER_ADMIN') {
      return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })
    }

    const body = await request.json().catch(() => ({}))
    const storeName = typeof body.storeName === 'string' ? body.storeName.trim() : ''
    const emailRaw = typeof body.email === 'string' ? body.email.trim() : ''
    const phoneRaw = typeof body.phone === 'string' ? body.phone.trim() : ''
    const ownerNameRaw =
      typeof body.ownerName === 'string' && body.ownerName.trim() ? body.ownerName.trim() : ''

    if (!storeName || storeName.length < 2) {
      return NextResponse.json({ error: 'Informe o nome da loja (mín. 2 caracteres).' }, { status: 400 })
    }
    const email = normalizeSignupEmail(emailRaw)
    if (!email) {
      return NextResponse.json({ error: 'Informe um e-mail válido.' }, { status: 400 })
    }
    const phone = normalizeToBrazilPhoneDigitsForUrl(phoneRaw)
    if (!phone || phone.length < 10) {
      return NextResponse.json({ error: 'Informe um WhatsApp válido (DDD + número).' }, { status: 400 })
    }

    const ownerName = ownerNameRaw || storeName
    let slug = slugFromStoreName(storeName)
    if (!slug) slug = `loja-${Date.now().toString(36)}`
    let finalSlug = slug
    let counter = 1
    while (true) {
      const existing = await prisma.tenant.findUnique({ where: { slug: finalSlug } })
      if (!existing) break
      finalSlug = `${slug}${counter}`
      counter += 1
    }

    const plainToken = newOrganicInvitePlainToken()
    const tokenHash = hashTenantOrganicInviteToken(plainToken)
    const inviteMs = ORGANIC_INVITE_VALID_DAYS * 24 * 60 * 60 * 1000
    const expiresAt = new Date(Date.now() + inviteMs)

    const { tenant, user } = await prisma.$transaction(async (tx) => {
      const tenantRow = await tx.tenant.create({
        data: {
          name: storeName,
          slug: finalSlug,
          email,
          phone,
          status: 'ACTIVE',
          subscriptionPlan: 'FREE',
          // Teste grátis de 7 dias começa só quando o lojista criar a senha pelo link do e-mail
          subscriptionEnds: null,
          // Loja já vem preparada pela equipe; fluxo /onboarding não se aplica
          onboardingCompleted: true,
          whatsappEnabled: true,
          whatsappWebhookUrl: getWhatsAppBotInternalBaseUrl(),
        },
      })

      const userRow = await tx.user.create({
        data: {
          name: ownerName,
          email,
          password: null,
          phone,
          role: UserRole.TENANT_OWNER,
          tenantId: tenantRow.id,
          passwordInviteTokenHash: tokenHash,
          passwordInviteExpiresAt: expiresAt,
        },
      })

      await tx.tenantAcquisition.create({
        data: {
          tenantId: tenantRow.id,
          source: 'admin_master',
          medium: 'organic_provision',
          campaign: null,
          isPaidTraffic: false,
          rawParams: { createdBySuperAdminSub: jwt.sub ?? null },
        },
      })

      return { tenant: tenantRow, user: userRow }
    })

    await createAuditLog({
      action: AuditAction.CREATE,
      entityType: 'TENANT_ORGANIC_PROVISION',
      entityId: tenant.id,
      tenantId: tenant.id,
      userId: jwt.sub!,
      notes: `Provisionamento orgânico (equipe). Loja: ${tenant.name}. E-mail dono: ${email}.`,
    })

    const warnings: string[] = []

    try {
      const botApiUrl = getWhatsAppBotInternalBaseUrl()
      const created = await createBotClient(botApiUrl, storeName, tenant.id)
      if (created.success && created.data) {
        await prisma.tenant.update({
          where: { id: tenant.id },
          data: {
            whatsappClientId: created.data.id,
            whatsappBotToken: created.data.apiKey,
            whatsappWebhookUrl: botApiUrl,
          },
        })
      }
    } catch {
      warnings.push('Integração com o bot de WhatsApp da loja não foi concluída; configure depois no painel.')
    }

    const outreach = await sendOrganicInviteOutreach({
      ownerName,
      storeName,
      email,
      tenantSlug: finalSlug,
      plainToken,
      phoneDigits: phone,
      isResend: false,
    })
    warnings.push(...outreach.warnings)

    return NextResponse.json({
      ok: true,
      tenantId: tenant.id,
      slug: finalSlug,
      userId: user.id,
      warnings,
    })
  } catch (e) {
    console.error('[provision-organic]', e)
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Erro ao criar loja.' },
      { status: 500 }
    )
  }
}
