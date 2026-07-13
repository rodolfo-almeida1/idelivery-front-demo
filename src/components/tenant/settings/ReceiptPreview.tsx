'use client'

import { formatThermalPreview, type OrderPrintData } from '@/lib/printers/thermal-receipt-format'
import { receiptPreferencesFromTenant } from '@/lib/print/receipt-preferences'
import type { TenantSettings } from '@/types/tenant-settings'

const MOCK_ORDER: OrderPrintData = {
  orderNumber: 'B-0001',
  customerName: 'Cliente exemplo',
  customerPhone: '(11) 99999-0000',
  createdAt: new Date(),
  orderType: 'DELIVERY',
  tenantName: 'Sua Loja',
  items: [
    {
      name: 'Pizza Grande',
      quantity: 1,
      price: 50,
      categoryName: 'Pizzas',
      notes: '🔀 Pizza 2 sabores | Tamanho: Grande | Calabresa | Marguerita |',
      variants: [
        { name: 'Meia Calabresa', price: 25 },
        { name: 'Meia Marguerita', price: 25 },
      ],
      extras: [],
    },
    {
      name: 'Hamburguer Pink Australiano',
      quantity: 3,
      price: 25,
      categoryName: 'Lanches',
      description: 'Blend 180g, queijo e molho da casa',
      extras: [
        { name: 'Bacon', price: 20 },
        { name: 'Com Maionese', price: 0 },
        { name: 'Refrigerante', price: 15 },
      ],
    },
  ],
  subtotal: 200,
  total: 200,
  paymentMethod: 'PIX',
}

type Props = {
  settings: TenantSettings
  storeName?: string
}

export function ReceiptPreview({ settings, storeName }: Props) {
  const prefs = receiptPreferencesFromTenant({
    receiptShowCnpj: settings.receiptShowCnpj,
    receiptShowCategory: settings.receiptShowCategory,
    receiptShowDescription: settings.receiptShowDescription,
    receiptPizzaDisplayMode: settings.receiptPizzaDisplayMode,
    receiptAddonQuantityMode: settings.receiptAddonQuantityMode,
    document: settings.document,
  })

  const paperWidth = settings.thermalPaperWidth === 58 ? 58 : 80
  const preview = formatThermalPreview(
    { ...MOCK_ORDER, tenantName: storeName || MOCK_ORDER.tenantName },
    {
      paperWidth,
      ...prefs,
    }
  )

  return (
    <div className="rounded-xl border border-sky-200 bg-sky-50 dark:border-sky-900 dark:bg-sky-950/40 p-4 min-h-[320px]">
      <pre className="font-mono text-[11px] leading-snug text-gray-900 dark:text-gray-100 whitespace-pre-wrap break-words">
        {preview}
      </pre>
    </div>
  )
}
