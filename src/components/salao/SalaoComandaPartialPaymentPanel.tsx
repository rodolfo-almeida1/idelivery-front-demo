'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, Loader2, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  MoneyField,
  PaymentMethodGrid,
  PaymentTileValue,
  QuickMoneyPad,
} from '@/components/cash-register/cash-register-ui'
import { roundMoney } from '@/lib/cash-register/payment-details'
import { formatCurrency } from '@/lib/utils/format'
import { toast } from '@/hooks/useToast'

function parseMoneyInput(value: string): number {
  const n = parseFloat(String(value).replace(',', '.'))
  return Number.isFinite(n) ? roundMoney(Math.max(0, n)) : 0
}

type Props = {
  comandaId: string
  balanceDue: number
  disabled?: boolean
  onPaid: () => void
}

export function SalaoComandaPartialPaymentPanel({
  comandaId,
  balanceDue,
  disabled,
  onPaid,
}: Props) {
  const [amountInput, setAmountInput] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<PaymentTileValue>('PIX')
  const [cashReceived, setCashReceived] = useState('')
  const [loading, setLoading] = useState(false)
  const [cashShiftOpen, setCashShiftOpen] = useState<boolean | null>(null)

  useEffect(() => {
    setAmountInput(balanceDue > 0 ? String(balanceDue).replace('.', ',') : '')
    setCashReceived('')
  }, [comandaId, balanceDue])

  useEffect(() => {
    let cancelled = false
    void fetch('/api/cash-register/shift')
      .then((res) => res.json().catch(() => ({})))
      .then((data: { openShift?: unknown }) => {
        if (!cancelled) setCashShiftOpen(!!data.openShift)
      })
      .catch(() => {
        if (!cancelled) setCashShiftOpen(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const amount = parseMoneyInput(amountInput)
  const cashReceivedNum = parseMoneyInput(cashReceived)
  const canSubmit =
    !disabled &&
    !loading &&
    cashShiftOpen === true &&
    amount > 0 &&
    amount <= balanceDue + 0.01 &&
    (paymentMethod !== 'CASH' || cashReceivedNum >= amount)

  const handleSubmit = async () => {
    if (amount <= 0) {
      toast({ title: 'Informe o valor', variant: 'destructive' })
      return
    }
    if (amount > balanceDue + 0.01) {
      toast({ title: 'Valor maior que o saldo em aberto', variant: 'destructive' })
      return
    }
    setLoading(true)
    try {
      const res = await fetch(`/api/presencial/comandas/${comandaId}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount, paymentMethod }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao registrar pagamento')
      toast({
        title: 'Pagamento registrado',
        description: formatCurrency(amount),
      })
      onPaid()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  if (balanceDue <= 0.01) {
    return (
      <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/30 px-4 py-3 text-sm text-emerald-900 dark:text-emerald-100">
        Consumo quitado — use <strong>Fechar conta</strong> para liberar a mesa.
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-blue-200 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-4">
      <div className="flex items-center gap-2">
        <Wallet className="h-5 w-5 text-blue-600 dark:text-blue-400" />
        <h3 className="font-semibold text-gray-900 dark:text-white">Pagamento parcial</h3>
      </div>

      {cashShiftOpen === false && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 flex gap-2 text-sm">
          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <p>
            Abra o caixa antes de receber.{' '}
            <Link href="/caixa" className="font-semibold underline">
              Ir para Caixa
            </Link>
          </p>
        </div>
      )}

      <MoneyField
        label="Valor recebido agora"
        value={amountInput}
        onChange={setAmountInput}
        size="md"
        hint={`Saldo em aberto: ${formatCurrency(balanceDue)}`}
      />
      <QuickMoneyPad
        exactAmount={balanceDue}
        onPick={(n) => setAmountInput(String(n).replace('.', ','))}
      />

      <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Forma de pagamento</p>
      <PaymentMethodGrid
        value={paymentMethod}
        onChange={(v) => {
          setPaymentMethod(v)
          if (v !== 'CASH') setCashReceived('')
        }}
      />

      {paymentMethod === 'CASH' && (
        <MoneyField
          label="Dinheiro entregue"
          value={cashReceived}
          onChange={setCashReceived}
          size="md"
        />
      )}

      <Button
        type="button"
        className="w-full bg-blue-600 hover:bg-blue-700"
        disabled={!canSubmit}
        onClick={() => void handleSubmit()}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin mr-2" />
        ) : null}
        Registrar {amount > 0 ? formatCurrency(amount) : 'pagamento'}
      </Button>
    </div>
  )
}
