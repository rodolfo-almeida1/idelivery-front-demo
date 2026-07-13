/**
 * Money Out (PIX) via Mercado Pago — POST /v1/transaction-intents/process
 * @see https://www.mercadopago.com.br/developers/pt/docs/money-out/landing
 */

import { signPayoutPayloadBase64 } from '@/lib/payments/mercado-pago-payout-signing'

export const MERCADO_PAGO_TRANSACTION_INTENTS_PROCESS_URL =
  'https://api.mercadopago.com/v1/transaction-intents/process'

export function getServerPublicOrigin(): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL
  if (explicit?.trim()) return explicit.trim().replace(/\/$/, '')
  const vercel = process.env.VERCEL_URL?.trim()
  if (vercel) return `https://${vercel.replace(/^https?:\/\//, '').replace(/\/$/, '')}`
  return 'http://localhost:3000'
}

export function defaultPayoutWebhookPath(): string {
  return '/api/payment/payout-webhook'
}

export function buildDefaultPayoutNotificationUrl(): string {
  return `${getServerPublicOrigin()}${defaultPayoutWebhookPath()}`
}

/** Credenciais de teste do MP costumam usar prefixo TEST-; produção usa APP_USR- (ou similar). */
export function isMercadoPagoTestAccessToken(accessToken: string): boolean {
  const t = accessToken.trim()
  return t.startsWith('TEST-')
}

function onlyDigits(s: string): string {
  return s.replace(/\D/g, '')
}

function formatPhoneForMpPix(value: string): string {
  const d = onlyDigits(value)
  if (value.trim().startsWith('+')) {
    return `+${onlyDigits(value)}`
  }
  if (d.length === 10 || d.length === 11) {
    return `+55${d}`
  }
  if (d.length >= 12) {
    return `+${d}`
  }
  return value.trim()
}

/** Tipos de chave no painel do lojista → tipo esperado pela API de payout (PIX). */
export function mapTenantPixKeyTypeToMp(
  pixKeyType: string | null | undefined
): 'CPF' | 'CNPJ' | 'EMAIL' | 'PHONE' | 'EVP' {
  const t = (pixKeyType || 'CPF').toUpperCase()
  if (t === 'CNPJ') return 'CNPJ'
  if (t === 'EMAIL') return 'EMAIL'
  if (t === 'PHONE') return 'PHONE'
  if (t === 'RANDOM') return 'EVP'
  return 'CPF'
}

export function normalizePixKeyValueForMp(pixKeyType: string | null | undefined, pixKey: string): string {
  const t = (pixKeyType || 'CPF').toUpperCase()
  if (t === 'EMAIL') return pixKey.trim().toLowerCase()
  if (t === 'PHONE') return formatPhoneForMpPix(pixKey)
  if (t === 'CPF' || t === 'CNPJ') return onlyDigits(pixKey)
  return pixKey.trim()
}

export type PayoutBeneficiary = {
  chave: { type: 'CPF' | 'CNPJ' | 'EMAIL' | 'PHONE' | 'EVP'; value: string }
  owner: { identification: { type: 'CPF' | 'CNPJ'; number: string } }
}

/**
 * Monta chave + documento do titular exigidos pelo Money Out.
 * Para chave e-mail/telefone/EVP, use pixBeneficiaryTaxId (CPF ou CNPJ do recebedor).
 */
export function resolvePayoutBeneficiaryFromWithdrawal(withdrawal: {
  pixKeyType: string | null
  pixKey: string | null
  pixBeneficiaryTaxId: string | null
}): PayoutBeneficiary {
  const rawKey = (withdrawal.pixKey || '').trim()
  if (!rawKey) {
    throw new Error('Saque sem chave PIX.')
  }
  const mpKeyType = mapTenantPixKeyTypeToMp(withdrawal.pixKeyType)
  const chaveValue = normalizePixKeyValueForMp(withdrawal.pixKeyType, rawKey)

  const tenantType = (withdrawal.pixKeyType || 'CPF').toUpperCase()
  let ownerType: 'CPF' | 'CNPJ'
  let ownerNumber: string

  if (tenantType === 'CPF') {
    ownerType = 'CPF'
    ownerNumber = onlyDigits(rawKey)
    if (ownerNumber.length !== 11) {
      throw new Error('CPF na chave PIX inválido para envio automático.')
    }
  } else if (tenantType === 'CNPJ') {
    ownerType = 'CNPJ'
    ownerNumber = onlyDigits(rawKey)
    if (ownerNumber.length !== 14) {
      throw new Error('CNPJ na chave PIX inválido para envio automático.')
    }
  } else {
    const doc = onlyDigits(withdrawal.pixBeneficiaryTaxId || '')
    if (doc.length === 11) {
      ownerType = 'CPF'
      ownerNumber = doc
    } else if (doc.length === 14) {
      ownerType = 'CNPJ'
      ownerNumber = doc
    } else {
      throw new Error(
        'Para chave e-mail, telefone ou aleatória, o saque precisa do CPF ou CNPJ do titular. Peça novo saque com esses dados ou desative o PIX automático nas integrações.'
      )
    }
  }

  return {
    chave: { type: mpKeyType, value: chaveValue },
    owner: { identification: { type: ownerType, number: ownerNumber } },
  }
}

export type CreatePixPayoutInput = {
  accessToken: string
  withdrawalId: string
  netAmount: number
  beneficiary: PayoutBeneficiary
  notificationUrl?: string | null
  /** Quando true, exige implementação de assinatura corporativa MP (veja doc Money Out). */
  enforceRequestSignature?: boolean
  /**
   * Chave privada RSA (PEM PKCS#8) cadastrada no fluxo Money Out do MP para assinar o JSON da requisição.
   * Prioridade: variável MP_PAYOUT_SIGNING_PRIVATE_KEY ou valor salvo nas integrações.
   */
  signingPrivateKeyPem?: string | null
}

export type CreatePixPayoutResult =
  | { ok: true; status: number; intentId: string | null; raw: unknown }
  | { ok: false; status: number; message: string; raw?: unknown }

export async function createMercadoPagoPixPayout(input: CreatePixPayoutInput): Promise<CreatePixPayoutResult> {
  const amountStr = Number(input.netAmount).toFixed(2)
  const externalReference = `iDelivery_wd_${input.withdrawalId}`.slice(0, 64)

  const body: Record<string, unknown> = {
    external_reference: externalReference,
    point_of_interaction: { type: 'PSP_TRANSFER' },
    transaction: {
      from: {
        accounts: [{ amount: amountStr }],
      },
      to: {
        accounts: [
          {
            type: 'current',
            chave: input.beneficiary.chave,
            owner: input.beneficiary.owner,
          },
        ],
      },
      total_amount: amountStr,
    },
  }

  if (input.notificationUrl?.trim()) {
    body.seller_configuration = {
      notification_info: {
        notification_url: input.notificationUrl.trim(),
      },
    }
  }

  const payload = JSON.stringify(body)
  const enforce =
    input.enforceRequestSignature === true ||
    process.env.MP_PAYOUT_ENFORCE_SIGNATURE === 'true' ||
    process.env.MP_PAYOUT_ENFORCE_SIGNATURE === '1'

  const headers: Record<string, string> = {
    Authorization: `Bearer ${input.accessToken}`,
    'Content-Type': 'application/json',
    'X-Idempotency-Key': `withdrawal-payout-${input.withdrawalId}`,
  }

  const testToken = isMercadoPagoTestAccessToken(input.accessToken)
  const allowPlainInProd =
    process.env.MP_PAYOUT_PRODUCTION_PLAIN === 'true' ||
    process.env.MP_PAYOUT_PRODUCTION_PLAIN === '1'

  const signingPem = input.signingPrivateKeyPem?.trim()
  let usedPemAutomatedSigning = false

  if (enforce) {
    headers['X-Enforce-Signature'] = 'true'
    const sig = process.env.MP_PAYOUT_REQUEST_SIGNATURE?.trim()
    if (!sig) {
      return {
        ok: false,
        status: 0,
        message:
          'Assinatura de requisição Money Out ativa (MP_PAYOUT_ENFORCE_SIGNATURE), mas MP_PAYOUT_REQUEST_SIGNATURE não está definida. Veja a documentação Money Out ou desative a assinatura.',
      }
    }
    headers['X-Signature'] = sig
  } else if (!testToken && !allowPlainInProd && signingPem) {
    const signed = signPayoutPayloadBase64(payload, signingPem)
    if (!signed.ok) {
      return {
        ok: false,
        status: 0,
        message: `Chave privada Payouts inválida (PEM): ${signed.error}. Confira MP_PAYOUT_SIGNING_PRIVATE_KEY ou o campo nas integrações. A documentação oficial usa Ed25519 (openssl genpkey -algorithm ed25519).`,
      }
    }
    headers['X-Enforce-Signature'] = 'true'
    headers['X-Signature'] = signed.base64
    usedPemAutomatedSigning = true
  } else if (testToken) {
    // Homologação: doc do MP usa X-Enforce-Signature false em testes.
    headers['X-Enforce-Signature'] = 'false'
  } else if (allowPlainInProd) {
    headers['X-Enforce-Signature'] = 'false'
  } else if (!testToken && !signingPem) {
    return {
      ok: false,
      status: 0,
      message:
        'Payouts em produção exige assinatura do corpo (doc: Ir para produção → Criptografia de segurança). Gere par Ed25519 (openssl genpkey -algorithm ed25519), envie a chave pública à equipe de Integrações do MP conforme a doc, e guarde a privada em MP_PAYOUT_SIGNING_PRIVATE_KEY ou no campo PEM em Admin → Integrações. Testes com token TEST- não precisam disso. Alternativa: MP_PAYOUT_PRODUCTION_PLAIN=true só se o suporte MP autorizar.',
    }
  }
  // Produção sem PEM e sem allowPlain: tratado acima (fail fast).

  const res = await fetch(MERCADO_PAGO_TRANSACTION_INTENTS_PROCESS_URL, {
    method: 'POST',
    headers,
    body: payload,
  })

  const text = await res.text()
  let parsed: unknown = text
  try {
    parsed = text ? JSON.parse(text) : null
  } catch {
    parsed = text
  }

  if (!res.ok) {
    const p = parsed as Record<string, unknown> | string | null
    let message = `Mercado Pago (${res.status})`
    if (p && typeof p === 'object') {
      const msg = p.message ?? p.error
      const causes = p.cause as unknown
      if (typeof msg === 'string') message = msg
      if (Array.isArray(causes) && causes[0] && typeof causes[0] === 'object') {
        const d = (causes[0] as { description?: string }).description
        if (d) message = `${message}: ${d}`
      }
    } else if (typeof p === 'string' && p.trim()) {
      message = p.slice(0, 500)
    }
    if (/invalid signature/i.test(message)) {
      message += usedPemAutomatedSigning
        ? `. Confira se a chave pública Ed25519 foi enviada à equipe de Integrações do MP (doc Payouts). Se estiver usando chave RSA antiga, defina MP_PAYOUT_SIGNING_ALGORITHM=rsa-sha256.`
        : `. Configure MP_PAYOUT_SIGNING_PRIVATE_KEY (PEM Ed25519, doc MP) ou o campo nas integrações; ou MP_PAYOUT_PRODUCTION_PLAIN=true apenas se o suporte MP autorizar.`
    }
    return { ok: false, status: res.status, message, raw: parsed }
  }

  const obj = parsed as Record<string, unknown> | null
  const intentId =
    obj && typeof obj.id === 'string'
      ? obj.id
      : obj && typeof obj.intent_id === 'string'
        ? obj.intent_id
        : null

  return { ok: true, status: res.status, intentId, raw: parsed }
}
