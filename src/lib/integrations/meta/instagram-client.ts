import crypto from 'crypto'
import { prisma } from '@/lib/prisma/client'

const GRAPH_API_VERSION = process.env.META_GRAPH_API_VERSION || 'v19.0'
const GRAPH_API_BASE_URL = `https://graph.facebook.com/${GRAPH_API_VERSION}`

export type InstagramIntegrationConfig = {
  id: string
  enabled: boolean
  appId?: string | null
  appSecret?: string | null
  verifyToken?: string | null
  accessToken?: string | null
  pageId?: string | null
  instagramBusinessAccountId?: string | null
  webhookUrl?: string | null
  status?: string | null
  tenantId?: string | null
}

export type SendInstagramMessageResult =
  | { success: true; messageId?: string | null; raw?: unknown }
  | { success: false; error: string; raw?: unknown }

function envValue(name: string) {
  const value = process.env[name]
  return value && value.trim() ? value.trim() : null
}

function envFallbackIntegration(): InstagramIntegrationConfig | null {
  const hasEnvConfig =
    envValue('META_INSTAGRAM_ACCESS_TOKEN') ||
    envValue('META_VERIFY_TOKEN') ||
    envValue('META_INSTAGRAM_BUSINESS_ACCOUNT_ID') ||
    envValue('META_PAGE_ID') ||
    envValue('META_APP_SECRET')

  if (!hasEnvConfig) return null

  return {
    id: 'env-platform',
    enabled: true,
    appId: envValue('META_APP_ID'),
    appSecret: envValue('META_APP_SECRET'),
    verifyToken: envValue('META_VERIFY_TOKEN'),
    accessToken: envValue('META_INSTAGRAM_ACCESS_TOKEN'),
    pageId: envValue('META_PAGE_ID'),
    instagramBusinessAccountId: envValue('META_INSTAGRAM_BUSINESS_ACCOUNT_ID'),
    webhookUrl: envValue('META_INSTAGRAM_WEBHOOK_URL'),
    status: 'ENV_CONFIGURED',
    tenantId: null,
  }
}

function normalizeIntegration(row: any): InstagramIntegrationConfig | null {
  if (!row) return null
  const envAccessToken = envValue('META_INSTAGRAM_ACCESS_TOKEN')
  const envAppId = envValue('META_APP_ID')
  const envAppSecret = envValue('META_APP_SECRET')
  const envVerifyToken = envValue('META_VERIFY_TOKEN')
  const envPageId = envValue('META_PAGE_ID')
  const envIgId = envValue('META_INSTAGRAM_BUSINESS_ACCOUNT_ID')
  const envWebhookUrl = envValue('META_INSTAGRAM_WEBHOOK_URL')

  return {
    id: row.id,
    enabled: Boolean(row.enabled),
    appId: envAppId || row.appId || null,
    appSecret: envAppSecret || row.appSecret || null,
    verifyToken: envVerifyToken || row.verifyToken || null,
    accessToken: envAccessToken || row.accessToken || null,
    pageId: envPageId || row.pageId || null,
    instagramBusinessAccountId: envIgId || row.instagramBusinessAccountId || null,
    webhookUrl: envWebhookUrl || row.webhookUrl || null,
    status: row.status || null,
    tenantId: row.tenantId || null,
  }
}

export function maskSecret(value?: string | null) {
  if (!value) return ''
  if (value.length <= 8) return '********'
  return `${value.slice(0, 4)}********${value.slice(-4)}`
}

export async function getPlatformInstagramIntegration(): Promise<InstagramIntegrationConfig | null> {
  let row: any = null
  try {
    row = await (prisma as any).instagramIntegration.findFirst({
      where: { scope: 'PLATFORM' },
      orderBy: { createdAt: 'asc' },
    })
  } catch (error) {
    const fallback = envFallbackIntegration()
    if (fallback) return fallback
    throw error
  }

  if (row) return normalizeIntegration(row)

  const hasEnvConfig =
    envValue('META_INSTAGRAM_ACCESS_TOKEN') ||
    envValue('META_VERIFY_TOKEN') ||
    envValue('META_INSTAGRAM_BUSINESS_ACCOUNT_ID') ||
    envValue('META_PAGE_ID')

  if (!hasEnvConfig) return null

  const created = await (prisma as any).instagramIntegration.create({
    data: {
      scope: 'PLATFORM',
      enabled: true,
      appId: envValue('META_APP_ID'),
      pageId: envValue('META_PAGE_ID'),
      instagramBusinessAccountId: envValue('META_INSTAGRAM_BUSINESS_ACCOUNT_ID'),
      webhookUrl: envValue('META_INSTAGRAM_WEBHOOK_URL'),
      status: 'ENV_CONFIGURED',
    },
  })

  return normalizeIntegration(created)
}

export async function getInstagramIntegrationForRecipient(recipientId?: string | null) {
  const recipient = recipientId?.trim()
  if (recipient) {
    const row = await (prisma as any).instagramIntegration.findFirst({
      where: {
        OR: [{ instagramBusinessAccountId: recipient }, { pageId: recipient }],
      },
      orderBy: [{ enabled: 'desc' }, { createdAt: 'asc' }],
    })
    if (row) return normalizeIntegration(row)
  }

  return getPlatformInstagramIntegration()
}

export function verifyMetaSignature(rawBody: string, signatureHeader: string | null, appSecret?: string | null) {
  if (!appSecret) return true
  if (!signatureHeader) return false
  const [algorithm, signature] = signatureHeader.split('=')
  if (algorithm !== 'sha256' || !signature) return false

  const expected = crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')
  try {
    return crypto.timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expected, 'hex'))
  } catch {
    return false
  }
}

export async function sendInstagramTextMessage(input: {
  integration: InstagramIntegrationConfig
  recipientId: string
  text: string
}): Promise<SendInstagramMessageResult> {
  const accessToken = input.integration.accessToken?.trim()
  if (!accessToken) {
    return { success: false, error: 'META_INSTAGRAM_ACCESS_TOKEN não configurado' }
  }

  const endpointId = input.integration.pageId || 'me'
  const response = await fetch(`${GRAPH_API_BASE_URL}/${endpointId}/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      recipient: { id: input.recipientId },
      messaging_type: 'RESPONSE',
      message: { text: input.text.slice(0, 1900) },
    }),
  })

  const raw = await response.json().catch(() => null)
  if (!response.ok) {
    const error = raw?.error?.message || `Graph API retornou HTTP ${response.status}`
    return { success: false, error, raw }
  }

  return {
    success: true,
    messageId: raw?.message_id || raw?.recipient_id || null,
    raw,
  }
}

export async function testInstagramIntegration(config: InstagramIntegrationConfig) {
  if (!config.enabled) return { ok: false, error: 'Integração desativada' }
  if (!config.accessToken) return { ok: false, error: 'Access token não configurado' }

  const response = await fetch(`${GRAPH_API_BASE_URL}/me?fields=id,name&access_token=${encodeURIComponent(config.accessToken)}`)
  const raw = await response.json().catch(() => null)
  if (!response.ok) {
    return { ok: false, error: raw?.error?.message || `Graph API retornou HTTP ${response.status}`, raw }
  }

  return { ok: true, profile: raw }
}
