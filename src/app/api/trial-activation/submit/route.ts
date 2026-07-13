import { NextRequest, NextResponse } from 'next/server'
import { consumeSignupWhatsAppVerification } from '@/lib/auth/signup-whatsapp-verification'
import { consumeSignupEmailVerification, normalizeSignupEmail } from '@/lib/auth/signup-email-verification'
import { normalizeToBrazilPhoneDigitsForUrl } from '@/lib/utils/brazil-phone'
import { rateLimiter } from '@/lib/security/rate-limiter'
import { provisionTrialTenant } from '@/lib/trial-activation/provision-trial-tenant'
import { sendOrganicInviteOutreach } from '@/lib/admin/organic-invite-outreach'
import { isValidTrialIntakeSessionId } from '@/lib/uploads/trial-intake'
import { parseOperationalIntake, cleanStr } from '@/lib/trial-activation/parse-intake-payload'
import type { TrialTenantInput } from '@/lib/trial-activation/provision-trial-tenant'

function getRequestIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for') || ''
  const first = forwarded.split(',')[0]?.trim()
  return first || req.headers.get('x-real-ip') || 'unknown'
}

export async function POST(request: NextRequest) {
  try {
    const ip = getRequestIp(request)
    const rl = rateLimiter.check(`trial-activation-submit:${ip}`, { windowMs: 60_000, max: 5 })
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Muitas tentativas. Aguarde antes de tentar novamente.' }, { status: 429 })
    }

    const body = await request.json().catch(() => ({})) as Record<string, unknown>

    // Campos básicos
    const ownerName = cleanStr(body.ownerName, 120)
    const rawEmail = cleanStr(body.email, 255)
    const rawPhone = cleanStr(body.phone, 30)
    const storeName = cleanStr(body.storeName, 120)
    const businessType = cleanStr(body.businessType, 60)
    const waToken = cleanStr(body.whatsappVerificationToken, 64)
    const mailToken = cleanStr(body.emailVerificationToken, 64)

    if (!ownerName || !rawEmail || !rawPhone || !storeName) {
      return NextResponse.json({ error: 'Campos obrigatórios ausentes.' }, { status: 400 })
    }

    const email = normalizeSignupEmail(rawEmail)
    if (!email) {
      return NextResponse.json({ error: 'Informe um e-mail válido.' }, { status: 400 })
    }

    const phone = normalizeToBrazilPhoneDigitsForUrl(rawPhone)
    if (!phone || phone.length < 10) {
      return NextResponse.json({ error: 'Informe um WhatsApp válido com DDD.' }, { status: 400 })
    }

    if (!waToken || !consumeSignupWhatsAppVerification(phone, waToken)) {
      return NextResponse.json({ error: 'Valide seu WhatsApp com o código antes de continuar.' }, { status: 400 })
    }

    if (!mailToken || !consumeSignupEmailVerification(email, mailToken)) {
      return NextResponse.json({ error: 'Valide seu e-mail com o código antes de continuar.' }, { status: 400 })
    }

    const operational = parseOperationalIntake(body)

    const input: TrialTenantInput = {
      ownerName,
      email,
      phone,
      storeName,
      businessType: operational.businessType,
      address: operational.address,
      city: operational.city,
      state: operational.state,
      operatingHours: operational.operatingHours,
      defaultPreparationTime: operational.defaultPreparationTime,
      defaultEstimatedDeliveryMinutes: operational.defaultEstimatedDeliveryMinutes,
      deliveryMode: operational.deliveryMode,
      deliveryCityFee: operational.deliveryCityFee,
      deliveryCity: operational.deliveryCity,
      deliveryState: operational.deliveryState,
      neighborhoodRows: operational.neighborhoodRows,
      menu: operational.menu,
      logoStaging: (() => {
        const sessionId = cleanStr(body.logoUploadSessionId, 64)
        const filename = cleanStr(body.logoFilename, 120)
        if (!sessionId || !filename || !isValidTrialIntakeSessionId(sessionId)) return undefined
        return { sessionId, filename }
      })(),
      acquisition: {
        source: cleanStr(body.utmSource, 120) || 'trial_intake',
        medium: cleanStr(body.utmMedium, 120) || 'whatsapp',
        campaign: cleanStr(body.utmCampaign, 150) || undefined,
        fbclid: cleanStr(body.fbclid, 200) || undefined,
        gclid: cleanStr(body.gclid, 200) || undefined,
        landingPage: cleanStr(body.landingPage, 500) || undefined,
        referrerUrl: cleanStr(body.referrerUrl, 500) || undefined,
      },
    }

    const { tenantId, slug, plainInviteToken } = await provisionTrialTenant(input)

    // Envia e-mail + WhatsApp de boas-vindas (com link de definir senha)
    void sendOrganicInviteOutreach({
      ownerName,
      storeName,
      email,
      tenantSlug: slug,
      plainToken: plainInviteToken,
      phoneDigits: phone,
      isTrial: true,
    }).catch((err) => {
      console.error('[trial-activation] Erro ao enviar outreach:', err)
    })

    // Job de import de cardápio (importado em background via dynamic import para evitar overhead)
    void import('@/lib/trial-activation/run-trial-menu-provisioning').then(({ runTrialMenuProvisioning }) => {
      return runTrialMenuProvisioning({ tenantId, menu: input.menu })
    }).catch((err) => {
      console.error('[trial-activation] Erro no job de import de menu:', err)
    })

    return NextResponse.json({
      success: true,
      storeName,
      slug,
      message: 'Loja criada com sucesso! Confira seu e-mail para definir a senha e acessar o painel.',
    })
  } catch (error: any) {
    console.error('[trial-activation/submit] erro:', error)
    const msg = error?.message || 'Erro ao criar sua loja.'
    const status = msg.includes('Já existe') ? 409 : 500
    return NextResponse.json({ error: msg }, { status })
  }
}
