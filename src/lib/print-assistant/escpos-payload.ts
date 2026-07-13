import { mapOrderToPrintData } from '@/lib/print/map-order-to-print-data'
import {
  formatKitchenThermalPrint,
  formatThermalPrint,
  stringToThermalWire,
} from '@/lib/printers/thermal-printer'
import { normalizeThermalPaperWidth } from '@/lib/print/paper-width'
import { receiptPreferencesFromTenant } from '@/lib/print/receipt-preferences'
import type { PrintTarget } from '@/lib/print/dispatch-thermal-print'

type OrderRow = Parameters<typeof mapOrderToPrintData>[0]

type TenantReceiptRow = {
  document?: string | null
  receiptShowCnpj?: boolean
  receiptShowCategory?: boolean
  receiptShowDescription?: boolean
  receiptPizzaDisplayMode?: string | null
  receiptAddonQuantityMode?: string | null
}

export function buildEscposBase64(
  order: OrderRow,
  target: Exclude<PrintTarget, 'both'>,
  paperWidth: 58 | 80,
  tenantReceipt?: TenantReceiptRow | null
): string {
  const printData = mapOrderToPrintData(order)
  const receipt = tenantReceipt ? receiptPreferencesFromTenant(tenantReceipt) : {}
  const opts = {
    paperWidth,
    printerIP: '127.0.0.1',
    printerPort: 9100,
    ...receipt,
  }
  const raw =
    target === 'kitchen'
      ? formatKitchenThermalPrint(printData, opts)
      : formatThermalPrint(printData, opts)
  const buf = stringToThermalWire(raw)
  return buf.toString('base64')
}

export function buildEscposPayloads(
  order: OrderRow,
  target: PrintTarget,
  paperWidthInput?: number | null,
  tenantReceipt?: TenantReceiptRow | null
): { merchant?: string; kitchen?: string; paperWidth: 58 | 80 } {
  const paperWidth = normalizeThermalPaperWidth(paperWidthInput)
  const out: { merchant?: string; kitchen?: string; paperWidth: 58 | 80 } = { paperWidth }
  if (target === 'merchant' || target === 'both') {
    out.merchant = buildEscposBase64(order, 'merchant', paperWidth, tenantReceipt)
  }
  if (target === 'kitchen' || target === 'both') {
    out.kitchen = buildEscposBase64(order, 'kitchen', paperWidth, tenantReceipt)
  }
  return out
}
