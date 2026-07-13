'use client'

import Link from 'next/link'
import { AlertCircle } from 'lucide-react'

interface PendingOrdersAlertProps {
  count: number
}

export function PendingOrdersAlert({ count }: PendingOrdersAlertProps) {
  if (count === 0) return null

  return (
    <Link
      href="/orders?status=PENDING&status=CONFIRMED"
      className="block mb-6 rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-900/20 p-4 hover:bg-amber-100 dark:hover:bg-amber-900/30 transition-colors"
    >
      <div className="flex items-center gap-3">
        <div className="p-2 bg-amber-100 dark:bg-amber-900/50 rounded-lg">
          <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
        </div>
        <div className="flex-1">
          <p className="font-semibold text-amber-900 dark:text-amber-100">
            {count} {count === 1 ? 'pedido aguardando' : 'pedidos aguardando'} sua confirmação
          </p>
          <p className="text-sm text-amber-700 dark:text-amber-300">
            Clique para ver e confirmar
          </p>
        </div>
        <span className="text-amber-600 dark:text-amber-400 font-medium">Ver pedidos →</span>
      </div>
    </Link>
  )
}
