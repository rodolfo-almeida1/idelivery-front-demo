/**
 * Formatação de cupom térmico (texto / ESC/POS / HTML preview) — sem rede TCP.
 */
import { orderPaymentSummaryLine } from '@/lib/constants/payment-method'
import { formatReceiptItemBlock } from '@/lib/print/format-receipt-item-lines'
import { receiptCharColumns, type ThermalPaperWidth } from '@/lib/print/paper-width'
import type { ReceiptPreferences } from '@/lib/print/receipt-preferences'
import { formatCnpjForReceipt } from '@/lib/print/receipt-preferences'
import { wrapThermalBrowserDocument } from '@/lib/print/thermal-browser-document'

export interface ThermalPrintOptions extends Partial<ReceiptPreferences> {
  printerIP?: string
  printerPort?: number
  paperWidth?: 58 | 80 // mm
  encoding?: 'UTF-8' | 'ISO-8859-1'
}

export interface OrderPrintData {
  orderNumber: string
  customerName: string
  customerPhone: string | null
  customerAddress?: string
  createdAt: Date
  items: Array<{
    name: string
    quantity: number
    price: number
    notes?: string | null
    categoryName?: string | null
    description?: string | null
    variants?: Array<{ name: string; value?: string; price?: number }>
    extras?: Array<{ name: string; price: number }>
  }>
  subtotal: number
  deliveryFee?: number
  discount?: number
  total: number
  paymentMethod?: string
  paymentStatus?: string | null
  cardCheckoutMode?: string | null
  notes?: string | null
  tenantName: string
  /** DELIVERY | PICKUP | DINE_IN | TABLE etc. */
  orderType?: string | null
  /** Data/hora de agendamento (encomendas/pedidos agendados). */
  scheduledFor?: Date | string | null
}

const ESC = '\x1B'
const GS = '\x1D'
const INIT = `${ESC}\x40`
const BOLD_ON = `${ESC}\x45\x01`
const BOLD_OFF = `${ESC}\x45\x00`
const NORMAL_SIZE = `${ESC}\x21\x00`
const FONT_A = `${ESC}\x4D\x00`
const DOUBLE_STRIKE_OFF = `${ESC}\x47\x00`

function resolveReceiptWidth(options?: ThermalPrintOptions): number {
  const pw: ThermalPaperWidth = options?.paperWidth === 80 ? 80 : 58
  return receiptCharColumns(pw)
}

export function looksLikeHtmlPayload(content: string): boolean {
  const head = String(content || '').trimStart().slice(0, 120).toLowerCase()
  return head.startsWith('<!doctype') || head.startsWith('<html') || head.includes('<body')
}

/** Mapeia enum PaymentMethod e valores legados para rótulo em português. */
export function formatPaymentMethodLabel(method: string | undefined | null): string | undefined {
  if (!method || !String(method).trim()) return undefined
  const key = String(method).trim().toUpperCase().replace(/-/g, '_')
  const map: Record<string, string> = {
    CASH: 'Dinheiro',
    CREDIT_CARD: 'Cartão de crédito',
    DEBIT_CARD: 'Cartão de débito',
    PIX: 'PIX',
    ONLINE: 'Pagamento online',
  }
  return map[key] ?? method.trim()
}

/** Remove caracteres fora do intervalo que a térmica costuma interpretar como Latin-1. */
function sanitizeThermalText(input: string): string {
  return String(input || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[^\t\n\x20-\x7E\xA0-\xFF]/gu, '?')
}

/** Converte string com code points 0x00–0xFF (incl. comandos ESC/POS) para buffer na fiação. */
export function stringToThermalWire(s: string): Buffer {
  const bytes: number[] = []
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    bytes.push(c <= 0xff ? c : 0x3f)
  }
  return Buffer.from(bytes)
}

function centerText(text: string, width: number): string {
  const t = text.length > width ? text.slice(0, width) : text
  const padding = Math.max(0, Math.floor((width - t.length) / 2))
  return ' '.repeat(padding) + t + ' '.repeat(width - t.length - padding)
}

function padLine(left: string, right: string, width: number): string {
  const r = right.trim()
  let l = left.trim()
  const minGap = 1
  if (l.length + minGap + r.length <= width) {
    return l + ' '.repeat(width - l.length - r.length) + r
  }
  const maxLeft = Math.max(6, width - r.length - minGap - 1)
  if (l.length > maxLeft) {
    l = l.slice(0, Math.max(1, maxLeft - 1)) + '.'
  }
  const gap = width - l.length - r.length
  return l + ' '.repeat(Math.max(minGap, gap)) + r
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

/** Resolve a data de agendamento (Date ou string ISO) para Date válido. */
function resolveScheduledDate(value?: Date | string | null): Date | null {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Quebra de linha por palavra para caber na largura da térmica. */
function wordWrapPlain(text: string, maxChars: number): string[] {
  const words = sanitizeThermalText(text).split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const lines: string[] = []
  let cur = ''
  const flushLongWord = (word: string) => {
    let rest = word
    while (rest.length > maxChars) {
      lines.push(rest.slice(0, maxChars))
      rest = rest.slice(maxChars)
    }
    return rest
  }
  for (const w of words) {
    const candidate = cur ? `${cur} ${w}` : w
    if (candidate.length <= maxChars) {
      cur = candidate
    } else {
      if (cur) lines.push(cur)
      if (w.length > maxChars) {
        cur = flushLongWord(w)
      } else {
        cur = w
      }
    }
  }
  if (cur) lines.push(cur)
  return lines
}


/**
 * Empurra item de detalhe (variante/extra) com indentação em continuações.
 * Preço opcional alinhado à direita na última linha.
 */
function pushDetail(out: string[], prefix: string, text: string, price: number | undefined, width: number) {
  const W = width
  const indent = ' '.repeat(prefix.length)
  const priceStr = price != null && price > 0.009 ? `+R$${price.toFixed(2)}` : ''
  const textClean = sanitizeThermalText(text)
  const budget = Math.max(6, W - prefix.length - (priceStr ? priceStr.length + 1 : 0))
  const lines = wordWrapPlain(textClean, budget)
  if (lines.length === 0) return

  if (!priceStr) {
    out.push(prefix + lines[0])
    for (let i = 1; i < lines.length; i++) out.push(indent + lines[i])
    return
  }
  if (lines.length === 1) {
    out.push(padLine(prefix + lines[0], priceStr, W))
  } else {
    for (let i = 0; i < lines.length - 1; i++) {
      out.push(i === 0 ? prefix + lines[i] : indent + lines[i])
    }
    out.push(padLine(indent + lines[lines.length - 1], priceStr, W))
  }
}

function buildReceiptBody(data: OrderPrintData, options?: ThermalPrintOptions): string {
  const W = resolveReceiptWidth(options)
  const SEP = '-'.repeat(W)
  const HDR = '='.repeat(W)
  const out: string[] = []

  const paymentLine = orderPaymentSummaryLine({
    paymentMethod: data.paymentMethod,
    paymentStatus: data.paymentStatus,
    cardCheckoutMode: data.cardCheckoutMode,
  })

  // ── Cabeçalho ──────────────────────────────────
  out.push(HDR)
  // Nome da loja: wrap se longo, cada linha centrada
  const tenantRaw = sanitizeThermalText(data.tenantName || 'Loja').toUpperCase()
  for (const ln of wordWrapPlain(tenantRaw, W)) out.push(centerText(ln, W))
  if (options?.showCnpj) {
    const cnpj = formatCnpjForReceipt(options.tenantDocument)
    if (cnpj) out.push(centerText(`CNPJ: ${cnpj}`, W))
  }
  out.push(HDR)
  out.push('')

  // ── Dados do pedido ────────────────────────────
  out.push(`Pedido: #${sanitizeThermalText(data.orderNumber)}`)
  out.push(`Data:   ${formatDate(data.createdAt)}`)

  if (data.orderType) {
    const typeLabel = (() => {
      const t = String(data.orderType).toUpperCase()
      if (t === 'DELIVERY') return 'DELIVERY'
      if (t === 'PICKUP') return 'RETIRADA'
      if (t === 'DINE_IN' || t === 'TABLE') return 'MESA / SALAO'
      return null
    })()
    if (typeLabel) out.push(`Tipo:   ${typeLabel}`)
  }

  const scheduledDate = resolveScheduledDate(data.scheduledFor)
  if (scheduledDate) {
    out.push(SEP)
    out.push('** AGENDADO **')
    out.push(`Data:   ${formatDate(scheduledDate)}`)
  }

  out.push(SEP)
  out.push(`Cliente: ${sanitizeThermalText(data.customerName)}`)
  if (data.customerPhone) out.push(`Tel:     ${sanitizeThermalText(data.customerPhone)}`)
  if (data.customerAddress) {
    const addrLines = wordWrapPlain(data.customerAddress, W - 9)
    if (addrLines[0]) out.push(`Endereco: ${addrLines[0]}`)
    for (let i = 1; i < addrLines.length; i++) out.push(`          ${addrLines[i]}`)
  }
  out.push(SEP)

  // ── Itens ──────────────────────────────────────
  out.push('')
  out.push(centerText('ITENS DO PEDIDO', W))
  const totalItems = data.items.reduce((s, i) => s + i.quantity, 0)
  out.push(`Total de itens: ${totalItems}`)
  out.push(SEP)

  const receiptPrefs: ReceiptPreferences = {
    showCnpj: options?.showCnpj === true,
    showCategory: options?.showCategory === true,
    showDescription: options?.showDescription === true,
    pizzaDisplayMode: options?.pizzaDisplayMode === 'fraction' ? 'fraction' : 'full_name',
    addonQuantityMode:
      options?.addonQuantityMode === 'group_multiply' ||
      options?.addonQuantityMode === 'separate_lines'
        ? options.addonQuantityMode
        : 'group_keep',
    tenantDocument: options?.tenantDocument,
  }

  for (const item of data.items) {
    out.push('')
    const block = formatReceiptItemBlock(
      item,
      receiptPrefs,
      W,
      wordWrapPlain,
      sanitizeThermalText,
      pushDetail
    )
    out.push(...block)

    const lineTotal = item.price * item.quantity
    const priceStr = `R$ ${lineTotal.toFixed(2)}`
    out.push(' '.repeat(Math.max(0, W - priceStr.length)) + priceStr)
    out.push(SEP)
  }

  // ── Totais ─────────────────────────────────────
  out.push('')
  out.push(padLine('Subtotal', `R$ ${data.subtotal.toFixed(2)}`, W))
  if (data.deliveryFee && data.deliveryFee > 0.009) {
    out.push(padLine('Entrega', `R$ ${data.deliveryFee.toFixed(2)}`, W))
  }
  if (data.discount && data.discount > 0.009) {
    out.push(padLine('Desconto', `-R$ ${data.discount.toFixed(2)}`, W))
  }
  out.push(SEP)
  out.push(padLine('TOTAL', `R$ ${data.total.toFixed(2)}`, W))
  out.push('')

  // Pagamento
  if (paymentLine && paymentLine !== 'Nao informado' && paymentLine !== 'Não informado') {
    for (const ln of wordWrapPlain(`Pagamento: ${paymentLine}`, W)) {
      out.push(sanitizeThermalText(ln))
    }
  }

  // Obs gerais do pedido
  if (data.notes?.trim()) {
    out.push('')
    out.push(SEP)
    out.push('OBSERVACOES')
    for (const ln of wordWrapPlain(data.notes.trim(), W)) out.push(ln)
    out.push(SEP)
  }

  // ── Rodapé ─────────────────────────────────────
  out.push('')
  out.push(HDR)
  out.push(centerText('Obrigado pela preferencia!', W))
  out.push(HDR)
  return out.join('\n')
}

function orderTypeKitchenLabel(type?: string | null): string | null {
  if (!type) return null
  const t = String(type).toUpperCase()
  if (t === 'DELIVERY') return 'DELIVERY'
  if (t === 'PICKUP') return 'RETIRADA'
  if (t === 'DINE_IN' || t === 'TABLE') return 'MESA / SALAO'
  return null
}

/** Cupom enxuto para impressora da cozinha (sem valores / pagamento). */
function buildKitchenReceiptBody(data: OrderPrintData, options?: ThermalPrintOptions): string {
  const W = resolveReceiptWidth(options)
  const SEP = '-'.repeat(W)
  const HDR = '='.repeat(W)
  const out: string[] = []

  out.push(centerText('** COZINHA **', W))
  out.push(HDR)
  out.push(`PEDIDO #${sanitizeThermalText(data.orderNumber)}`)
  out.push(`Data: ${formatDate(data.createdAt)}`)
  const typeLabel = orderTypeKitchenLabel(data.orderType)
  if (typeLabel) out.push(`Tipo: ${typeLabel}`)
  const kitchenScheduled = resolveScheduledDate(data.scheduledFor)
  if (kitchenScheduled) {
    out.push('** AGENDADO **')
    out.push(`Para: ${formatDate(kitchenScheduled)}`)
  }
  out.push(`Cliente: ${sanitizeThermalText(data.customerName)}`)
  if (data.customerPhone) out.push(`Tel: ${sanitizeThermalText(data.customerPhone)}`)
  if (data.customerAddress) {
    const addrLines = wordWrapPlain(data.customerAddress, W - 9)
    if (addrLines[0]) out.push(`Endereco: ${addrLines[0]}`)
    for (let i = 1; i < addrLines.length; i++) out.push(`          ${addrLines[i]}`)
  }

  out.push(SEP)
  out.push('')
  out.push(centerText('PRODUZIR', W))
  out.push(SEP)

  for (const item of data.items) {
    out.push('')
    const name = sanitizeThermalText(item.name).toUpperCase()
    const qtyPrefix = `${item.quantity}x `
    const nameLines = wordWrapPlain(name, W - qtyPrefix.length)
    if (nameLines.length) {
      out.push(qtyPrefix + nameLines[0])
      const contIndent = ' '.repeat(qtyPrefix.length)
      for (let i = 1; i < nameLines.length; i++) out.push(contIndent + nameLines[i])
    }
    for (const v of item.variants ?? []) {
      const label = v.value?.trim()
        ? `${sanitizeThermalText(v.name)}: ${sanitizeThermalText(v.value)}`
        : sanitizeThermalText(v.name)
      pushDetail(out, '   * ', label, undefined, W)
    }
    for (const ex of item.extras ?? []) {
      pushDetail(out, '   + ', sanitizeThermalText(ex.name), undefined, W)
    }
    if (item.notes?.trim()) {
      const obsLines = wordWrapPlain(item.notes.trim(), W - 9)
      if (obsLines[0]) out.push(`   OBS: ${obsLines[0]}`)
      for (let i = 1; i < obsLines.length; i++) out.push(`        ${obsLines[i]}`)
    }
    out.push(SEP)
  }

  if (data.notes?.trim()) {
    out.push('')
    out.push('OBS DO PEDIDO:')
    for (const ln of wordWrapPlain(data.notes.trim(), W)) out.push(ln)
    out.push(SEP)
  }

  out.push('')
  out.push(centerText('*** PREPARAR ***', W))
  return out.join('\n')
}

export function formatKitchenThermalPreview(data: OrderPrintData, options?: ThermalPrintOptions): string {
  return buildKitchenReceiptBody(data, options)
}

export function formatKitchenThermalPrint(data: OrderPrintData, options?: ThermalPrintOptions): string {
  return wrapEscPosPlainBody(buildKitchenReceiptBody(data, options), options)
}

/** Texto puro (sem HTML/ESC/POS) — RawBT e fallback legado. */
export function formatThermalPreview(data: OrderPrintData, options?: ThermalPrintOptions): string {
  return buildReceiptBody(data, options)
}

/** Linha deve sair em negrito na térmica (ESC/POS). */
function escPosLineIsEmphasized(line: string, width: number): boolean {
  const t = line.trim()
  if (!t) return false
  if (/^=+$/.test(t) || /^-+$/.test(t)) return true
  if (t === centerText('ITENS DO PEDIDO', width)) return true
  if (t === centerText('Obrigado pela preferencia!', width)) return true
  if (t === centerText('** COZINHA **', width)) return true
  if (t === centerText('PRODUZIR', width)) return true
  if (t === centerText('*** PREPARAR ***', width)) return true
  if (/^TOTAL\b/i.test(t) || t.startsWith('TOTAL')) return true
  if (/^PEDIDO #/i.test(t)) return true
  return false
}

function wrapEscPosPlainBody(plainBody: string, options?: ThermalPrintOptions): string {
  const width = resolveReceiptWidth(options)
  const chunks: string[] = [INIT, NORMAL_SIZE, FONT_A, BOLD_OFF, DOUBLE_STRIKE_OFF, '\n']
  for (const line of plainBody.split('\n')) {
    if (escPosLineIsEmphasized(line, width)) {
      chunks.push(BOLD_ON, line, '\n', BOLD_OFF)
    } else {
      chunks.push(line, '\n')
    }
  }
  chunks.push('\n', `${ESC}\x64\x05`, `${GS}\x56\x01`)
  return chunks.join('')
}

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Cupom HTML para impressão no navegador (nunca enviar à porta TCP 9100).
 */
export function formatReceiptBrowserHtml(data: OrderPrintData, options?: ThermalPrintOptions): string {
  const paperWidth: ThermalPaperWidth = options?.paperWidth === 80 ? 80 : 58
  const paymentLine = orderPaymentSummaryLine({
    paymentMethod: data.paymentMethod,
    paymentStatus: data.paymentStatus,
    cardCheckoutMode: data.cardCheckoutMode,
  })

  const typeLabel = (() => {
    const t = String(data.orderType ?? '').toUpperCase()
    if (t === 'DELIVERY') return 'DELIVERY'
    if (t === 'PICKUP') return 'RETIRADA'
    if (t === 'DINE_IN' || t === 'TABLE') return 'MESA / SALÃO'
    return null
  })()

  const htmlScheduled = resolveScheduledDate(data.scheduledFor)
  const scheduledHtml = htmlScheduled
    ? `<div class="rule thin"></div><div class="line strong">** AGENDADO **</div><div class="line">Data: ${formatDate(htmlScheduled)}</div>`
    : ''

  const itemsHtml = data.items.map((item) => {
    const lineTotal = item.price * item.quantity
    const variantsHtml = (item.variants ?? [])
      .map((v) => {
        const label = v.value?.trim()
          ? `${esc(v.name)}: ${esc(v.value)}`
          : esc(v.name)
        const priceStr = v.price && v.price > 0.009 ? ` +R$ ${v.price.toFixed(2)}` : ''
        return `<div class="sub">* ${label}${priceStr}</div>`
      })
      .join('')
    const extrasHtml = (item.extras ?? [])
      .map((ex) => {
        const priceStr = ex.price && ex.price > 0.009 ? ` +R$ ${ex.price.toFixed(2)}` : ''
        return `<div class="sub">+ ${esc(ex.name)}${priceStr}</div>`
      })
      .join('')
    const notesHtml = item.notes?.trim()
      ? `<div class="sub obs">Obs: ${esc(item.notes.trim())}</div>`
      : ''
    return `
      <div class="item-block">
        <div class="item-line"><span class="qty">${item.quantity}x</span> <span class="name">${esc(sanitizeThermalText(item.name))}</span></div>
        ${variantsHtml}${extrasHtml}${notesHtml}
        <div class="item-price">R$ ${lineTotal.toFixed(2)}</div>
      </div>
      <div class="rule"></div>`
  }).join('')

  const deliveryRow = data.deliveryFee && data.deliveryFee > 0.009
    ? `<div class="row"><span>Entrega</span><span>R$ ${data.deliveryFee.toFixed(2)}</span></div>`
    : ''
  const discountRow = data.discount && data.discount > 0.009
    ? `<div class="row"><span>Desconto</span><span>-R$ ${data.discount.toFixed(2)}</span></div>`
    : ''
  const paymentHtml = paymentLine && paymentLine !== 'Não informado'
    ? `<div class="line">Pagamento: ${esc(paymentLine)}</div>`
    : ''
  const notesHtml = data.notes?.trim()
    ? `<div class="rule"></div><div class="center strong">OBSERVACOES</div><div class="rule thin"></div><div class="line obs">${esc(data.notes.trim())}</div>`
    : ''

  const addressHtml = data.customerAddress
    ? `<div class="line">End: ${esc(data.customerAddress)}</div>`
    : ''

  const bodyHtml = `
  <style>
    .rule { border-top: 2px solid #000; margin: 5px 0; }
    .rule.thin { border-top-width: 1px; margin: 3px 0; }
    .center { text-align: center; }
    .strong { font-weight: 800; }
    .store { font-size: 1.08em; font-weight: 800; text-align: center; margin: 4px 0; word-break: break-word; }
    .line { margin: 2px 0; word-break: break-word; font-weight: 700; }
    .row { display: table; width: 100%; margin: 2px 0; font-weight: 700; }
    .row span:first-child { display: table-cell; }
    .row span:last-child { display: table-cell; text-align: right; white-space: nowrap; }
    .item-block { margin: 4px 0 2px; }
    .item-line { font-weight: 800; word-break: break-word; }
    .item-line .qty { white-space: nowrap; }
    .sub { padding-left: 12px; font-weight: 700; word-break: break-word; margin: 1px 0; }
    .sub.obs { font-style: italic; }
    .item-price { text-align: right; font-weight: 800; margin-top: 2px; }
    .total { font-size: 1.1em; font-weight: 800; }
  </style>
  <div class="rule"></div>
  <div class="store">${esc(sanitizeThermalText(data.tenantName || 'Loja').toUpperCase())}</div>
  <div class="rule"></div>
  <div class="line">Pedido: #${esc(data.orderNumber)}</div>
  <div class="line">Data: ${formatDate(data.createdAt)}</div>
  ${typeLabel ? `<div class="line">Tipo: ${esc(typeLabel)}</div>` : ''}
  ${scheduledHtml}
  <div class="rule thin"></div>
  <div class="line">Cliente: ${esc(data.customerName)}</div>
  ${data.customerPhone ? `<div class="line">Tel: ${esc(data.customerPhone)}</div>` : ''}
  ${addressHtml}
  <div class="rule thin"></div>
  <div class="center strong">ITENS DO PEDIDO</div>
  <div class="rule thin"></div>
  ${itemsHtml}
  <div class="row"><span>Subtotal</span><span>R$ ${data.subtotal.toFixed(2)}</span></div>
  ${deliveryRow}${discountRow}
  <div class="rule thin"></div>
  <div class="row total"><span>TOTAL</span><span>R$ ${data.total.toFixed(2)}</span></div>
  ${paymentHtml}
  ${notesHtml}
  <div class="rule"></div>
  <div class="center strong">Obrigado pela preferencia!</div>
  <div class="rule"></div>`

  return wrapThermalBrowserDocument({
    title: `Pedido #${data.orderNumber}`,
    paperWidth,
    bodyHtml,
  })
}

/** Ticket ESC/POS para impressora de rede (TCP 9100) — nunca HTML. */
export function formatThermalPrint(data: OrderPrintData, options?: ThermalPrintOptions): string {
  return wrapEscPosPlainBody(buildReceiptBody(data, options), options)
}

