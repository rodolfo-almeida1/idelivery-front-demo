import { prisma } from '@/lib/prisma/client'

export type MercadoPagoPlatformIntegrationsStored = {
  platformAccessToken?: string | null
  platformPublicKey?: string | null
  webhookSecret?: string | null
  clientId?: string | null
  clientSecret?: string | null
  subscriptionAccessToken?: string | null
  subscriptionPublicKey?: string | null
  subscriptionWebhookSecret?: string | null
  subscriptionClientId?: string | null
  subscriptionClientSecret?: string | null
  /** Se true, ao aprovar saque no admin dispara PIX automático (Money Out) na conta master. */
  payoutAutoPixOnWithdrawalApprove?: boolean | null
  /** Access token só para payouts (opcional; senão usa o token da plataforma). */
  payoutAccessToken?: string | null
  /** Secret para validar notificações específicas de payout (opcional). */
  payoutWebhookSecret?: string | null
  /** URL completa de webhook de payout; se vazio, usa APP_URL + /api/payment/payout-webhook */
  payoutNotificationUrlOverride?: string | null
  /** PEM PKCS#8 Ed25519 (doc Payouts) ou RSA se usar MP_PAYOUT_SIGNING_ALGORITHM=rsa-sha256. Preferir env na VPS. */
  payoutSigningPrivateKeyPem?: string | null
}

export async function getMercadoPagoPlatformIntegrationsFromDatabase(): Promise<MercadoPagoPlatformIntegrationsStored | null> {
  const row = await prisma.globalSettings.findUnique({
    where: { key: 'global' },
    select: { integrations: true },
  })
  if (!row?.integrations || typeof row.integrations !== 'object') return null
  const root = row.integrations as Record<string, unknown>
  const mp = root.mercadoPago
  if (!mp || typeof mp !== 'object') return null
  return mp as MercadoPagoPlatformIntegrationsStored
}

/** Prioridade: variáveis de ambiente, depois banco. */
export function resolvePlatformMasterAccessToken(
  stored: MercadoPagoPlatformIntegrationsStored | null
): string | null {
  const v =
    process.env.MP_PLATFORM_ACCESS_TOKEN ||
    process.env.MERCADO_PAGO_PLATFORM_ACCESS_TOKEN ||
    process.env.MERCADO_PAGO_ACCESS_TOKEN ||
    (stored?.platformAccessToken?.trim() || null)
  return v || null
}

export function resolvePlatformMasterPublicKey(
  stored: MercadoPagoPlatformIntegrationsStored | null
): string | null {
  const v =
    process.env.MP_PLATFORM_PUBLIC_KEY ||
    process.env.MERCADO_PAGO_PLATFORM_PUBLIC_KEY ||
    (stored?.platformPublicKey?.trim() || null)
  return v || null
}

export function resolvePlatformMasterWebhookSecret(
  stored: MercadoPagoPlatformIntegrationsStored | null,
  tenantConfigWebhook: string | null | undefined
): string | null {
  const v =
    tenantConfigWebhook ||
    process.env.MP_WEBHOOK_SECRET ||
    (stored?.webhookSecret?.trim() || null)
  return v || null
}

/** Credenciais dedicadas para cobrança de assinatura dos lojistas (SaaS). */
export function resolveSubscriptionMasterAccessToken(
  stored: MercadoPagoPlatformIntegrationsStored | null
): string | null {
  const v =
    process.env.MP_SUBSCRIPTIONS_ACCESS_TOKEN ||
    process.env.MERCADO_PAGO_SUBSCRIPTIONS_ACCESS_TOKEN ||
    process.env.MP_SUBSCRIPTION_ACCESS_TOKEN ||
    process.env.MERCADO_PAGO_SUBSCRIPTION_ACCESS_TOKEN ||
    (stored?.subscriptionAccessToken?.trim() || null)
  return v || null
}

export function resolveSubscriptionMasterPublicKey(
  stored: MercadoPagoPlatformIntegrationsStored | null
): string | null {
  const v =
    process.env.MP_SUBSCRIPTIONS_PUBLIC_KEY ||
    process.env.MERCADO_PAGO_SUBSCRIPTIONS_PUBLIC_KEY ||
    process.env.MP_SUBSCRIPTION_PUBLIC_KEY ||
    process.env.MERCADO_PAGO_SUBSCRIPTION_PUBLIC_KEY ||
    (stored?.subscriptionPublicKey?.trim() || null)
  return v || null
}

export function resolveSubscriptionMasterWebhookSecret(
  stored: MercadoPagoPlatformIntegrationsStored | null
): string | null {
  const v =
    process.env.MP_SUBSCRIPTIONS_WEBHOOK_SECRET ||
    process.env.MERCADO_PAGO_SUBSCRIPTIONS_WEBHOOK_SECRET ||
    process.env.MP_SUBSCRIPTION_WEBHOOK_SECRET ||
    process.env.MERCADO_PAGO_SUBSCRIPTION_WEBHOOK_SECRET ||
    (stored?.subscriptionWebhookSecret?.trim() || null)
  return v || null
}

/** Prioridade: MP_PAYOUT_AUTO_ON_APPROVE (0/false desliga, 1/true liga), depois flag no painel. */
export function resolvePayoutAutoOnWithdrawalApprove(
  stored: MercadoPagoPlatformIntegrationsStored | null
): boolean {
  const env = process.env.MP_PAYOUT_AUTO_ON_APPROVE?.trim().toLowerCase()
  if (env === '0' || env === 'false' || env === 'off' || env === 'no') return false
  if (env === '1' || env === 'true' || env === 'on' || env === 'yes') return true
  return Boolean(stored?.payoutAutoPixOnWithdrawalApprove)
}

export function resolvePayoutMasterAccessToken(
  stored: MercadoPagoPlatformIntegrationsStored | null
): string | null {
  const dedicated =
    process.env.MP_PAYOUT_ACCESS_TOKEN ||
    process.env.MERCADO_PAGO_PAYOUT_ACCESS_TOKEN ||
    (stored?.payoutAccessToken?.trim() || null)
  if (dedicated) return dedicated
  return resolvePlatformMasterAccessToken(stored)
}

export function resolvePayoutNotificationUrl(
  stored: MercadoPagoPlatformIntegrationsStored | null
): string | null {
  const fromEnv = process.env.MP_PAYOUT_NOTIFICATION_URL?.trim()
  if (fromEnv) return fromEnv
  const fromDb = stored?.payoutNotificationUrlOverride?.trim()
  if (fromDb) return fromDb
  return null
}

/** PEM da chave privada RSA para assinar requisições Money Out em produção. */
export function resolvePayoutSigningPrivateKeyPem(
  stored: MercadoPagoPlatformIntegrationsStored | null
): string | null {
  const fromEnv = process.env.MP_PAYOUT_SIGNING_PRIVATE_KEY?.trim()
  if (fromEnv) return fromEnv
  const fromDb = stored?.payoutSigningPrivateKeyPem?.trim()
  if (fromDb) return fromDb
  return null
}
