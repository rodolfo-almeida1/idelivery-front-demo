'use client'

import { useState } from 'react'
import { FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CashReportModal } from '@/components/tenant/CashReportModal'

const PAYMENT_LABELS: Record<string, string> = {
  CASH: 'Dinheiro',
  PIX: 'PIX',
  CREDIT_CARD: 'Cartão Crédito',
  DEBIT_CARD: 'Cartão Débito',
  ONLINE: 'Online',
}

export type CashReportSummary = {
  todayOrders: number
  todayRevenue: number
  subtotal: number
  deliveryFees: number
  discounts: number
  avgTicket: number
  byPaymentMethod: Record<string, number>
  byType: Record<string, number>
  topProducts: Array<{ name: string; quantity: number; revenue: number }>
}

interface CashReportButtonProps {
  data: CashReportSummary
  variant?: 'default' | 'icon'
}

const iconBtnClass =
  'relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-800 shadow-md transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 dark:hover:bg-gray-800'

export function CashReportButton({ data, variant = 'default' }: CashReportButtonProps) {
  const [open, setOpen] = useState(false)

  const byPaymentMethodLabeled = Object.fromEntries(
    Object.entries(data.byPaymentMethod).map(([k, v]) => [PAYMENT_LABELS[k] || k, v])
  )

  if (variant === 'icon') {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={iconBtnClass}
          title="Fechamento de caixa (resumo do dia)"
          aria-label="Fechamento de caixa (resumo do dia)"
        >
          <FileText className="h-5 w-5 shrink-0" />
        </button>
        <CashReportModal
          isOpen={open}
          onClose={() => setOpen(false)}
          data={{
            ...data,
            byPaymentMethod: byPaymentMethodLabeled,
          }}
        />
      </>
    )
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 min-h-[36px] px-4 rounded-lg border-2 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700"
        title="Fechamento de caixa (resumo do dia)"
      >
        <FileText className="h-4 w-4 shrink-0" />
        <span className="text-xs font-bold uppercase tracking-wider whitespace-nowrap">Fechamento</span>
      </Button>
      <CashReportModal
        isOpen={open}
        onClose={() => setOpen(false)}
        data={{
          ...data,
          byPaymentMethod: byPaymentMethodLabeled,
        }}
      />
    </>
  )
}
