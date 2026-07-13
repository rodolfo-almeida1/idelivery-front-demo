import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import {
  cleanupOldSessions,
  createWhatsAppSession,
  deleteSession,
} from '@/lib/whatsapp/bot-session'
import {
  getSalesWhatsAppIntegration,
  normalizeBotUrl,
  refreshSalesWhatsAppStatus,
  saveSalesWhatsAppIntegration,
  type SalesWhatsAppIntegration,
  withSalesWhatsAppDefaults,
} from '@/lib/marketing/sales-whatsapp'
import { createBotClient } from '@/lib/whatsapp/bot-client'
import { getWhatsAppSalesBotInternalBaseUrl } from '@/lib/whatsapp/bot-api-base-url'
import { resolveTenantWhatsAppBotCredentials } from '@/lib/whatsapp/resolve-tenant-bot-credentials'

const SALES_TENANT_KEY = 'MASTER_MARKETING_SALES'

async function ensureSuperAdmin() {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'SUPER_ADMIN') return null
  return session
}

function sanitizeIntegration(data: SalesWhatsAppIntegration): SalesWhatsAppIntegration {
  const withDefaults = withSalesWhatsAppDefaults(data)
  return {
    enabled: withDefaults.enabled,
    autonomousInboundEnabled: withDefaults.autonomousInboundEnabled,
    autonomousReplyCooldownMinutes: withDefaults.autonomousReplyCooldownMinutes,
    autoWelcomeEnabled: withDefaults.autoWelcomeEnabled,
    followUpEnabled: withDefaults.followUpEnabled,
    followUpD1Enabled: withDefaults.followUpD1Enabled,
    followUpD3Enabled: withDefaults.followUpD3Enabled,
    followUpD7Enabled: withDefaults.followUpD7Enabled,
    coldLeadRecoveryEnabled: withDefaults.coldLeadRecoveryEnabled,
    contactSlaMinutes: withDefaults.contactSlaMinutes,
    activationOfferEnabled: withDefaults.activationOfferEnabled,
    activationOfferText: withDefaults.activationOfferText || null,
    socialProofEnabled: withDefaults.socialProofEnabled,
    socialProofText: withDefaults.socialProofText || null,
    conciergeEnabled: withDefaults.conciergeEnabled,
    abTestingEnabled: withDefaults.abTestingEnabled,
    abVariantBWeight: withDefaults.abVariantBWeight,
    leadScoringEnabled: withDefaults.leadScoringEnabled,
    botApiUrl: normalizeBotUrl(withDefaults.botApiUrl),
    clientId: withDefaults.clientId || null,
    apiKey: withDefaults.apiKey || null,
    sessionId: withDefaults.sessionId || null,
    sessionStatus: withDefaults.sessionStatus || null,
    qrCode: withDefaults.qrCode || null,
    updatedAt: new Date().toISOString(),
  }
}

async function ensureSalesClient(integration: SalesWhatsAppIntegration, options?: { forceRecreate?: boolean }) {
  const existing = resolveTenantWhatsAppBotCredentials(integration.clientId, integration.apiKey)
  if (existing && !options?.forceRecreate) {
    return { ...integration, clientId: existing.clientId, apiKey: existing.apiKey }
  }

  const botApiUrl = normalizeBotUrl(integration.botApiUrl) || getWhatsAppSalesBotInternalBaseUrl()
  const created = await createBotClient(botApiUrl, 'iDelivery - Comercial', SALES_TENANT_KEY)
  if (!created.success || !created.data) {
    throw new Error(created.error || 'Não foi possível criar instância comercial na Evolution.')
  }

  return {
    ...integration,
    clientId: created.data.id,
    apiKey: created.data.apiKey,
  }
}

export async function GET() {
  const session = await ensureSuperAdmin()
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const integration = await getSalesWhatsAppIntegration()
  const refreshed = await refreshSalesWhatsAppStatus(sanitizeIntegration(integration))
  await saveSalesWhatsAppIntegration(refreshed)

  return NextResponse.json({
    enabled: Boolean(refreshed.enabled),
    autonomousInboundEnabled: Boolean(refreshed.autonomousInboundEnabled),
    autonomousReplyCooldownMinutes: Number(refreshed.autonomousReplyCooldownMinutes ?? 45),
    autoWelcomeEnabled: Boolean(refreshed.autoWelcomeEnabled),
    followUpEnabled: Boolean(refreshed.followUpEnabled),
    followUpD1Enabled: Boolean(refreshed.followUpD1Enabled),
    followUpD3Enabled: Boolean(refreshed.followUpD3Enabled),
    followUpD7Enabled: Boolean(refreshed.followUpD7Enabled),
    coldLeadRecoveryEnabled: Boolean(refreshed.coldLeadRecoveryEnabled),
    contactSlaMinutes: Number(refreshed.contactSlaMinutes || 5),
    activationOfferEnabled: Boolean(refreshed.activationOfferEnabled),
    activationOfferText: refreshed.activationOfferText || null,
    socialProofEnabled: Boolean(refreshed.socialProofEnabled),
    socialProofText: refreshed.socialProofText || null,
    conciergeEnabled: Boolean(refreshed.conciergeEnabled),
    abTestingEnabled: Boolean(refreshed.abTestingEnabled),
    abVariantBWeight: Number(refreshed.abVariantBWeight || 50),
    leadScoringEnabled: Boolean(refreshed.leadScoringEnabled),
    botApiUrl: refreshed.botApiUrl || '',
    clientIdConfigured: Boolean(refreshed.clientId),
    apiKeyConfigured: Boolean(refreshed.apiKey),
    sessionId: refreshed.sessionId || null,
    sessionStatus: refreshed.sessionStatus || 'DISCONNECTED',
    qrCode: refreshed.qrCode || null,
    updatedAt: refreshed.updatedAt || null,
  })
}

export async function PATCH(request: NextRequest) {
  const session = await ensureSuperAdmin()
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const current = sanitizeIntegration(await getSalesWhatsAppIntegration())
  const next: SalesWhatsAppIntegration = {
    ...current,
    enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
    autonomousInboundEnabled:
      typeof body.autonomousInboundEnabled === 'boolean'
        ? body.autonomousInboundEnabled
        : current.autonomousInboundEnabled,
    autonomousReplyCooldownMinutes:
      typeof body.autonomousReplyCooldownMinutes === 'number' &&
      Number.isFinite(body.autonomousReplyCooldownMinutes)
        ? body.autonomousReplyCooldownMinutes
        : current.autonomousReplyCooldownMinutes,
    autoWelcomeEnabled:
      typeof body.autoWelcomeEnabled === 'boolean'
        ? body.autoWelcomeEnabled
        : current.autoWelcomeEnabled,
    followUpEnabled:
      typeof body.followUpEnabled === 'boolean' ? body.followUpEnabled : current.followUpEnabled,
    followUpD1Enabled:
      typeof body.followUpD1Enabled === 'boolean'
        ? body.followUpD1Enabled
        : current.followUpD1Enabled,
    followUpD3Enabled:
      typeof body.followUpD3Enabled === 'boolean'
        ? body.followUpD3Enabled
        : current.followUpD3Enabled,
    followUpD7Enabled:
      typeof body.followUpD7Enabled === 'boolean'
        ? body.followUpD7Enabled
        : current.followUpD7Enabled,
    coldLeadRecoveryEnabled:
      typeof body.coldLeadRecoveryEnabled === 'boolean'
        ? body.coldLeadRecoveryEnabled
        : current.coldLeadRecoveryEnabled,
    contactSlaMinutes:
      typeof body.contactSlaMinutes === 'number' && Number.isFinite(body.contactSlaMinutes)
        ? body.contactSlaMinutes
        : current.contactSlaMinutes,
    activationOfferEnabled:
      typeof body.activationOfferEnabled === 'boolean'
        ? body.activationOfferEnabled
        : current.activationOfferEnabled,
    activationOfferText:
      typeof body.activationOfferText === 'string'
        ? body.activationOfferText.trim().slice(0, 400)
        : current.activationOfferText,
    socialProofEnabled:
      typeof body.socialProofEnabled === 'boolean'
        ? body.socialProofEnabled
        : current.socialProofEnabled,
    socialProofText:
      typeof body.socialProofText === 'string'
        ? body.socialProofText.trim().slice(0, 400)
        : current.socialProofText,
    conciergeEnabled:
      typeof body.conciergeEnabled === 'boolean'
        ? body.conciergeEnabled
        : current.conciergeEnabled,
    abTestingEnabled:
      typeof body.abTestingEnabled === 'boolean'
        ? body.abTestingEnabled
        : current.abTestingEnabled,
    abVariantBWeight:
      typeof body.abVariantBWeight === 'number' && Number.isFinite(body.abVariantBWeight)
        ? body.abVariantBWeight
        : current.abVariantBWeight,
    leadScoringEnabled:
      typeof body.leadScoringEnabled === 'boolean'
        ? body.leadScoringEnabled
        : current.leadScoringEnabled,
    botApiUrl:
      typeof body.botApiUrl === 'string' && body.botApiUrl.trim()
        ? normalizeBotUrl(body.botApiUrl.trim())
        : current.botApiUrl,
  }
  await saveSalesWhatsAppIntegration(sanitizeIntegration(next))
  return NextResponse.json({ success: true })
}

export async function POST(request: NextRequest) {
  const session = await ensureSuperAdmin()
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const action = String(body.action || 'refresh')
  let integration = sanitizeIntegration(await getSalesWhatsAppIntegration())

  try {
    if (action === 'connect') {
      integration = await ensureSalesClient(integration)
      const botApiUrl = normalizeBotUrl(integration.botApiUrl)
      const auth = resolveTenantWhatsAppBotCredentials(integration.clientId, integration.apiKey)
      if (!auth?.clientId || !auth.apiKey) {
        return NextResponse.json(
          {
            error:
              'Credenciais do WhatsApp comercial incompletas. Salve a configuração e tente Conectar de novo.',
          },
          { status: 400 }
        )
      }
      await cleanupOldSessions(botApiUrl, auth.clientId, auth.apiKey)
      let created = await createWhatsAppSession(botApiUrl, auth.clientId, auth.apiKey, 1)

      // Auto-reparo: cliente pode ter sido removido no bot (deploy/restart/limpeza)
      // enquanto as credenciais antigas ainda estavam salvas no painel.
      const rawCreateError = String(created.error || '').toLowerCase()
      const shouldRecreateClient =
        !created.success &&
        (rawCreateError.includes('cliente não encontrado') ||
          rawCreateError.includes('cliente nao encontrado') ||
          rawCreateError.includes('client not found'))

      if (shouldRecreateClient) {
        integration = await ensureSalesClient(integration, { forceRecreate: true })
        const recreatedAuth = resolveTenantWhatsAppBotCredentials(integration.clientId, integration.apiKey)
        if (!recreatedAuth?.clientId || !recreatedAuth.apiKey) {
          return NextResponse.json(
            { error: 'Cliente comercial recriado, mas credenciais ficaram inválidas. Tente salvar e conectar novamente.' },
            { status: 400 }
          )
        }
        await cleanupOldSessions(botApiUrl, recreatedAuth.clientId, recreatedAuth.apiKey)
        created = await createWhatsAppSession(botApiUrl, recreatedAuth.clientId, recreatedAuth.apiKey, 1)
      }

      if (!created.success || !created.data?.sessionId) {
        return NextResponse.json(
          { error: created.error || 'Não foi possível iniciar sessão comercial.' },
          { status: 400 }
        )
      }
      integration.sessionId = created.data.sessionId
      integration.sessionStatus = created.data.status
    } else if (action === 'disconnect') {
      if (integration.clientId && integration.apiKey && integration.sessionId) {
        await deleteSession(
          normalizeBotUrl(integration.botApiUrl),
          integration.clientId,
          integration.sessionId,
          integration.apiKey
        )
      }
      integration.sessionId = null
      integration.sessionStatus = 'DISCONNECTED'
      integration.qrCode = null
    }

    const refreshed = await refreshSalesWhatsAppStatus(integration)
    await saveSalesWhatsAppIntegration(sanitizeIntegration(refreshed))

    return NextResponse.json({
      success: true,
      sessionStatus: refreshed.sessionStatus || 'DISCONNECTED',
      sessionId: refreshed.sessionId || null,
      qrCode: refreshed.qrCode || null,
      enabled: Boolean(refreshed.enabled),
      autoWelcomeEnabled: Boolean(refreshed.autoWelcomeEnabled),
      followUpEnabled: Boolean(refreshed.followUpEnabled),
      followUpD1Enabled: Boolean(refreshed.followUpD1Enabled),
      followUpD3Enabled: Boolean(refreshed.followUpD3Enabled),
      followUpD7Enabled: Boolean(refreshed.followUpD7Enabled),
      coldLeadRecoveryEnabled: Boolean(refreshed.coldLeadRecoveryEnabled),
      contactSlaMinutes: Number(refreshed.contactSlaMinutes || 5),
      activationOfferEnabled: Boolean(refreshed.activationOfferEnabled),
      activationOfferText: refreshed.activationOfferText || null,
      socialProofEnabled: Boolean(refreshed.socialProofEnabled),
      socialProofText: refreshed.socialProofText || null,
      conciergeEnabled: Boolean(refreshed.conciergeEnabled),
      abTestingEnabled: Boolean(refreshed.abTestingEnabled),
      abVariantBWeight: Number(refreshed.abVariantBWeight || 50),
      leadScoringEnabled: Boolean(refreshed.leadScoringEnabled),
      clientIdConfigured: Boolean(refreshed.clientId),
      apiKeyConfigured: Boolean(refreshed.apiKey),
    })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Erro no canal comercial' }, { status: 500 })
  }
}
