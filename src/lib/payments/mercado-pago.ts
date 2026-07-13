import { PaymentGateway, PaymentMethod, PaymentMode } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { URLS } from '@/lib/constants/domains'
import {
  getMercadoPagoPlatformIntegrationsFromDatabase,
  resolvePlatformMasterAccessToken,
  resolvePlatformMasterPublicKey,
  resolvePlatformMasterWebhookSecret,
} from '@/lib/payments/platform-integrations-storage'

export type MercadoPagoReceivingMode = 'TENANT_OWN_MP' | 'PLATFORM_MASTER_MP'

type ResolvedMercadoPagoCredentials = {
  tenantId: string
  accessToken: string
  publicKey: string | null
  receivingMode: MercadoPagoReceivingMode
  webhookSecret: string | null
}

function normalizeReceivingMode(value: unknown): MercadoPagoReceivingMode | null {
  if (value === 'TENANT_OWN_MP' || value === 'PLATFORM_MASTER_MP') return value
  return null
}

function mapPaymentModeToReceivingMode(mode: PaymentMode): MercadoPagoReceivingMode {
  return mode === PaymentMode.CENTRALIZED ? 'PLATFORM_MASTER_MP' : 'TENANT_OWN_MP'
}

export async function resolveMercadoPagoCredentials(
  tenantId: string
): Promise<{ ok: true; data: ResolvedMercadoPagoCredentials } | { ok: false; error: string }> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      id: true,
      paymentMode: true,
      paymentGatewayConfigs: {
        where: { gateway: PaymentGateway.MERCADO_PAGO },
        take: 1,
        select: {
          isActive: true,
          apiKey: true,
          publicKey: true,
          webhookSecret: true,
          config: true,
        },
      },
    },
  })

  if (!tenant) return { ok: false, error: 'Tenant não encontrado' }
  const config = tenant.paymentGatewayConfigs[0]
  const configReceivingMode = normalizeReceivingMode((config?.config as any)?.receivingMode)
  const receivingMode = configReceivingMode ?? mapPaymentModeToReceivingMode(tenant.paymentMode)

  if (receivingMode === 'PLATFORM_MASTER_MP') {
    const storedMp = await getMercadoPagoPlatformIntegrationsFromDatabase()
    const accessToken = resolvePlatformMasterAccessToken(storedMp)

    if (!accessToken) {
      return { ok: false, error: 'Token da conta master Mercado Pago não configurado (painel Integrações ou variáveis de ambiente)' }
    }

    return {
      ok: true,
      data: {
        tenantId,
        accessToken,
        publicKey: resolvePlatformMasterPublicKey(storedMp),
        receivingMode,
        webhookSecret: resolvePlatformMasterWebhookSecret(storedMp, config?.webhookSecret),
      },
    }
  }

  if (!config || !config.isActive) {
    return { ok: false, error: 'Mercado Pago não está ativo para este tenant' }
  }
  if (!config.apiKey) {
    return { ok: false, error: 'Token do Mercado Pago não configurado para o lojista' }
  }

  return {
    ok: true,
    data: {
      tenantId,
      accessToken: config.apiKey,
      publicKey: config.publicKey || null,
      receivingMode,
      webhookSecret: config.webhookSecret || null,
    },
  }
}

function buildAllowedPaymentTypes(paymentMethod: PaymentMethod): string[] {
  if (paymentMethod === PaymentMethod.PIX) return ['pix']
  if (paymentMethod === PaymentMethod.CREDIT_CARD) return ['credit_card']
  if (paymentMethod === PaymentMethod.DEBIT_CARD) return ['debit_card']
  return ['pix', 'credit_card', 'debit_card']
}

function buildExcludedPaymentTypes(paymentMethod: PaymentMethod) {
  const all: Array<'pix' | 'credit_card' | 'debit_card'> = ['pix', 'credit_card', 'debit_card']
  const allowed = new Set(buildAllowedPaymentTypes(paymentMethod))
  return all.filter((id) => !allowed.has(id)).map((id) => ({ id }))
}

/** MLB — alimentação / delivery genérico (antifraude quando não há mapeamento ML próprio). */
export const MERCADO_PAGO_MLB_DEFAULT_CATEGORY_ID = 'MLB437616'

export function buildMercadoPagoStatementDescriptor(tenantName: string): string {
  const s = tenantName.trim().slice(0, 13).toUpperCase()
  return s || 'IDELIVERY'
}

/** Divide nome completo para payer.first_name / payer.last_name (qualidade MP / antifraude). */
export function splitCustomerNameForMercadoPago(full: string | null | undefined): {
  first_name?: string
  last_name?: string
} {
  const t = full?.trim()
  if (!t) return {}
  const parts = t.split(/\s+/).filter(Boolean)
  if (parts.length === 0) return {}
  if (parts.length === 1) return { first_name: parts[0] }
  return { first_name: parts[0], last_name: parts.slice(1).join(' ') }
}

function absolutizePublicImageUrl(url: string | null | undefined): string | undefined {
  const u = url?.trim()
  if (!u) return undefined
  if (/^https?:\/\//i.test(u)) return u
  const path = u.startsWith('/') ? u : `/${u}`
  return `${URLS.BASE}${path}`
}

export type OrderSliceForMercadoPagoItems = {
  id: string
  orderNumber: string
  total: number
  deliveryFee: number
  items: Array<{
    quantity: number
    totalPrice: number
    product: {
      id: string
      name: string
      description: string | null
      image: string | null
    }
  }>
}

/** Itens em additional_info.items (Checkout Transparente / qualidade da integração). */
export function buildMercadoPagoAdditionalInfoItemsFromOrder(
  order: OrderSliceForMercadoPagoItems
): Array<{
  id: string
  title: string
  description: string
  category_id: string
  quantity: number
  unit_price: number
  picture_url?: string
}> {
  const cat = MERCADO_PAGO_MLB_DEFAULT_CATEGORY_ID
  const target = Number(order.total.toFixed(2))

  const mkLine = (
    id: string,
    title: string,
    description: string,
    quantity: number,
    unitPrice: number,
    picture_url?: string
  ) => ({
    id: id.slice(0, 256),
    title: title.slice(0, 256),
    description: description.slice(0, 256),
    category_id: cat,
    quantity: Math.max(1, quantity),
    unit_price: Number(unitPrice.toFixed(2)),
    ...(picture_url ? { picture_url } : {}),
  })

  if (!order.items?.length) {
    return [mkLine(order.id, `Pedido #${order.orderNumber}`, `Pedido #${order.orderNumber}`, 1, target)]
  }

  const lines: ReturnType<typeof mkLine>[] = []
  for (let i = 0; i < order.items.length; i++) {
    const line = order.items[i]
    const qty = Math.max(1, line.quantity)
    const unit = Number((line.totalPrice / qty).toFixed(2))
    const pic = absolutizePublicImageUrl(line.product.image)
    lines.push(
      mkLine(
        line.product.id || `${order.id}-${i}`,
        line.product.name,
        line.product.description?.trim() || line.product.name,
        qty,
        unit,
        pic
      )
    )
  }

  if (order.deliveryFee > 0.009) {
    lines.push(
      mkLine(`${order.id}-delivery`, 'Taxa de entrega', 'Taxa de entrega', 1, Number(order.deliveryFee.toFixed(2)))
    )
  }

  const sum = lines.reduce((s, l) => s + l.quantity * l.unit_price, 0)
  if (Math.abs(sum - target) > 0.08) {
    return [
      mkLine(order.id, `Pedido #${order.orderNumber}`, `Pedido #${order.orderNumber} — Total`, 1, target),
    ]
  }

  return lines
}

export async function createMercadoPagoPreference(params: {
  accessToken: string
  orderId: string
  orderNumber: string
  amount: number
  customerName: string | null
  customerEmail?: string | null
  paymentMethod: PaymentMethod
  tenantSlug: string
  tenantName: string
}) {
  const paymentTypes = buildAllowedPaymentTypes(params.paymentMethod)
  const baseUrl = `${URLS.MENU}/${params.tenantSlug}`
  const body = {
    external_reference: params.orderId,
    notification_url: `${URLS.APP}/api/payment/webhook`,
    statement_descriptor: params.tenantName.slice(0, 13).toUpperCase(),
    items: [
      {
        id: params.orderId,
        title: `Pedido #${params.orderNumber}`,
        quantity: 1,
        unit_price: Number(params.amount.toFixed(2)),
        currency_id: 'BRL',
      },
    ],
    payer: {
      name: params.customerName || undefined,
      email: params.customerEmail || undefined,
    },
    payment_methods: {
      excluded_payment_types: buildExcludedPaymentTypes(params.paymentMethod),
      excluded_payment_methods: [],
      installments: paymentTypes.includes('credit_card') ? 12 : 1,
    },
    back_urls: {
      success: `${baseUrl}/meus-pedidos?payment=success`,
      pending: `${baseUrl}/meus-pedidos?payment=pending`,
      failure: `${baseUrl}/meus-pedidos?payment=failure`,
    },
    auto_return: 'approved',
    binary_mode: false,
    metadata: {
      orderId: params.orderId,
      orderNumber: params.orderNumber,
      source: 'idelivery',
    },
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
    const text = await response.text()
    throw new Error(`Falha ao criar preferência Mercado Pago (${response.status}): ${text.slice(0, 300)}`)
  }

  return response.json()
}

/**
 * Pagamento com cartão tokenizado pelo Payment Brick (sem redirecionar para o app MP).
 * `formData` é o objeto enviado pelo Brick (token, payment_method_id, installments, payer, etc.).
 */
export async function createMercadoPagoPaymentFromBrickForm(params: {
  accessToken: string
  orderId: string
  orderNumber: string
  amount: number
  customerName: string | null
  customerEmail: string | null
  tenantName: string
  formData: Record<string, unknown>
  /** Do MercadoPago.js V2 (`getDeviceId`) — qualidade MP / antifraude */
  deviceId?: string | null
  /** Linhas do pedido para `additional_info.items` (Checkout Transparente). */
  additionalInfoItems?: ReturnType<typeof buildMercadoPagoAdditionalInfoItemsFromOrder>
}) {
  const fd = params.formData
  const token =
    typeof fd.token === 'string'
      ? fd.token
      : typeof (fd as { formData?: { token?: string } }).formData?.token === 'string'
        ? (fd as { formData: { token: string } }).formData.token
        : null
  if (!token) {
    throw new Error('Token do cartão não recebido. Tente novamente.')
  }

  const paymentMethodId =
    typeof fd.payment_method_id === 'string'
      ? fd.payment_method_id
      : typeof (fd as { paymentMethodId?: string }).paymentMethodId === 'string'
        ? (fd as { paymentMethodId: string }).paymentMethodId
        : 'visa'

  let installments = 1
  if (typeof fd.installments === 'number' && Number.isFinite(fd.installments)) {
    installments = Math.max(1, Math.min(18, Math.floor(fd.installments)))
  } else if (fd.installments != null) {
    const n = parseInt(String(fd.installments), 10)
    if (Number.isFinite(n)) installments = Math.max(1, Math.min(18, n))
  }

  const issuerRaw = fd.issuer_id ?? (fd as { issuerId?: unknown }).issuerId
  const issuerId =
    issuerRaw != null && String(issuerRaw).trim() !== '' ? String(issuerRaw) : undefined

  const payerEmail =
    params.customerEmail?.trim() ||
    (typeof (fd.payer as { email?: string } | undefined)?.email === 'string'
      ? (fd.payer as { email: string }).email
      : null) ||
    `pedido-${params.orderId.slice(0, 12)}@idelivery.app`

  const fromOrder = splitCustomerNameForMercadoPago(params.customerName)
  const payerFd = fd.payer as { first_name?: string; last_name?: string } | undefined
  const payerFirstName =
    (typeof payerFd?.first_name === 'string' && payerFd.first_name.trim()
      ? payerFd.first_name.trim()
      : undefined) ?? fromOrder.first_name
  const payerLastName =
    (typeof payerFd?.last_name === 'string' && payerFd.last_name.trim()
      ? payerFd.last_name.trim()
      : undefined) ?? fromOrder.last_name

  const additionalItems =
    params.additionalInfoItems?.length ?
      params.additionalInfoItems
    : [
        {
          id: params.orderId,
          title: `Pedido #${params.orderNumber}`,
          description: `Pedido #${params.orderNumber}`,
          category_id: MERCADO_PAGO_MLB_DEFAULT_CATEGORY_ID,
          quantity: 1,
          unit_price: Number(params.amount.toFixed(2)),
        },
      ]

  const body: Record<string, unknown> = {
    transaction_amount: Number(params.amount.toFixed(2)),
    token,
    description: `Pedido #${params.orderNumber} - ${params.tenantName}`.slice(0, 255),
    installments,
    payment_method_id: paymentMethodId,
    external_reference: params.orderId,
    notification_url: `${URLS.APP}/api/payment/webhook`,
    statement_descriptor: buildMercadoPagoStatementDescriptor(params.tenantName),
    payer: {
      email: payerEmail,
      ...(payerFirstName ? { first_name: payerFirstName } : {}),
      ...(payerLastName ? { last_name: payerLastName } : {}),
    },
    additional_info: {
      items: additionalItems,
    },
    metadata: {
      orderId: params.orderId,
      orderNumber: params.orderNumber,
      source: 'idelivery',
    },
  }

  if (issuerId) body.issuer_id = issuerId

  const dev = params.deviceId?.trim()
  if (dev) body.device_id = dev

  // Usa os últimos 12 chars do token do cartão como sufixo — o token é único por tentativa,
  // mas estável entre retentativas da mesma sessão. Evita cobranças duplicadas por duplo-clique.
  const idempotencyKey = `card-brick-${params.orderId}-${token.slice(-12)}`

  const response = await fetch('https://api.mercadopago.com/v1/payments', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
      'X-Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(body),
    cache: 'no-store',
  })

  const json = await response.json().catch(() => ({}))
  if (!response.ok) {
    const msg =
      typeof json.message === 'string'
        ? json.message
        : Array.isArray(json.cause) && json.cause[0]?.description
          ? String(json.cause[0].description)
        : `Erro ${response.status}`
    throw new Error(msg.slice(0, 280))
  }

  return json
}

const RESERVED_MERCADO_EXTERNAL_PREFIXES = [
  'subs:',
  'subs-rec:',
  'subs-first:',
  'studio-credits:',
] as const

/** PIX/assinatura/Studio não usam fluxo `Order`; evita erro `order_not_found` no webhook. */
export function isReservedMercadoPaymentExternalRef(value: unknown): boolean {
  const r = typeof value === 'string' ? value.trim() : ''
  return RESERVED_MERCADO_EXTERNAL_PREFIXES.some((p) => r.startsWith(p))
}

/** Identificador do pedido no iDelivery gravado no pagamento MP (nunca confiar só no paymentId). */
export function getOrderIdFromMercadoPagoPayment(payment: {
  external_reference?: unknown
  metadata?: { orderId?: unknown }
}): string | null {
  const ref = payment?.external_reference
  let candidate: string | null =
    typeof ref === 'string' && ref.trim()
      ? ref.trim()
      : typeof payment?.metadata?.orderId === 'string' && payment.metadata.orderId.trim()
        ? payment.metadata.orderId.trim()
        : null
  if (candidate && isReservedMercadoPaymentExternalRef(candidate)) return null
  return candidate
}

export async function getMercadoPagoPayment(accessToken: string, paymentId: string) {
  const response = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
  })

  if (!response.ok) {
    const text = await response.text()
    throw new Error(`Falha ao consultar pagamento Mercado Pago (${response.status}): ${text.slice(0, 300)}`)
  }

  return response.json()
}

export async function createMercadoPagoPixPayment(params: {
  accessToken: string
  orderId: string
  orderNumber: string
  amount: number
  customerName: string | null
  customerEmail?: string | null
  tenantName: string
  additionalInfoItems?: ReturnType<typeof buildMercadoPagoAdditionalInfoItemsFromOrder>
}) {
  const payerEmail =
    params.customerEmail?.trim() ||
    `pedido-${params.orderId.slice(0, 12)}@idelivery.app`

  const { first_name, last_name } = splitCustomerNameForMercadoPago(params.customerName)

  const additionalItems =
    params.additionalInfoItems?.length ?
      params.additionalInfoItems
    : [
        {
          id: params.orderId,
          title: `Pedido #${params.orderNumber}`,
          description: `Pedido #${params.orderNumber}`,
          category_id: MERCADO_PAGO_MLB_DEFAULT_CATEGORY_ID,
          quantity: 1,
          unit_price: Number(params.amount.toFixed(2)),
        },
      ]

  const body = {
    transaction_amount: Number(params.amount.toFixed(2)),
    description: `Pedido #${params.orderNumber} - ${params.tenantName}`.slice(0, 255),
    payment_method_id: 'pix',
    external_reference: params.orderId,
    notification_url: `${URLS.APP}/api/payment/webhook`,
    statement_descriptor: buildMercadoPagoStatementDescriptor(params.tenantName),
    payer: {
      email: payerEmail,
      ...(first_name ? { first_name } : {}),
      ...(last_name ? { last_name } : {}),
    },
    additional_info: {
      items: additionalItems,
    },
    metadata: {
      orderId: params.orderId,
      orderNumber: params.orderNumber,
      source: 'idelivery',
    },
  }

  const response = await fetch('https://api.mercadopago.com/v1/payments', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
      'X-Idempotency-Key': `pix-${params.orderId}`,
    },
    body: JSON.stringify(body),
    cache: 'no-store',
  })

  if (!response.ok) {
    const text = await response.text()
    throw new Error(`Falha ao criar PIX Mercado Pago (${response.status}): ${text.slice(0, 300)}`)
  }

  return response.json()
}
