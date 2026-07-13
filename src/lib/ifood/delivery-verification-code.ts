import { extractIfoodOrderDetailsFromPayload } from '@/lib/ifood/order-context'

function asRecord(v: unknown): Record<string, unknown> | null {
  if (v !== null && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>
  return null
}

function str(v: unknown): string {
  return v == null ? '' : String(v).trim()
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '')
}

export function isIfoodDeliveryDropCodeEvent(eventCode: string): boolean {
  const code = eventCode.trim().toUpperCase().replace(/^ORDER_/, '')
  return code === 'DELIVERY_DROP_CODE_REQUESTED' || code === 'DDCR'
}

/** Código no metadata do evento DELIVERY_DROP_CODE_REQUESTED. */
export function extractDeliveryCodeFromIfoodEvent(rawPayload: unknown): string | null {
  const root = asRecord(rawPayload)
  if (!root) return null
  const meta = asRecord(root.metadata)
  const code = str(meta?.CODE ?? meta?.code)
  return code.length >= 4 ? code : null
}

/** Últimos 4 dígitos do telefone do cliente (fallback documentado para entrega própria). */
function lastFourPhoneDigits(phone: string): string | null {
  const digits = digitsOnly(phone)
  if (digits.length < 4) return null
  return digits.slice(-4)
}

/**
 * Código para POST /orders/{id}/verifyDeliveryCode (entrega própria).
 * Ordem: salvo no payload → evento DDCR → telefone do pedido/detalhes iFood.
 */
export function extractIfoodDeliveryVerificationCode(args: {
  externalPayload: unknown
  orderDetails?: unknown
  customerPhone?: string | null
}): string | null {
  const root = asRecord(args.externalPayload)
  const stored = str(root?.ifoodDeliveryVerificationCode)
  if (stored.length >= 4) return stored

  const fromEvent = extractDeliveryCodeFromIfoodEvent(root?.ifoodWebhookEvent)
  if (fromEvent) return fromEvent

  const details =
    asRecord(args.orderDetails) ?? extractIfoodOrderDetailsFromPayload(args.externalPayload)
  const customer = asRecord(details?.customer)
  const phone = asRecord(customer?.phone)
  const fromDetails = lastFourPhoneDigits(
    [str(phone?.countryCode), str(phone?.areaCode), str(phone?.number)].filter(Boolean).join('')
  )
  if (fromDetails) return fromDetails

  const fromOrder = lastFourPhoneDigits(args.customerPhone ?? '')
  if (fromOrder) return fromOrder

  return null
}

export function mergeIfoodDeliveryVerificationCode(
  externalPayload: unknown,
  code: string
): Record<string, unknown> {
  const root = asRecord(externalPayload) ?? {}
  return { ...root, ifoodDeliveryVerificationCode: code }
}
