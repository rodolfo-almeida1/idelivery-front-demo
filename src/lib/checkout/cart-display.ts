import type { CartItem } from '@/hooks/useCart'
import { formatStoredModifierLine } from '@/lib/orders/variant-display'
import { resolveCartLinesWithBulkPricing } from '@/lib/menu/bulk-quantity-pricing'

export function calcCartItemTotal(
  item: CartItem,
  context?: { items: CartItem[]; index?: number }
): number {
  if (context?.items?.length) {
    const idx =
      context.index ??
      context.items.findIndex(
        (row) =>
          row === item ||
          (row.productId === item.productId &&
            row.quantity === item.quantity &&
            row.bulkPricingMeta?.groupId === item.bulkPricingMeta?.groupId)
      )
    if (idx >= 0) {
      return resolveCartLinesWithBulkPricing(context.items)[idx]?.lineTotal ?? 0
    }
  }
  return resolveCartLinesWithBulkPricing([item])[0]?.lineTotal ?? 0
}

export type ModifierGroup = { label: string; lines: string[] }

/** Agrupa variantes/extras por rótulo (Sabores, Massas, Bordas…) para exibição estilo Brendi. */
export function groupCartItemModifiers(item: CartItem): ModifierGroup[] {
  const map = new Map<string, string[]>()

  const push = (label: string, line: string) => {
    const key = label.trim() || 'Opções'
    const arr = map.get(key) ?? []
    arr.push(line)
    map.set(key, arr)
  }

  for (const v of item.variants || []) {
    objectGroupPush(v.variantGroup, v.name, v.price, push)
  }
  for (const e of item.extras || []) {
    const label = e.extraGroupLabel?.trim() || 'Adicionais'
    const choice = (e.name || '').trim()
    if (!choice) continue
    push(label, formatStoredModifierLine(choice, e.price))
  }

  return Array.from(map.entries()).map(([label, lines]) => ({ label, lines }))
}

function objectGroupPush(
  group: string | null | undefined,
  name: string,
  price: number | undefined,
  push: (label: string, line: string) => void
) {
  const label = (group || 'Opções').trim()
  const choice = (name || '').trim()
  if (!choice) return
  push(label, formatStoredModifierLine(choice, price))
}

export const CART_KEY_PREFIX = 'idelivery-cart-'

export function saveCheckoutCart(
  tenantId: string,
  items: CartItem[],
  extra?: { discount?: number; couponCode?: string | null }
) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(
      CART_KEY_PREFIX + tenantId,
      JSON.stringify({
        items,
        deliveryFee: 0,
        discount: extra?.discount ?? 0,
        couponCode: extra?.couponCode ?? null,
      })
    )
  } catch {
    /* ignore */
  }
}
