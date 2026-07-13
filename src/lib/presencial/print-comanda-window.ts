import {
  browserPrintFontSizePx,
  browserPrintPageWidthMm,
  normalizeThermalPaperWidth,
  type ThermalPaperWidth,
} from '@/lib/print/paper-width'
import { paymentMethodLabel } from '@/lib/constants/payment-method'
import { computeBalanceDue, sumComandaPayments } from '@/lib/presencial/comanda-billing'
import { formatComandaDisplayRef } from '@/lib/presencial/comanda-display-number'
import { computeComandaTotals } from '@/lib/presencial/comanda-service-fee'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'

export type GarcomPrintItem = {
  id?: string
  quantity: number
  unitPrice?: number
  totalPrice: number
  notes?: string | null
  product?: { name?: string | null } | null
  kitchenStatus?: string
  kitchenPrintedAt?: string | null
  createdAt?: string | null
  sentToKitchenAt?: string | null
}

export type GarcomPrintPayment = {
  amount: number
  method: string
  createdAt?: string
  receivedByName?: string | null
  notes?: string | null
}

/** Itens elegíveis para impressão de cozinha (rodada ainda não impressa). */
export function getComandaItemsForPrint(
  items: GarcomPrintItem[],
  type: 'conta' | 'cozinha'
): GarcomPrintItem[] {
  if (type === 'conta') {
    return items.filter((i) => i.kitchenStatus !== 'CANCELLED')
  }
  return items.filter(
    (i) =>
      (i.kitchenStatus === 'SENT' ||
        i.kitchenStatus === 'PREPARING' ||
        i.kitchenStatus === 'READY') &&
      !i.kitchenPrintedAt
  )
}

export type GarcomPrintComanda = {
  id?: string
  items: GarcomPrintItem[]
  subtotal: number
  discount: number
  total: number
  mesa?: { name?: string | null } | null
  displayNumber?: number | null
  label?: string | null
  guestCount?: number | null
  serviceFeePct?: number | null
  serviceFeeAmt?: number
  payments?: GarcomPrintPayment[]
  amountPaid?: number
  balanceDue?: number
  createdAt?: string
  billRequestedAt?: string | null
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function mesaDisplayName(mesa: { name?: string | null } | null | undefined): string {
  const name = String(mesa?.name ?? '').trim()
  if (!name) return 'Balcão'
  return escapeHtml(name)
}

function formatTimeShort(iso: string | null | undefined): string {
  if (!iso) return ''
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return ''
  }
}

function roundKeyForItem(item: GarcomPrintItem): string {
  const raw = item.sentToKitchenAt || item.createdAt
  if (!raw) return 'outros'
  try {
    const d = new Date(raw)
    return `${d.toISOString().slice(0, 16)}`
  } catch {
    return 'outros'
  }
}

function groupItemsForContaPrint(items: GarcomPrintItem[]): Array<{
  label: string
  items: GarcomPrintItem[]
}> {
  const map = new Map<string, GarcomPrintItem[]>()
  const order: string[] = []
  for (const item of items) {
    const key = roundKeyForItem(item)
    if (!map.has(key)) {
      map.set(key, [])
      order.push(key)
    }
    map.get(key)!.push(item)
  }
  let round = 0
  return order.map((key) => {
    round += 1
    const list = map.get(key) ?? []
    const first = list[0]
    const time = formatTimeShort(first?.sentToKitchenAt || first?.createdAt)
    const label = key === 'outros' ? 'Itens' : time ? `Rodada ${round} · ${time}` : `Rodada ${round}`
    return { label, items: list }
  })
}

function normalizeContaBilling(comanda: GarcomPrintComanda) {
  const subtotal =
    comanda.subtotal ??
    comanda.items.reduce((s, i) => s + i.totalPrice, 0)
  const totals = computeComandaTotals({
    subtotal,
    discount: comanda.discount ?? 0,
    serviceFeePct: comanda.serviceFeePct,
  })
  const payments = comanda.payments ?? []
  const amountPaid =
    comanda.amountPaid ?? sumComandaPayments(payments)
  const balanceDue =
    comanda.balanceDue ?? computeBalanceDue(totals.total, amountPaid)
  return {
    subtotal,
    discount: comanda.discount ?? 0,
    serviceFeePct: comanda.serviceFeePct,
    serviceFeeAmt: comanda.serviceFeeAmt ?? totals.serviceFeeAmt,
    total: comanda.total ?? totals.total,
    amountPaid,
    balanceDue,
    payments,
  }
}

function buildContaItemRows(items: GarcomPrintItem[]): string {
  const groups = groupItemsForContaPrint(items)
  return groups
    .map((group) => {
      const header =
        groups.length > 1
          ? `<tr><td colspan="2" class="round-head">${escapeHtml(group.label)}</td></tr>`
          : ''
      const rows = group.items
        .map((i) => {
          const name = escapeHtml(i.product?.name ?? 'Item')
          const notes = i.notes?.trim()
            ? `<div class="item-notes">${escapeHtml(i.notes)}</div>`
            : ''
          const qtyLine = `${i.quantity}x ${name}`
          const unitHint =
            i.quantity > 1 && i.unitPrice != null && i.unitPrice > 0
              ? `<div class="item-unit">@ ${formatCurrency(i.unitPrice)} cada</div>`
              : ''
          return `<tr>
            <td class="item-name">${qtyLine}${unitHint}${notes}</td>
            <td class="item-price">${formatCurrency(i.totalPrice)}</td>
          </tr>`
        })
        .join('')
      return header + rows
    })
    .join('')
}

function buildContaTotalsHtml(comanda: GarcomPrintComanda): string {
  const bill = normalizeContaBilling(comanda)
  const pctLabel =
    bill.serviceFeePct != null && bill.serviceFeePct > 0
      ? ` (${bill.serviceFeePct}%)`
      : ''

  let lines = `
    <div class="totals">
      <div class="section-title">Resumo financeiro</div>
      <div class="row"><span>Subtotal dos itens</span><span>${formatCurrency(bill.subtotal)}</span></div>
  `

  if (bill.discount > 0) {
    lines += `<div class="row discount"><span>Desconto</span><span>-${formatCurrency(bill.discount)}</span></div>`
  }

  if (bill.serviceFeeAmt > 0) {
    lines += `<div class="row"><span>Taxa de serviço${escapeHtml(pctLabel)}</span><span>+${formatCurrency(bill.serviceFeeAmt)}</span></div>`
  } else {
    lines += `<div class="row muted"><span>Taxa de serviço</span><span>não aplicada</span></div>`
  }

  lines += `<div class="row total-account"><span>Total da conta</span><span>${formatCurrency(bill.total)}</span></div>`

  if (bill.payments.length > 0) {
    lines += `<div class="payments-block">
      <div class="section-title">Pagamentos recebidos (${bill.payments.length})</div>`
    bill.payments.forEach((p, idx) => {
      const when = p.createdAt ? formatDateTime(p.createdAt) : ''
      const who = p.receivedByName?.trim()
        ? ` · ${escapeHtml(p.receivedByName)}`
        : ''
      const note = p.notes?.trim() ? ` — ${escapeHtml(p.notes)}` : ''
      lines += `<div class="row payment-row">
        <span class="payment-desc">${idx + 1}/${bill.payments.length} ${escapeHtml(paymentMethodLabel(p.method))}${who}${when ? `<br /><span class="payment-when">${escapeHtml(when)}</span>` : ''}${note}</span>
        <span class="payment-amt">${formatCurrency(p.amount)}</span>
      </div>`
    })
    lines += `<div class="row paid-total"><span>Total já pago</span><span>-${formatCurrency(bill.amountPaid)}</span></div>`
    lines += `</div>`
  }

  if (bill.amountPaid > 0.009) {
    if (bill.balanceDue <= 0.01) {
      lines += `<div class="row balance-ok"><span>Saldo em aberto</span><span>QUITADO</span></div>`
    } else {
      lines += `<div class="row balance-due"><span>Saldo a pagar</span><span>${formatCurrency(bill.balanceDue)}</span></div>`
    }
  } else {
    lines += `<div class="row balance-due"><span>A receber</span><span>${formatCurrency(bill.total)}</span></div>`
  }

  lines += `</div>`
  return lines
}

function buildComandaPrintHtml(
  comanda: GarcomPrintComanda,
  type: 'conta' | 'cozinha',
  paperWidth: ThermalPaperWidth
): string {
  const pageWidth = browserPrintPageWidthMm(paperWidth)
  const fontSize = browserPrintFontSizePx(paperWidth)
  const mesaLabel = mesaDisplayName(comanda.mesa)
  const isConta = type === 'conta'
  const title = isConta ? 'CONTA' : 'COZINHA'

  const comandaRef = escapeHtml(
    formatComandaDisplayRef({
      displayNumber: comanda.displayNumber,
      mesa: comanda.mesa,
      label: comanda.label,
      fallbackId: comanda.id,
    })
  )

  const guestLine =
    isConta && comanda.guestCount && comanda.guestCount > 0
      ? `${comanda.guestCount} pessoa(s)<br />`
      : ''

  const openedLine =
    isConta && comanda.createdAt
      ? `Aberta: ${escapeHtml(formatDateTime(comanda.createdAt))}<br />`
      : ''

  const billReqLine =
    isConta && comanda.billRequestedAt
      ? `Conta solicitada: ${escapeHtml(formatDateTime(comanda.billRequestedAt))}<br />`
      : ''

  const rows = isConta
    ? buildContaItemRows(comanda.items)
    : comanda.items
        .map((i) => {
          const name = escapeHtml(i.product?.name ?? 'Item')
          const notes = i.notes ? `<div class="item-notes">${escapeHtml(i.notes)}</div>` : ''
          const qty = `${i.quantity}x ${name}${notes}`
          return `<tr><td class="item-name">${qty}</td></tr>`
        })
        .join('')

  const itemsSectionTitle = isConta
    ? `<div class="section-title items-head">Itens consumidos (${comanda.items.length})</div>`
    : ''

  const totals = isConta ? buildContaTotalsHtml(comanda) : ''

  const footerNote = isConta
    ? billReqLine
      ? 'Cliente solicitou fechamento da conta.'
      : 'Conferir itens e valores antes de receber.'
    : 'Enviar à cozinha / expedição.'

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title} - ${mesaLabel}</title>
  <style>
    :root {
      --paper-width: ${pageWidth}mm;
      --font-size: ${fontSize}px;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    @media print {
      @page { size: ${pageWidth}mm auto; margin: 0; }
      html, body {
        width: var(--paper-width);
        margin: 0;
        padding: 0;
        background: #fff !important;
      }
      .ticket {
        width: var(--paper-width);
        margin: 0;
        border: none;
        box-shadow: none;
      }
    }
    body {
      margin: 0;
      padding: 6px;
      background: #fff;
      color: #000;
      font-family: 'Courier New', Courier, monospace;
      font-size: var(--font-size);
      line-height: 1.4;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .ticket {
      width: var(--paper-width);
      max-width: 100%;
      margin: 0 auto;
      padding: 4px 2px;
    }
    h1 {
      font-size: calc(var(--font-size) + 3px);
      font-weight: 900;
      text-align: center;
      letter-spacing: 0.12em;
      margin-bottom: 2px;
    }
    .comanda-ref {
      text-align: center;
      font-weight: 700;
      font-size: calc(var(--font-size) - 1px);
      margin-bottom: 4px;
    }
    .meta {
      text-align: center;
      font-size: calc(var(--font-size) - 2px);
      margin-bottom: 8px;
      padding-bottom: 6px;
      border-bottom: 1px dashed #000;
      line-height: 1.5;
    }
    .section-title {
      font-weight: 800;
      font-size: calc(var(--font-size) - 1px);
      text-transform: uppercase;
      letter-spacing: 0.04em;
      margin: 8px 0 4px;
      padding-top: 4px;
      border-top: 1px dashed #000;
    }
    .section-title.items-head { border-top: none; margin-top: 4px; padding-top: 0; }
    table { width: 100%; border-collapse: collapse; }
    td { padding: 3px 0; vertical-align: top; }
    .round-head {
      font-weight: 800;
      font-size: calc(var(--font-size) - 2px);
      padding-top: 6px !important;
      color: #111;
    }
    .item-name { word-break: break-word; padding-right: 4px; max-width: 72%; }
    .item-price { text-align: right; white-space: nowrap; font-weight: 700; width: 28%; }
    .item-notes, .item-unit {
      font-size: calc(var(--font-size) - 2px);
      margin-top: 1px;
      color: #333;
    }
    .totals { margin-top: 4px; }
    .row {
      display: flex;
      justify-content: space-between;
      gap: 6px;
      padding: 2px 0;
      align-items: flex-start;
    }
    .row.muted { color: #444; font-size: calc(var(--font-size) - 2px); }
    .row.discount span:last-child { font-weight: 700; }
    .row.total-account {
      font-weight: 900;
      font-size: calc(var(--font-size) + 1px);
      margin-top: 4px;
      padding-top: 4px;
      border-top: 1px solid #000;
    }
    .payments-block { margin-top: 4px; }
    .payment-row { font-size: calc(var(--font-size) - 1px); }
    .payment-desc { flex: 1; min-width: 0; }
    .payment-when { font-size: calc(var(--font-size) - 2px); color: #333; }
    .payment-amt { font-weight: 800; white-space: nowrap; }
    .row.paid-total { font-weight: 700; margin-top: 2px; }
    .row.balance-due {
      font-weight: 900;
      font-size: calc(var(--font-size) + 2px);
      margin-top: 6px;
      padding: 4px 0;
      border-top: 2px solid #000;
      border-bottom: 2px solid #000;
    }
    .row.balance-ok {
      font-weight: 900;
      font-size: calc(var(--font-size) + 1px);
      margin-top: 6px;
      text-align: center;
      justify-content: center;
      letter-spacing: 0.08em;
    }
    .thanks {
      margin-top: 10px;
      padding-top: 6px;
      border-top: 1px dashed #000;
      text-align: center;
      font-size: calc(var(--font-size) - 2px);
      line-height: 1.45;
    }
    .brand { font-weight: 700; margin-top: 4px; }
  </style>
</head>
<body>
  <main class="ticket">
    <h1>${title}</h1>
    <div class="comanda-ref">${comandaRef}</div>
    <div class="meta">
      ${mesaLabel}<br />
      ${guestLine}
      ${openedLine}
      ${billReqLine}
      Impresso: ${formatDateTime(new Date())}
    </div>
    ${itemsSectionTitle}
    <table><tbody>${rows}</tbody></table>
    ${totals}
    <div class="thanks">
      ${escapeHtml(footerNote)}<br />
      <span class="brand">iDelivery</span>
    </div>
  </main>
</body>
</html>`
}

function printHtmlDocument(html: string): boolean {
  const iframe = document.createElement('iframe')
  iframe.setAttribute(
    'style',
    'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden'
  )
  iframe.setAttribute('title', 'impressao-comanda')
  document.body.appendChild(iframe)

  const win = iframe.contentWindow
  const doc = win?.document
  if (!win || !doc) {
    iframe.remove()
    return false
  }

  try {
    doc.open()
    doc.write(html)
    doc.close()
  } catch {
    iframe.remove()
    return false
  }

  let scheduled = false
  const runPrint = () => {
    if (scheduled) return
    scheduled = true
    try {
      win.focus()
      win.print()
    } catch {
      /* ignore */
    }
    window.setTimeout(() => {
      try {
        iframe.remove()
      } catch {
        /* ignore */
      }
    }, 800)
  }

  if (doc.readyState === 'complete') {
    window.setTimeout(runPrint, 100)
  } else {
    iframe.addEventListener('load', runPrint, { once: true })
    window.setTimeout(runPrint, 500)
  }

  return true
}

/** Impressão em iframe oculto — funciona no WebView Capacitor (sem pop-up). */
export function printComandaInHiddenFrame(
  comanda: GarcomPrintComanda,
  type: 'conta' | 'cozinha',
  paperWidthInput?: ThermalPaperWidth | number | null
): boolean {
  const items = getComandaItemsForPrint(comanda.items, type)
  if (items.length === 0) return false

  const roundSubtotal = items.reduce((s, i) => s + i.totalPrice, 0)
  const printPayload: GarcomPrintComanda =
    type === 'cozinha'
      ? {
          ...comanda,
          items,
          subtotal: roundSubtotal,
          discount: 0,
          total: roundSubtotal,
        }
      : { ...comanda, items }

  const paperWidth = normalizeThermalPaperWidth(paperWidthInput ?? 80)
  const html = buildComandaPrintHtml(printPayload, type, paperWidth)
  if (typeof document === 'undefined') return false
  return printHtmlDocument(html)
}

export function printComandaInNewWindow(
  comanda: GarcomPrintComanda,
  type: 'conta' | 'cozinha',
  paperWidthInput?: ThermalPaperWidth | number | null
): boolean {
  const items = getComandaItemsForPrint(comanda.items, type)
  if (items.length === 0) return false

  const roundSubtotal = items.reduce((s, i) => s + i.totalPrice, 0)
  const printPayload: GarcomPrintComanda =
    type === 'cozinha'
      ? {
          ...comanda,
          items,
          subtotal: roundSubtotal,
          discount: 0,
          total: roundSubtotal,
        }
      : { ...comanda, items }

  const paperWidth = normalizeThermalPaperWidth(paperWidthInput ?? 80)
  const html = buildComandaPrintHtml(printPayload, type, paperWidth)
  const w = window.open('', '_blank')
  if (!w) return false

  try {
    w.document.open()
    w.document.write(html)
    w.document.close()
  } catch {
    w.close()
    return false
  }

  let scheduled = false
  const runPrint = () => {
    if (scheduled) return
    scheduled = true
    try {
      w.focus()
      w.print()
    } catch {
      /* ignore */
    }
    window.setTimeout(() => {
      try {
        w.close()
      } catch {
        /* ignore */
      }
    }, 400)
  }

  if (w.document.readyState === 'complete') {
    window.setTimeout(runPrint, 100)
  } else {
    w.addEventListener('load', runPrint, { once: true })
    window.setTimeout(runPrint, 500)
  }

  return true
}

/** Escolhe iframe no app nativo; pop-up no navegador desktop. */
export async function printComanda(
  comanda: GarcomPrintComanda,
  type: 'conta' | 'cozinha',
  paperWidthInput?: ThermalPaperWidth | number | null,
  opts?: { printAssistantEnabled?: boolean | null }
): Promise<boolean> {
  const { isPrintAssistantHandlingJobs, enqueuePrintAssistantJob } = await import(
    '@/lib/print/print-assistant-client'
  )
  if (await isPrintAssistantHandlingJobs(opts?.printAssistantEnabled)) {
    const printable = getComandaItemsForPrint(comanda.items, type)
    const itemIds = printable.map((i) => i.id).filter((id): id is string => Boolean(id))
    const { ok } = await enqueuePrintAssistantJob({
      jobType: 'comanda',
      comandaId: comanda.id ?? '',
      comandaType: type,
      itemIds: itemIds.length ? itemIds : undefined,
    })
    return ok && Boolean(comanda.id)
  }

  const { isNativeMobileApp } = await import('@/lib/mobile/capacitor-runtime')
  if (await isNativeMobileApp()) {
    return printComandaInHiddenFrame(comanda, type, paperWidthInput)
  }
  return printComandaInNewWindow(comanda, type, paperWidthInput)
}
