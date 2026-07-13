'use client'

import { useState } from 'react'
import { Printer } from 'lucide-react'
import { useTenantPrintPrefs } from '@/contexts/TenantPrintPrefsContext'
import { normalizeThermalPaperWidth } from '@/lib/print/paper-width'
import { printOrder } from '@/lib/utils/print'

interface PrintOrderButtonProps {
  orderId: string
  orderNumber: string
  className?: string
  /** Mesmo fluxo de impressão; texto orientado a pedidos já existentes. */
  reprint?: boolean
}

export function PrintOrderButton({
  orderId,
  orderNumber,
  className = '',
  reprint = false,
}: PrintOrderButtonProps) {
  const [loading, setLoading] = useState(false)
  const printPrefs = useTenantPrintPrefs()

  const handlePrint = async () => {
    setLoading(true)
    const mobileApp =
      printPrefs.printChannel === 'mobile'
        ? printPrefs.printDevices?.find((d) => d.role === 'mobile')?.mobileApp === 'bluetooth_printer'
          ? 'bluetooth_printer'
          : 'rawbt'
        : null
    await printOrder(orderId, orderNumber, {
      paperWidth: normalizeThermalPaperWidth(printPrefs.thermalPaperWidth),
      printAssistantEnabled: printPrefs.printAssistantEnabled,
      printChannel: printPrefs.printChannel,
      mobileApp,
      printReason: 'manual',
    })
    setLoading(false)
  }

  const label = reprint ? 'Reimprimir' : 'Imprimir'
  const loadingLabel = reprint ? 'Enviando...' : 'Gerando...'

  return (
    <button
      onClick={handlePrint}
      disabled={loading}
      className={`inline-flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
      title={reprint ? 'Reimprimir pedido na térmica' : 'Imprimir pedido'}
    >
      <Printer className="w-4 h-4" />
      {loading ? loadingLabel : label}
    </button>
  )
}


