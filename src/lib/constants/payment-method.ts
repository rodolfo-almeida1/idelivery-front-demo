export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: 'Dinheiro',
  PIX: 'PIX',
  CREDIT_CARD: 'Cartão de crédito',
  DEBIT_CARD: 'Cartão de débito',
  ONLINE: 'Online',
}

const CARD_MODE_LABELS: Record<string, string> = {
  ONLINE: 'Pagamento no checkout (online)',
  TERMINAL: 'Cartão na entrega / maquineta',
  PRESENT: 'Cartão na entrega / maquineta',
  online: 'Pagamento no checkout (online)',
  terminal: 'Cartão na entrega / maquineta',
}

export function paymentMethodLabel(method: string | null | undefined): string {
  if (!method) return 'Não informado'
  return PAYMENT_METHOD_LABELS[method] || method
}

export function cardCheckoutModeLabel(mode: string | null | undefined): string | null {
  if (!mode) return null
  return CARD_MODE_LABELS[mode] || mode
}

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: 'Pagamento pendente',
  paid: 'Pagamento confirmado',
  failed: 'Pagamento falhou',
  refunded: 'Pagamento reembolsado',
}

export function paymentStatusLabel(status: string | null | undefined): string {
  if (!status) return '—'
  return PAYMENT_STATUS_LABELS[status] || status
}

/** Rótulo curto para cards do PDV / pedidos ao vivo. */
export function pdvPaymentMethodShort(method: string | null | undefined): string | null {
  const pmRaw = method ? String(method).trim().toUpperCase().replace(/-/g, '_') : ''
  if (!pmRaw) return null
  if (pmRaw === 'CASH') return 'Dinheiro'
  if (pmRaw === 'PIX') return 'PIX'
  if (pmRaw === 'CREDIT_CARD' || pmRaw === 'DEBIT_CARD') return 'Cartão'
  if (pmRaw === 'ONLINE') return 'Online'
  const full = paymentMethodLabel(pmRaw)
  return full.length > 12 ? full.split(' ')[0]! : full
}

export function isOnlineCheckoutPayment(input: {
  paymentMethod: string | null | undefined
  cardCheckoutMode?: string | null | undefined
}): boolean {
  const pmRaw = input.paymentMethod ? String(input.paymentMethod).trim().toUpperCase().replace(/-/g, '_') : ''
  if (pmRaw === 'PIX' || pmRaw === 'ONLINE') return true
  if (pmRaw === 'CREDIT_CARD' || pmRaw === 'DEBIT_CARD') {
    return String(input.cardCheckoutMode || '').trim().toLowerCase() === 'online'
  }
  return false
}

/** Uma linha para painel, cupom térmico e relatórios (ex.: "PIX (Online)", "Dinheiro (Pendente)"). */
export function orderPaymentSummaryLine(input: {
  paymentMethod: string | null | undefined
  paymentStatus?: string | null | undefined
  cardCheckoutMode?: string | null | undefined
}): string {
  const pmRaw = input.paymentMethod ? String(input.paymentMethod).trim().toUpperCase().replace(/-/g, '_') : ''
  const stRaw =
    input.paymentStatus != null && String(input.paymentStatus).trim() !== ''
      ? String(input.paymentStatus).trim().toLowerCase()
      : 'pending'

  const parenStatus = (): string => {
    if (stRaw === 'paid') return 'Pago'
    if (stRaw === 'pending') return 'Pendente'
    if (stRaw === 'failed') return 'Falhou'
    if (stRaw === 'refunded') return 'Reembolsado'
    return paymentStatusLabel(stRaw)
  }

  if (!pmRaw) return 'Não informado'

  const base = paymentMethodLabel(pmRaw)

  /** Pagamento online (PIX / cartão no checkout): aguardando confirmação ≠ “pendente” no cupom. */
  const onlineAwaitingLabel = (): string => {
    if (stRaw === 'paid') return 'Pago'
    if (stRaw === 'pending') return 'Online'
    return parenStatus()
  }

  if (pmRaw === 'PIX') {
    return `${base} (${onlineAwaitingLabel()})`
  }

  if (pmRaw === 'CREDIT_CARD' || pmRaw === 'DEBIT_CARD') {
    const m = (input.cardCheckoutMode || '').trim().toLowerCase()
    const channel = m === 'online' ? 'Online' : 'Na entrega'
    if (m === 'online') {
      return `${base} · ${channel} (${onlineAwaitingLabel()})`
    }
    return `${base} · ${channel} (${parenStatus()})`
  }

  if (pmRaw === 'ONLINE') {
    return `${base} (${onlineAwaitingLabel()})`
  }

  return `${base} (${parenStatus()})`
}
