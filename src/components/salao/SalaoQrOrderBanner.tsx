'use client'

import { QrCode, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { MesaQrAttentionPayload } from '@/lib/presencial/mesa-qr-attention'
import { humanMesaQrAttentionMessage } from '@/lib/presencial/mesa-qr-attention'

type Props = {
  payload: MesaQrAttentionPayload
  onViewMesa: () => void
  onDismiss: () => void
}

export function SalaoQrOrderBanner({ payload, onViewMesa, onDismiss }: Props) {
  return (
    <div
      className="rounded-xl border-2 border-blue-500 bg-blue-50 dark:bg-blue-950/50 p-3 shadow-md animate-in fade-in slide-in-from-top-2 duration-300"
      role="alert"
    >
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
          <QrCode className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-blue-900 dark:text-blue-100">
            Pedido pelo QR — {payload.mesaName}
          </p>
          <p className="text-sm text-blue-800/90 dark:text-blue-200/90 mt-0.5">
            {humanMesaQrAttentionMessage(payload)}
          </p>
        </div>
        <button
          type="button"
          className="p-1 text-blue-600 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-lg shrink-0"
          onClick={onDismiss}
          aria-label="Fechar aviso"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          className="bg-blue-600 hover:bg-blue-700 text-white"
          onClick={onViewMesa}
        >
          Abrir {payload.mesaName}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onDismiss}>
          Ok, vi
        </Button>
      </div>
    </div>
  )
}
