import type { DayClosingPayload } from '@/lib/reports/day-closing-types'
import {
  normalizeThermalPaperWidth,
  receiptCharColumns,
  type ThermalPaperWidth,
} from '@/lib/print/paper-width'
import { wrapThermalBrowserDocument } from '@/lib/print/thermal-browser-document'
import { formatCurrency } from '@/lib/utils/format'

function escHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function money(n: number): string {
  return formatCurrency(n)
}

function divider(cols: number): string {
  return '─'.repeat(cols)
}

function rowPair(left: string, right: string, cols: number): string {
  const l = left.trim()
  const r = right.trim()
  const gap = cols - l.length - r.length
  if (gap >= 1) return `${l}${' '.repeat(gap)}${r}`
  return `${l} ${r}`
}

function wrapText(text: string, cols: number, indent = ''): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let current = indent
  for (const word of words) {
    const next = current ? `${current} ${word}` : word
    if (next.length > cols) {
      if (current) lines.push(current)
      if (word.length > cols) {
        let rest = word
        while (rest.length > cols) {
          lines.push(indent + rest.slice(0, cols))
          rest = rest.slice(cols)
        }
        current = indent + rest
      } else {
        current = indent + word
      }
    } else {
      current = next
    }
  }
  if (current) lines.push(current)
  return lines
}

function comandaPaymentTotals(payload: DayClosingPayload): Record<string, number> {
  const totals: Record<string, number> = {}
  for (const c of payload.comandas) {
    const key = c.paymentMethod || 'NONE'
    totals[key] = (totals[key] ?? 0) + c.total
  }
  return totals
}

function bucketWithComandas(
  orderRows: DayClosingPayload['summary']['byPaymentMethod'],
  comandaTotals: Record<string, number>,
  keys: string[]
): number {
  const set = new Set(keys)
  const fromOrders = orderRows.filter((r) => set.has(r.key)).reduce((sum, r) => sum + r.total, 0)
  const fromComandas = keys.reduce((sum, key) => sum + (comandaTotals[key] ?? 0), 0)
  return fromOrders + fromComandas
}

function cancelledOrdersTotal(payload: DayClosingPayload): number {
  return payload.cancelledOrders.reduce((sum, o) => sum + o.total, 0)
}

/** Texto monoespaçado do fechamento — só resumo principal (1 bobina). */
export function dayClosingToThermalText(
  payload: DayClosingPayload,
  paperWidthInput?: ThermalPaperWidth | number | null
): string {
  const paperWidth = normalizeThermalPaperWidth(paperWidthInput)
  const cols = receiptCharColumns(paperWidth)
  const lines: string[] = []
  const payRows = payload.summary.byPaymentMethod
  const comandaPay = comandaPaymentTotals(payload)

  const salaoTotal = payload.comandasSummary?.total ?? 0
  const faturamentoTotal = payload.summary.totalSum + salaoTotal
  const pixTotal = bucketWithComandas(payRows, comandaPay, ['PIX'])
  const dinheiroTotal = bucketWithComandas(payRows, comandaPay, ['CASH'])
  const cartaoTotal = bucketWithComandas(payRows, comandaPay, ['CREDIT_CARD', 'DEBIT_CARD'])
  const canceladosTotal = cancelledOrdersTotal(payload)

  lines.push('FECHAMENTO DO DIA')
  lines.push(divider(cols))
  lines.push(...wrapText(payload.tenantName, cols))
  lines.push(`Data: ${payload.dateLabel}`)
  lines.push(`Gerado: ${payload.generatedAtLabel}`)
  lines.push('')
  lines.push('RESUMO')
  lines.push(divider(cols))
  lines.push(rowPair('Pedidos', `${payload.summary.ordersCount} pedidos`, cols))
  lines.push(rowPair('Faturamento total', money(faturamentoTotal), cols))
  lines.push(rowPair('Subtotal', money(payload.summary.subtotalSum), cols))
  lines.push(rowPair('Entregas', money(payload.summary.deliveryFeeSum), cols))
  if (pixTotal > 0) lines.push(rowPair('PIX', money(pixTotal), cols))
  if (dinheiroTotal > 0) lines.push(rowPair('Dinheiro', money(dinheiroTotal), cols))
  if (cartaoTotal > 0) lines.push(rowPair('Cartão', money(cartaoTotal), cols))
  if (payload.summary.ordersCancelledCount > 0) {
    lines.push(
      rowPair(
        `Cancelados (${payload.summary.ordersCancelledCount})`,
        money(canceladosTotal),
        cols
      )
    )
  }

  lines.push('')
  lines.push(divider(cols))
  lines.push('Detalhes no painel iDelivery')
  lines.push(divider(cols))

  return lines.join('\n')
}

/** HTML completo para impressão térmica no navegador (58/80 mm). */
export function dayClosingToThermalPrintHtml(
  payload: DayClosingPayload,
  paperWidthInput?: ThermalPaperWidth | number | null
): string {
  const paperWidth = normalizeThermalPaperWidth(paperWidthInput)
  const text = dayClosingToThermalText(payload, paperWidth)
  const bodyHtml = `<pre style="margin:0;white-space:pre-wrap;word-break:break-word;">${escHtml(text)}</pre>`
  return wrapThermalBrowserDocument({
    title: `Fechamento ${payload.dateLabel}`,
    paperWidth,
    bodyHtml,
  })
}

/** @deprecated Use dayClosingToThermalPrintHtml — mantido para compatibilidade. */
export function dayClosingToPrintHtml(payload: DayClosingPayload): string {
  return dayClosingToThermalPrintHtml(payload, 80)
}

/** Abre janela de impressão térmica com o resumo do dia. */
export function openDayClosingPrintWindow(
  payload: DayClosingPayload,
  paperWidthInput?: ThermalPaperWidth | number | null
): boolean {
  if (typeof window === 'undefined') return false

  const html = dayClosingToThermalPrintHtml(payload, paperWidthInput)
  const w = window.open('', '_blank')
  if (!w) return false

  try {
    w.document.open()
    w.document.write(html)
    w.document.close()
  } catch {
    try {
      w.close()
    } catch {
      /* ignore */
    }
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
  }

  const isWindows = /Windows/i.test(navigator.userAgent)
  const delay = isWindows ? 650 : 300

  if (w.document.readyState === 'complete') {
    window.setTimeout(runPrint, delay)
  } else {
    w.addEventListener('load', () => window.setTimeout(runPrint, delay), { once: true })
    window.setTimeout(runPrint, isWindows ? 1200 : 500)
  }

  return true
}
