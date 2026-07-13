import {
  formatPizzaMultiProductName,
  parsePizzaKitchenNote,
} from '@/lib/menu/pizza-multi-flavor'

/** Primeira linha das observações — rótulo amigável para cliente/impressão/WhatsApp. */
export const ORDER_ITEM_DISPLAY_PREFIX = '__IDELIVERY_DISPLAY__='

export function embedOrderItemDisplayName(
  notes: string | null | undefined,
  displayName: string
): string {
  const label = `${ORDER_ITEM_DISPLAY_PREFIX}${displayName.trim()}`
  if (!notes?.trim()) return label
  return `${label}\n\n${notes.trim()}`
}

/** Remove a linha de rótulo amigável; mantém observações operacionais (ex.: pizza meio a meio). */
export function stripDisplayMarkerFromNotes(notes?: string | null): string | undefined {
  if (!notes?.trim()) return undefined
  const lines = notes.split('\n').filter((line) => !line.startsWith(ORDER_ITEM_DISPLAY_PREFIX))
  const trimmed = lines.join('\n').trim()
  return trimmed || undefined
}

/**
 * Nome legível do item (pizza meio a meio, etc.) para WhatsApp, cupom e painel.
 * Ordem: marcador nas notes → nota de cozinha 🔀 Pizza → nome do produto no catálogo.
 */
export function resolveOrderItemDisplayName(
  productName: string,
  notes?: string | null
): string {
  if (notes?.includes(ORDER_ITEM_DISPLAY_PREFIX)) {
    const line = notes.split('\n').find((l) => l.startsWith(ORDER_ITEM_DISPLAY_PREFIX))
    if (line) {
      const parsed = line.slice(ORDER_ITEM_DISPLAY_PREFIX.length).trim()
      if (parsed) return parsed
    }
  }

  const fromKitchen = parsePizzaKitchenNote(notes)
  if (fromKitchen) {
    return formatPizzaMultiProductName(
      fromKitchen.slotCount,
      fromKitchen.sizeLabel,
      fromKitchen.flavorNames,
      fromKitchen.productLabel
    )
  }

  return productName?.trim() || 'Item'
}
