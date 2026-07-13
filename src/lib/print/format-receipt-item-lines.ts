import {
  formatPizzaMultiFlavorParts,
  parsePizzaKitchenNote,
} from '@/lib/menu/pizza-multi-flavor'
import type { ReceiptPreferences } from '@/lib/print/receipt-preferences'
import type { OrderPrintData } from '@/lib/printers/thermal-printer'

type ReceiptItem = OrderPrintData['items'][number]

function resolveItemTitle(item: ReceiptItem, prefs: ReceiptPreferences): string {
  if (prefs.pizzaDisplayMode === 'fraction') {
    const parsed = parsePizzaKitchenNote(item.notes)
    if (parsed && parsed.flavorNames.length > 1) {
      const parts = formatPizzaMultiFlavorParts(parsed.slotCount, parsed.flavorNames)
      const size =
        parsed.sizeLabel && parsed.sizeLabel !== '—' && parsed.sizeLabel.trim()
          ? ` (${parsed.sizeLabel.trim()})`
          : ''
      return `${parsed.productLabel}${size} — ${parts}`
    }
  }
  return item.name
}

/** Linhas de um item para o cupom (sem preço final). */
export function formatReceiptItemBlock(
  item: ReceiptItem,
  prefs: ReceiptPreferences,
  width: number,
  wordWrap: (text: string, max: number) => string[],
  sanitize: (text: string) => string,
  pushDetail: (
    out: string[],
    prefix: string,
    text: string,
    price: number | undefined,
    w: number
  ) => void
): string[] {
  const out: string[] = []
  const modes = prefs.addonQuantityMode
  const qty = Math.max(1, item.quantity)
  const lineIterations = modes === 'separate_lines' ? qty : 1
  const qtyPrefixForLine = (lineIndex: number) =>
    modes === 'separate_lines' ? '1x ' : `${qty}x `

  for (let lineIdx = 0; lineIdx < lineIterations; lineIdx++) {
    const title = resolveItemTitle(item, prefs)
    const name = sanitize(title).toUpperCase()
    const prefix = qtyPrefixForLine(lineIdx)
    const nameLines = wordWrap(name, width - prefix.length)
    const contIndent = ' '.repeat(prefix.length)
    if (nameLines.length) {
      out.push(prefix + nameLines[0])
      for (let i = 1; i < nameLines.length; i++) out.push(contIndent + nameLines[i])
    }

    if (prefs.showCategory && item.categoryName?.trim()) {
      pushDetail(out, '   ', `[${sanitize(item.categoryName)}]`, undefined, width)
    }
    if (prefs.showDescription && item.description?.trim()) {
      for (const ln of wordWrap(sanitize(item.description), width - 6)) {
        out.push(`   > ${ln}`)
      }
    }

    for (const v of item.variants ?? []) {
      const label = v.value?.trim()
        ? `${sanitize(v.name)}: ${sanitize(v.value)}`
        : sanitize(v.name)
      const vp =
        modes === 'group_multiply' && v.price != null && v.price > 0
          ? v.price * qty
          : v.price
      pushDetail(out, '   * ', label, vp, width)
    }

    for (const ex of item.extras ?? []) {
      const ep =
        modes === 'group_multiply' && ex.price > 0 ? ex.price * qty : ex.price
      pushDetail(out, '   + ', sanitize(ex.name), ep, width)
    }

    if (item.notes?.trim() && prefs.pizzaDisplayMode !== 'fraction') {
      const obsLines = wordWrap(item.notes.trim(), width - 9)
      if (obsLines[0]) out.push(`   Obs: ${obsLines[0]}`)
      for (let i = 1; i < obsLines.length; i++) out.push(`        ${obsLines[i]}`)
    } else if (item.notes?.trim() && prefs.pizzaDisplayMode === 'fraction') {
      const parsed = parsePizzaKitchenNote(item.notes)
      if (!parsed) {
        const obsLines = wordWrap(item.notes.trim(), width - 9)
        if (obsLines[0]) out.push(`   Obs: ${obsLines[0]}`)
      }
    }

    if (lineIdx < lineIterations - 1) out.push('')
  }

  return out
}
