import { paymentMethodLabel } from '@/lib/constants/payment-method'
import { receiptCharColumns, normalizeThermalPaperWidth, type ThermalPaperWidth } from '@/lib/print/paper-width'
import { computeBalanceDue, sumComandaPayments } from '@/lib/presencial/comanda-billing'
import { formatComandaDisplayRef } from '@/lib/presencial/comanda-display-number'
import { computeComandaTotals } from '@/lib/presencial/comanda-service-fee'
import type { GarcomPrintComanda, GarcomPrintItem } from '@/lib/presencial/print-comanda-window'
import { getComandaItemsForPrint } from '@/lib/presencial/print-comanda-window'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'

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

function wrapLine(text: string, cols: number, indent = ''): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let current = indent
  for (const word of words) {
    const next = current ? `${current} ${word}` : word
    if (next.length > cols) {
      if (current) lines.push(current)
      current = word.length > cols ? word.slice(0, cols) : indent + word
      if (word.length > cols) {
        let rest = word.slice(cols)
        while (rest.length > cols) {
          lines.push(indent + rest.slice(0, cols))
          rest = rest.slice(cols)
        }
        current = indent + rest
      }
    } else {
      current = next
    }
  }
  if (current) lines.push(current)
  return lines
}

function mesaName(comanda: GarcomPrintComanda): string {
  const name = String(comanda.mesa?.name ?? '').trim()
  return name || 'Balcão'
}

function formatContaItems(items: GarcomPrintItem[], cols: number): string[] {
  const lines: string[] = []
  for (const item of items) {
    const name = item.product?.name ?? 'Item'
    const qty = `${item.quantity}x ${name}`
    const price = formatCurrency(item.totalPrice)
    lines.push(...wrapLine(qty, cols - price.length - 1))
    lines.push(rowPair('', price, cols))
    if (item.notes?.trim()) {
      lines.push(...wrapLine(`  obs: ${item.notes.trim()}`, cols))
    }
  }
  return lines
}

function formatCozinhaItems(items: GarcomPrintItem[], cols: number): string[] {
  const lines: string[] = []
  for (const item of items) {
    const name = item.product?.name ?? 'Item'
    lines.push(`${item.quantity}x ${name}`)
    if (item.notes?.trim()) {
      lines.push(...wrapLine(`  ${item.notes.trim()}`, cols))
    }
  }
  return lines
}

export function formatComandaThermalText(
  comanda: GarcomPrintComanda,
  type: 'conta' | 'cozinha',
  paperWidthInput?: ThermalPaperWidth | number | null,
  opts?: { stationLabel?: string }
): string {
  const paperWidth = normalizeThermalPaperWidth(paperWidthInput)
  const cols = receiptCharColumns(paperWidth)
  const printable = getComandaItemsForPrint(comanda.items, type)
  const lines: string[] = []

  const title = type === 'conta' ? 'CONTA' : opts?.stationLabel?.toUpperCase() ?? 'COZINHA'
  lines.push(title)
  lines.push(divider(cols))

  const ref = formatComandaDisplayRef({
    displayNumber: comanda.displayNumber,
    mesa: comanda.mesa,
    label: comanda.label,
    fallbackId: comanda.id,
  })
  lines.push(ref)
  lines.push(`Mesa: ${mesaName(comanda)}`)

  if (type === 'conta') {
    if (comanda.guestCount && comanda.guestCount > 0) {
      lines.push(`${comanda.guestCount} pessoa(s)`)
    }
    if (comanda.createdAt) lines.push(`Aberta: ${formatDateTime(comanda.createdAt)}`)
    if (comanda.billRequestedAt) {
      lines.push(`Conta solicitada: ${formatDateTime(comanda.billRequestedAt)}`)
    }
  }

  lines.push(divider(cols))
  lines.push(type === 'conta' ? `Itens (${printable.length})` : `Rodada (${printable.length})`)
  lines.push(...(type === 'conta' ? formatContaItems(printable, cols) : formatCozinhaItems(printable, cols)))

  if (type === 'conta') {
    const totals = computeComandaTotals(comanda)
    const payments = comanda.payments ?? []
    const amountPaid = comanda.amountPaid ?? sumComandaPayments(payments)
    const balanceDue = comanda.balanceDue ?? computeBalanceDue(totals.total, amountPaid)

    lines.push(divider(cols))
    lines.push(rowPair('Subtotal', formatCurrency(comanda.subtotal), cols))
    if (comanda.discount > 0) {
      lines.push(rowPair('Desconto', `-${formatCurrency(comanda.discount)}`, cols))
    }
    if (totals.serviceFeeAmt > 0) {
      lines.push(rowPair('Taxa serviço', `+${formatCurrency(totals.serviceFeeAmt)}`, cols))
    }
    lines.push(rowPair('TOTAL', formatCurrency(totals.total), cols))

    if (payments.length > 0) {
      lines.push(divider(cols))
      lines.push('Pagamentos')
      payments.forEach((p, idx) => {
        lines.push(
          rowPair(
            `${idx + 1}. ${paymentMethodLabel(p.method)}`,
            formatCurrency(p.amount),
            cols
          )
        )
      })
      lines.push(rowPair('Pago', formatCurrency(amountPaid), cols))
    }

    if (amountPaid > 0.009) {
      lines.push(
        rowPair(
          balanceDue <= 0.01 ? 'Saldo' : 'A receber',
          balanceDue <= 0.01 ? 'QUITADO' : formatCurrency(balanceDue),
          cols
        )
      )
    } else {
      lines.push(rowPair('A receber', formatCurrency(totals.total), cols))
    }
  }

  lines.push(divider(cols))
  lines.push(
    type === 'conta'
      ? comanda.billRequestedAt
        ? 'Cliente solicitou fechamento.'
        : 'Conferir antes de receber.'
      : 'Enviar à produção.'
  )
  lines.push('')

  return lines.join('\n')
}
