import { randomUUID } from 'crypto'
import { prisma } from '@/lib/prisma/client'
import { getQRCode, getSessionStatus, listSessions, type SessionStatus } from '@/lib/whatsapp/bot-session'
import { getWhatsAppSalesBotInternalBaseUrl } from '@/lib/whatsapp/bot-api-base-url'
import { resolveEvolutionBaseUrl } from '@/lib/whatsapp/evolution-config'
import {
  isLegacyWhatsAppBotBaseUrl,
  resolveEvolutionServerUrlForApiCalls,
} from '@/lib/whatsapp/resolve-evolution-server-url'
import { evolutionSendTextMessage, evolutionSendTypingPresence } from '@/lib/whatsapp/evolution-outbound'

export type SalesProspectSessionRecord = {
  phone: string
  pushName?: string | null
  internalNotes?: string | null
  status?: string
  updatedAt?: string
}

export type SalesWhatsAppIntegration = {
  /** Leads que mandam mensagem no comercial sem cadastro no funil (telefone → sessão). */
  prospectByPhone?: Record<string, SalesProspectSessionRecord>
  enabled?: boolean
  /** Respostas automáticas a mensagens inbound de leads (agente autônomo). */
  autonomousInboundEnabled?: boolean
  /** OpenAI + RAG no comercial (default: ligado quando OPENAI_API_KEY existe). */
  commercialLlmEnabled?: boolean
  /** Minutos entre respostas automáticas do agente (intents prioritários ignoram). */
  autonomousReplyCooldownMinutes?: number
  autoWelcomeEnabled?: boolean
  followUpEnabled?: boolean
  followUpD1Enabled?: boolean
  followUpD3Enabled?: boolean
  followUpD7Enabled?: boolean
  coldLeadRecoveryEnabled?: boolean
  contactSlaMinutes?: number
  activationOfferEnabled?: boolean
  activationOfferText?: string | null
  socialProofEnabled?: boolean
  socialProofText?: string | null
  conciergeEnabled?: boolean
  abTestingEnabled?: boolean
  abVariantBWeight?: number
  leadScoringEnabled?: boolean
  botApiUrl?: string | null
  clientId?: string | null
  apiKey?: string | null
  sessionId?: string | null
  sessionStatus?: string | null
  qrCode?: string | null
  updatedAt?: string | null
}

const DEFAULT_BOT_URL = getWhatsAppSalesBotInternalBaseUrl()
const DEFAULT_CONTACT_SLA_MINUTES = 5

export function normalizeBotUrl(input?: string | null) {
  const raw = (input || DEFAULT_BOT_URL)
    .replace(/\/api\/v1.*$/, '')
    .replace(/\/webhook.*$/, '')
    .replace(/\/$/, '')
  if (isLegacyWhatsAppBotBaseUrl(raw)) {
    return resolveEvolutionServerUrlForApiCalls(null)
  }
  return raw
}

export function toWhatsAppJid(phone: string): string {
  const digits = phone.replace(/\D+/g, '')
  if (!digits) return ''
  const withCountry = digits.startsWith('55') ? digits : `55${digits}`
  return withCountry
}

export async function getSalesWhatsAppIntegration(): Promise<SalesWhatsAppIntegration> {
  const row = await prisma.globalSettings.findUnique({
    where: { key: 'global' },
    select: { integrations: true },
  })
  if (!row?.integrations || typeof row.integrations !== 'object') return {}
  const root = row.integrations as Record<string, unknown>
  const sales = root.salesWhatsapp
  if (!sales || typeof sales !== 'object') return {}
  return sales as SalesWhatsAppIntegration
}

export function withSalesWhatsAppDefaults(
  input: SalesWhatsAppIntegration
): Required<
  Pick<
    SalesWhatsAppIntegration,
    | 'enabled'
    | 'autonomousInboundEnabled'
    | 'autonomousReplyCooldownMinutes'
    | 'autoWelcomeEnabled'
    | 'followUpEnabled'
    | 'followUpD1Enabled'
    | 'followUpD3Enabled'
    | 'followUpD7Enabled'
    | 'coldLeadRecoveryEnabled'
    | 'contactSlaMinutes'
    | 'activationOfferEnabled'
    | 'socialProofEnabled'
    | 'conciergeEnabled'
    | 'abTestingEnabled'
    | 'abVariantBWeight'
    | 'leadScoringEnabled'
  >
> &
  SalesWhatsAppIntegration {
  const slaRaw = Number(input.contactSlaMinutes ?? DEFAULT_CONTACT_SLA_MINUTES)
  const sla = Number.isFinite(slaRaw)
    ? Math.max(1, Math.min(120, Math.round(slaRaw)))
    : DEFAULT_CONTACT_SLA_MINUTES
  const variantWeightRaw = Number(input.abVariantBWeight ?? 50)
  const abVariantBWeight = Number.isFinite(variantWeightRaw)
    ? Math.max(0, Math.min(100, Math.round(variantWeightRaw)))
    : 50

  const cooldownRaw = Number(input.autonomousReplyCooldownMinutes ?? 45)
  const autonomousReplyCooldownMinutes = Number.isFinite(cooldownRaw)
    ? Math.max(5, Math.min(240, Math.round(cooldownRaw)))
    : 45

  return {
    ...input,
    enabled: Boolean(input.enabled),
    autonomousInboundEnabled:
      typeof input.autonomousInboundEnabled === 'boolean' ? input.autonomousInboundEnabled : false,
    autonomousReplyCooldownMinutes,
    autoWelcomeEnabled:
      typeof input.autoWelcomeEnabled === 'boolean' ? input.autoWelcomeEnabled : true,
    followUpEnabled: typeof input.followUpEnabled === 'boolean' ? input.followUpEnabled : true,
    followUpD1Enabled: typeof input.followUpD1Enabled === 'boolean' ? input.followUpD1Enabled : true,
    followUpD3Enabled: typeof input.followUpD3Enabled === 'boolean' ? input.followUpD3Enabled : true,
    followUpD7Enabled: typeof input.followUpD7Enabled === 'boolean' ? input.followUpD7Enabled : true,
    coldLeadRecoveryEnabled:
      typeof input.coldLeadRecoveryEnabled === 'boolean' ? input.coldLeadRecoveryEnabled : true,
    contactSlaMinutes: sla,
    activationOfferEnabled:
      typeof input.activationOfferEnabled === 'boolean' ? input.activationOfferEnabled : true,
    activationOfferText:
      typeof input.activationOfferText === 'string' ? input.activationOfferText.slice(0, 400) : null,
    socialProofEnabled: typeof input.socialProofEnabled === 'boolean' ? input.socialProofEnabled : true,
    socialProofText:
      typeof input.socialProofText === 'string' ? input.socialProofText.slice(0, 400) : null,
    conciergeEnabled: typeof input.conciergeEnabled === 'boolean' ? input.conciergeEnabled : true,
    abTestingEnabled: typeof input.abTestingEnabled === 'boolean' ? input.abTestingEnabled : true,
    abVariantBWeight,
    leadScoringEnabled: typeof input.leadScoringEnabled === 'boolean' ? input.leadScoringEnabled : true,
  }
}

export async function saveSalesWhatsAppIntegration(next: SalesWhatsAppIntegration) {
  const before = await prisma.globalSettings.findUnique({
    where: { key: 'global' },
    select: { integrations: true, defaultCommission: true, defaultWithdrawalFee: true },
  })
  const root =
    before?.integrations && typeof before.integrations === 'object'
      ? (before.integrations as Record<string, unknown>)
      : {}
  const merged = {
    ...root,
    salesWhatsapp: next,
  }

  await prisma.globalSettings.upsert({
    where: { key: 'global' },
    create: {
      key: 'global',
      defaultCommission: before?.defaultCommission ?? 5,
      defaultWithdrawalFee: before?.defaultWithdrawalFee ?? 0,
      integrations: merged as any,
    },
    update: {
      integrations: merged as any,
    },
  })
}

export async function refreshSalesWhatsAppStatus(
  input: SalesWhatsAppIntegration
): Promise<SalesWhatsAppIntegration> {
  if (!input.clientId || !input.apiKey) return input
  const botApiUrl = normalizeBotUrl(input.botApiUrl)
  const updatedAt = new Date().toISOString()

  // 1) Tenta validar a sessão persistida (caminho mais rápido)
  if (input.sessionId) {
    const statusResult = await getSessionStatus(botApiUrl, input.clientId, input.sessionId, input.apiKey)
    if (statusResult.success && statusResult.status) {
      const status = statusResult.status.status
      const next: SalesWhatsAppIntegration = {
        ...input,
        sessionStatus: status,
        updatedAt,
      }
      if (status === 'QR_CODE_PENDING' || status === 'CONNECTING') {
        const qr = await getQRCode(botApiUrl, input.clientId, input.sessionId, input.apiKey)
        next.qrCode = qr.success ? qr.qrCode || null : null
      } else {
        next.qrCode = null
      }
      return next
    }
  }

  // 2) Sessão antiga pode ter expirado/trocado id; reconcilia pela lista de sessões do bot
  const listed = await listSessions(botApiUrl, input.clientId, input.apiKey)
  if (listed.success && Array.isArray(listed.sessions)) {
    const byPriority = [...listed.sessions].sort((a: any, b: any) => {
      const score = (s: string) =>
        s === 'READY' || s === 'AUTHENTICATED' ? 3 : s === 'QR_CODE_PENDING' || s === 'CONNECTING' ? 2 : 1
      return score(String(b?.status || '')) - score(String(a?.status || ''))
    })
    const best = byPriority.find((s: any) =>
      ['READY', 'AUTHENTICATED', 'QR_CODE_PENDING', 'CONNECTING'].includes(String(s?.status || ''))
    )
    if (best?.sessionId) {
      const sessionId = String(best.sessionId)
      const next: SalesWhatsAppIntegration = {
        ...input,
        sessionId,
        sessionStatus: String(best.status || 'DISCONNECTED'),
        updatedAt,
      }
      if (next.sessionStatus === 'QR_CODE_PENDING' || next.sessionStatus === 'CONNECTING') {
        const qr = await getQRCode(botApiUrl, input.clientId, sessionId, input.apiKey)
        next.qrCode = qr.success ? qr.qrCode || null : null
      } else {
        next.qrCode = null
      }
      return next
    }
    return {
      ...input,
      sessionId: null,
      sessionStatus: 'DISCONNECTED',
      qrCode: null,
      updatedAt,
    }
  }

  // 3) Falha transitória de rede/bot: mantém estado anterior (não "desconectar sozinho")
  return {
    ...input,
    updatedAt,
  }
}

/** Pausa natural antes de responder no comercial (2–3 s + digitando). */
export const SALES_AGENT_REPLY_DELAY_MS_CHOICES = [2000, 2500, 3000] as const

export function pickSalesAgentReplyDelayMs(): number {
  const i = Math.floor(Math.random() * SALES_AGENT_REPLY_DELAY_MS_CHOICES.length)
  return SALES_AGENT_REPLY_DELAY_MS_CHOICES[i]!
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function sendSalesWhatsAppMessage(input: {
  toPhone: string
  message: string
  integration: SalesWhatsAppIntegration
  /** false = envio imediato (ex.: código OTP). Padrão: humanizado. */
  humanized?: boolean
  /** Após o delay humanizado, aborta o envio se retornar true (ex.: humano assumiu a conversa). */
  shouldAbortSend?: () => Promise<boolean> | boolean
}): Promise<{ success: boolean; error?: string; status?: SessionStatus['status'] }> {
  const integration = await refreshSalesWhatsAppStatus(input.integration)
  if (!integration.enabled) {
    return { success: false, error: 'Canal comercial desativado.' }
  }
  if (!integration.clientId || !integration.apiKey || !integration.sessionId) {
    return { success: false, error: 'Canal comercial sem conexão configurada.' }
  }

  const botApiUrl = normalizeBotUrl(integration.botApiUrl)
  const statusResult = await getSessionStatus(
    botApiUrl,
    integration.clientId,
    integration.sessionId,
    integration.apiKey
  )
  if (!statusResult.success || !statusResult.status) {
    return { success: false, error: statusResult.error || 'Sessão comercial indisponível.' }
  }
  const ready =
    statusResult.status.status === 'READY' || statusResult.status.status === 'AUTHENTICATED'
  if (!ready) {
    return { success: false, status: statusResult.status.status, error: 'WhatsApp comercial não está conectado.' }
  }

  const to = toWhatsAppJid(input.toPhone)
  if (!to || to.length < 12) {
    return { success: false, error: 'Telefone inválido para envio.' }
  }

  const base = resolveEvolutionBaseUrl(integration.botApiUrl)
  const humanized = input.humanized !== false
  if (humanized) {
    const delayMs = pickSalesAgentReplyDelayMs()
    await evolutionSendTypingPresence({
      baseUrl: base,
      instanceName: integration.clientId,
      number: to,
      delayMs: delayMs + 400,
    })
    await sleep(delayMs)
    const abort = input.shouldAbortSend
    if (abort) {
      const blocked = typeof abort === 'function' ? await abort() : abort
      if (blocked) {
        return { success: false, error: 'suppressed_human_takeover' }
      }
    }
  }

  const attempt = await evolutionSendTextMessage({
    baseUrl: base,
    instanceName: integration.clientId,
    number: to,
    text: input.message,
    idempotencyKey: randomUUID(),
    maxAttempts: 4,
    timeoutMs: 12_000,
  })
  if (!attempt.ok) {
    return { success: false, error: attempt.error || `Erro ao enviar mensagem` }
  }
  return { success: true, status: statusResult.status.status }
}
