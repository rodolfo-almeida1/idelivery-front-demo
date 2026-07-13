export type ReceiptPizzaDisplayMode = 'full_name' | 'fraction'
export type ReceiptAddonQuantityMode = 'group_keep' | 'group_multiply' | 'separate_lines'

export type ReceiptPreferences = {
  showCnpj: boolean
  showCategory: boolean
  showDescription: boolean
  pizzaDisplayMode: ReceiptPizzaDisplayMode
  addonQuantityMode: ReceiptAddonQuantityMode
  tenantDocument?: string | null
}

export function receiptPreferencesFromTenant(tenant: {
  receiptShowCnpj?: boolean
  receiptShowCategory?: boolean
  receiptShowDescription?: boolean
  receiptPizzaDisplayMode?: string | null
  receiptAddonQuantityMode?: string | null
  document?: string | null
}): ReceiptPreferences {
  const pizza =
    tenant.receiptPizzaDisplayMode === 'fraction' ? 'fraction' : 'full_name'
  const addonRaw = tenant.receiptAddonQuantityMode
  const addon: ReceiptAddonQuantityMode =
    addonRaw === 'group_multiply' || addonRaw === 'separate_lines'
      ? addonRaw
      : 'group_keep'

  return {
    showCnpj: tenant.receiptShowCnpj === true,
    showCategory: tenant.receiptShowCategory === true,
    showDescription: tenant.receiptShowDescription === true,
    pizzaDisplayMode: pizza,
    addonQuantityMode: addon,
    tenantDocument: tenant.document ?? null,
  }
}

export function formatCnpjForReceipt(document: string | null | undefined): string | null {
  const digits = String(document || '').replace(/\D/g, '')
  if (digits.length !== 14) return null
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`
}
