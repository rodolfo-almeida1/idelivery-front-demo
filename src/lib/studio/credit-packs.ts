import { URLS } from '@/lib/constants/domains'

/** Pacotes públicos Studio (valor e quantidade sempre validados no servidor). */
export const STUDIO_CREDIT_PACKS = {
  p10: {
    id: 'p10' as const,
    credits: 10,
    priceBrl: 19.9,
    title: 'Pacote Studio AI — 10 imagens',
    description: '10 créditos para gerar artes no Studio (1 crédito = 1 imagem).',
  },
  p30: {
    id: 'p30' as const,
    credits: 30,
    priceBrl: 49.9,
    title: 'Pacote Studio — 30 imagens IA',
    description: '30 créditos para o Studio.',
  },
  p100: {
    id: 'p100' as const,
    credits: 100,
    priceBrl: 129.9,
    title: 'Pacote Studio AI — 100 imagens',
    description: '100 créditos — melhor custo por imagem.',
  },
}

export type StudioCreditPackId = keyof typeof STUDIO_CREDIT_PACKS

export function isStudioCreditPackId(value: unknown): value is StudioCreditPackId {
  return typeof value === 'string' && value in STUDIO_CREDIT_PACKS
}

/** Formato gravado em `external_reference` do pagamento Mercado Pago. */
export function buildStudioCreditsExternalReference(params: {
  tenantId: string
  packId: StudioCreditPackId
  nonce: string
}): string {
  return `studio-credits:${params.tenantId}:${params.packId}:${params.nonce}`
}

export function parseStudioCreditsExternalReference(value: unknown): {
  tenantId: string
  packId: StudioCreditPackId
  nonce: string
} | null {
  const raw = String(value || '').trim()
  if (!raw.startsWith('studio-credits:')) return null
  const inner = raw.slice('studio-credits:'.length)
  const tenantEnd = inner.indexOf(':')
  if (tenantEnd <= 0) return null
  const tenantId = inner.slice(0, tenantEnd)
  const afterTenant = inner.slice(tenantEnd + 1)
  const packEnd = afterTenant.indexOf(':')
  if (packEnd <= 0) return null
  const packIdRaw = afterTenant.slice(0, packEnd)
  const nonce = afterTenant.slice(packEnd + 1)
  if (!tenantId || !packIdRaw || !nonce) return null
  if (!isStudioCreditPackId(packIdRaw)) return null
  return { tenantId, packId: packIdRaw, nonce }
}

export function packsForTenantApi(): Array<{
  id: StudioCreditPackId
  credits: number
  priceBrl: number
  title: string
  description: string
}> {
  return Object.values(STUDIO_CREDIT_PACKS).map((p) => ({
    id: p.id,
    credits: p.credits,
    priceBrl: p.priceBrl,
    title: p.title,
    description: p.description,
  }))
}

/** Monta prefêrencia Checkout Pro Mercado Pago (redirecionamento). */
export async function createMercadoPagoStudioCreditsPreference(params: {
  accessToken: string
  tenantId: string
  tenantName: string
  payerEmail: string | null
  payerName: string | null
  externalReference: string
  pack: (typeof STUDIO_CREDIT_PACKS)[StudioCreditPackId]
}) {
  const amount = Number(params.pack.priceBrl.toFixed(2))

  const body = {
    items: [
      {
        title: params.pack.title.slice(0, 127),
        description: params.pack.description.slice(0, 255),
        quantity: 1,
        currency_id: 'BRL',
        unit_price: amount,
      },
    ],
    external_reference: params.externalReference,
    notification_url: `${URLS.APP}/api/payment/webhook`,
    statement_descriptor: 'IDELIVERY ST',
    payer: {
      email: params.payerEmail ?? undefined,
      name: params.payerName ?? undefined,
    },
    metadata: {
      source: 'idelivery-studio-credits',
      tenantId: params.tenantId,
      packId: params.pack.id,
    },
    back_urls: {
      success: `${URLS.APP}/studio?studioCredits=success`,
      pending: `${URLS.APP}/studio?studioCredits=pending`,
      failure: `${URLS.APP}/studio?studioCredits=failure`,
    },
    auto_return: 'approved' as const,
    binary_mode: false,
  }

  const response = await fetch('https://api.mercadopago.com/checkout/preferences', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    cache: 'no-store',
  })

  if (!response.ok) {
    const text = await response.text().catch(() => '')
    throw new Error(`Falha ao criar checkout Studio (${response.status}): ${text.slice(0, 320)}`)
  }

  return response.json() as Promise<{ init_point?: string; sandbox_init_point?: string }>
}
