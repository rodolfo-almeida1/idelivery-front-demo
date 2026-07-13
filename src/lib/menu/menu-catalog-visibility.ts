/** Onde o produto aparece nos cardápios (delivery público vs salão/QR/PDV). */
export type MenuCatalogVisibility = 'BOTH' | 'DELIVERY' | 'SALAO'

export const MENU_CATALOG_VISIBILITY_OPTIONS: {
  value: MenuCatalogVisibility
  label: string
  description: string
}[] = [
  {
    value: 'BOTH',
    label: 'Delivery e salão',
    description: 'Cardápio público, QR na mesa, PDV e app garçom.',
  },
  {
    value: 'DELIVERY',
    label: 'Só delivery / retirada',
    description: 'Não aparece no salão (mesas, QR, comanda).',
  },
  {
    value: 'SALAO',
    label: 'Só salão',
    description: 'Não aparece no cardápio online de delivery.',
  },
]

export function normalizeMenuCatalogVisibility(
  raw: string | null | undefined
): MenuCatalogVisibility {
  if (raw === 'DELIVERY' || raw === 'SALAO') return raw
  return 'BOTH'
}

export function productVisibleOnDeliveryMenu(menuVisibility: string | null | undefined): boolean {
  const v = normalizeMenuCatalogVisibility(menuVisibility)
  return v === 'BOTH' || v === 'DELIVERY'
}

export function productVisibleOnSalaoMenu(menuVisibility: string | null | undefined): boolean {
  const v = normalizeMenuCatalogVisibility(menuVisibility)
  return v === 'BOTH' || v === 'SALAO'
}

/** Filtro Prisma para produtos no cardápio delivery/retirada. */
export const PRISMA_PRODUCT_MENU_DELIVERY = {
  menuVisibility: { in: ['BOTH', 'DELIVERY'] },
}

/** Filtro Prisma para produtos no salão (QR, PDV, garçom). */
export const PRISMA_PRODUCT_MENU_SALAO = {
  menuVisibility: { in: ['BOTH', 'SALAO'] },
}
