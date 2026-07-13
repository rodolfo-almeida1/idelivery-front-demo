'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Plus, Trash2, CreditCard, Check, AlertTriangle } from 'lucide-react'
import { formatCurrency } from '@/lib/utils/format'
import { toast } from '@/hooks/useToast'
import { roundMoney } from '@/lib/cash-register/payment-details'
import {
  CashModal,
  MoneyField,
  PaymentMethodGrid,
  PaymentTileValue,
  PAYMENT_TILES,
  QuickMoneyPad,
  SegmentedControl,
  TotalDisplay,
} from '@/components/cash-register/cash-register-ui'
import { cn } from '@/lib/utils/index'

type SplitRow = { method: string; amount: string }

export type ComandaCloseTarget = {
  id: string
  subtotal: number
  discount?: number
  serviceFeePct?: number | null
  mesa: { name: string } | null
  amountPaid?: number
  balanceDue?: number
}

interface ComandaCloseModalProps {
  comanda: ComandaCloseTarget
  open: boolean
  onClose: () => void
  onSuccess: () => void
}

function parseMoneyInput(value: string): number {
  const n = parseFloat(String(value).replace(',', '.'))
  return Number.isFinite(n) ? roundMoney(Math.max(0, n)) : 0
}

export function ComandaCloseModal({
  comanda,
  open,
  onClose,
  onSuccess,
}: ComandaCloseModalProps) {
  const [loading, setLoading] = useState(false)
  const [discountInput, setDiscountInput] = useState('0')
  const [payMode, setPayMode] = useState<'single' | 'split'>('single')
  const [paymentMethod, setPaymentMethod] = useState<PaymentTileValue>('PIX')
  const [cashReceived, setCashReceived] = useState('')
  const [splitRows, setSplitRows] = useState<SplitRow[]>([
    { method: 'PIX', amount: '' },
    { method: 'CASH', amount: '' },
  ])
  const [cashShiftOpen, setCashShiftOpen] = useState<boolean | null>(null)
  const [serviceFeePctInput, setServiceFeePctInput] = useState('')
  const [applyServiceFee, setApplyServiceFee] = useState(false)

  useEffect(() => {
    if (!open) return
    const pct = comanda.serviceFeePct
    if (pct != null && pct > 0) {
      setApplyServiceFee(true)
      setServiceFeePctInput(String(pct).replace('.', ','))
    } else {
      setApplyServiceFee(false)
      setServiceFeePctInput('10')
    }
  }, [open, comanda.id, comanda.serviceFeePct])

  useEffect(() => {
    if (!open) {
      setCashShiftOpen(null)
      return
    }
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
  }, [open])

  const discount = parseMoneyInput(discountInput)
  const serviceFeePct = useMemo(() => {
    if (!applyServiceFee) return null
    const n = parseFloat(String(serviceFeePctInput).replace(',', '.'))
    if (!Number.isFinite(n) || n <= 0) return null
    return Math.min(30, Math.round(n * 100) / 100)
  }, [applyServiceFee, serviceFeePctInput])

  const afterDiscount = useMemo(
    () => roundMoney(Math.max(0, comanda.subtotal - discount)),
    [comanda.subtotal, discount]
  )

  const serviceFeeAmt = useMemo(() => {
    if (serviceFeePct == null) return 0
    return roundMoney(afterDiscount * (serviceFeePct / 100))
  }, [afterDiscount, serviceFeePct])

  const total = useMemo(
    () => roundMoney(afterDiscount + serviceFeeAmt),
    [afterDiscount, serviceFeeAmt]
  )

  const amountPaid = roundMoney(comanda.amountPaid ?? 0)
  const balanceDue = useMemo(() => {
    if (comanda.balanceDue != null) return roundMoney(comanda.balanceDue)
    return roundMoney(Math.max(0, total - amountPaid))
  }, [comanda.balanceDue, total, amountPaid])

  const receiveNow = balanceDue

  const cashReceivedNum = parseMoneyInput(cashReceived)
  const troco =
    payMode === 'single' && paymentMethod === 'CASH' && cashReceivedNum > 0
      ? roundMoney(Math.max(0, cashReceivedNum - receiveNow))
      : 0

  const splitSum = useMemo(() => {
    if (payMode !== 'split') return 0
    return roundMoney(splitRows.reduce((s, r) => s + parseMoneyInput(r.amount), 0))
  }, [payMode, splitRows])

  const splitValid = payMode !== 'split' || Math.abs(splitSum - receiveNow) <= 0.01
  const alreadySettled = receiveNow <= 0.01

  const handleClose = async () => {
    if (comanda.subtotal <= 0) {
      toast({ title: 'Comanda sem itens', variant: 'destructive' })
      return
    }
    if (discount > comanda.subtotal) {
      toast({ title: 'Desconto maior que o subtotal', variant: 'destructive' })
      return
    }
    if (payMode === 'split') {
      if (!splitValid) {
        toast({
          title: 'A soma dos pagamentos deve ser igual ao total',
          variant: 'destructive',
        })
        return
      }
      if (splitRows.every((r) => parseMoneyInput(r.amount) <= 0)) {
        toast({ title: 'Informe ao menos uma forma de pagamento', variant: 'destructive' })
        return
      }
    } else if (!alreadySettled && paymentMethod === 'CASH' && cashReceivedNum < receiveNow) {
      toast({ title: 'Valor recebido menor que o saldo', variant: 'destructive' })
      return
    }

    setLoading(true)
    try {
      const body: Record<string, unknown> = {
        discount,
        serviceFeePct: applyServiceFee ? serviceFeePct : null,
      }
      if (!alreadySettled) {
        if (payMode === 'split') {
          body.paymentDetails = splitRows
            .map((r) => ({ method: r.method, amount: parseMoneyInput(r.amount) }))
            .filter((r) => r.amount > 0)
        } else {
          body.paymentMethod = paymentMethod
        }
      }

      const res = await fetch(`/api/presencial/comandas/${comanda.id}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao fechar comanda')

      toast({ title: 'Pagamento confirmado', description: 'Comanda fechada com sucesso.' })
      onSuccess()
      onClose()
    } catch (err: unknown) {
      toast({
        title: err instanceof Error ? err.message : 'Erro ao fechar comanda',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  const title = comanda.mesa ? `Pagamento — ${comanda.mesa.name}` : 'Receber pagamento'
  const subtitle =
    comanda.subtotal !== total
      ? `Subtotal ${formatCurrency(comanda.subtotal)}`
      : undefined

  return (
    <CashModal
      open={open}
      elevated
      onClose={() => !loading && onClose()}
      title={title}
      subtitle={subtitle}
      icon={CreditCard}
      accent="emerald"
      wide
      footer={
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="flex-1 h-12 rounded-2xl"
            disabled={loading}
            onClick={onClose}
          >
            Cancelar
          </Button>
          <Button
            className="flex-1 h-12 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 font-semibold shadow-lg shadow-emerald-500/20"
            disabled={
              loading ||
              cashShiftOpen === false ||
              cashShiftOpen === null ||
              (!alreadySettled && payMode === 'split' && !splitValid)
            }
            onClick={handleClose}
          >
            {loading ? (
              'Processando…'
            ) : (
              <>
                <Check className="h-5 w-5 mr-1.5" />
                Confirmar
              </>
            )}
          </Button>
        </div>
      }
    >
      {cashShiftOpen === false && (
        <div className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 flex gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-900 dark:text-amber-100">
            <p className="font-semibold">Caixa fechado</p>
            <p className="mt-1 text-amber-800/90 dark:text-amber-200/90">
              Abra o caixa antes de receber pagamentos do salão.{' '}
              <Link href="/caixa" className="font-semibold underline hover:no-underline">
                Ir para Caixa
              </Link>
            </p>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
        <label className="flex items-center gap-2 text-sm font-medium text-gray-900 dark:text-white">
          <input
            type="checkbox"
            checked={applyServiceFee}
            onChange={(e) => setApplyServiceFee(e.target.checked)}
            className="rounded border-gray-300"
          />
          Taxa de serviço
        </label>
        {applyServiceFee ? (
          <div className="flex items-center gap-2">
            <MoneyField
              label="% sobre o consumo"
              value={serviceFeePctInput}
              onChange={setServiceFeePctInput}
              size="md"
            />
            {serviceFeeAmt > 0 ? (
              <span className="text-sm text-blue-700 dark:text-blue-300 pt-5">
                +{formatCurrency(serviceFeeAmt)}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      <TotalDisplay
        label={alreadySettled ? 'Conta quitada' : 'Saldo a receber agora'}
        amount={alreadySettled ? total : receiveNow}
        sublabel={
          [
            amountPaid > 0 ? `Já recebido ${formatCurrency(amountPaid)}` : null,
            `Total da conta ${formatCurrency(total)}`,
            discount > 0 ? `Desconto ${formatCurrency(discount)}` : null,
            serviceFeeAmt > 0 ? `Taxa ${formatCurrency(serviceFeeAmt)}` : null,
          ]
            .filter(Boolean)
            .join(' · ')
        }
      />

      <MoneyField
        label="Desconto"
        value={discountInput}
        onChange={setDiscountInput}
        size="md"
        hint="Deixe 0 se não houver desconto"
      />

      {!alreadySettled ? (
        <SegmentedControl
          options={[
            { value: 'single' as const, label: 'Um pagamento' },
            { value: 'split' as const, label: 'Dividir saldo' },
          ]}
          value={payMode}
          onChange={setPayMode}
        />
      ) : null}

      {!alreadySettled && payMode === 'single' ? (
        <div className="space-y-4">
          <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
            Como o cliente pagou?
          </p>
          <PaymentMethodGrid
            value={paymentMethod}
            onChange={(v) => {
              setPaymentMethod(v)
              if (v !== 'CASH') setCashReceived('')
            }}
          />
          {paymentMethod === 'CASH' && (
            <div className="space-y-3 rounded-2xl border-2 border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-900/15 p-4">
              <MoneyField
                label="Valor recebido"
                value={cashReceived}
                onChange={setCashReceived}
                autoFocus
              />
              <QuickMoneyPad
                exactAmount={receiveNow}
                onPick={(n) => setCashReceived(String(n))}
              />
              {cashReceivedNum >= receiveNow && (
                <div className="flex items-center justify-between rounded-xl bg-emerald-600 text-white px-4 py-3">
                  <span className="text-sm font-medium">Troco</span>
                  <span className="text-2xl font-bold tabular-nums">{formatCurrency(troco)}</span>
                </div>
              )}
            </div>
          )}
        </div>
      ) : !alreadySettled ? (
        <div className="space-y-3">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Some os valores até fechar {formatCurrency(receiveNow)}
          </p>
          {splitRows.map((row, idx) => (
            <div
              key={idx}
              className="flex gap-2 items-end p-3 rounded-2xl bg-gray-50 dark:bg-gray-800/80 border border-gray-100 dark:border-gray-700"
            >
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-medium text-gray-500 dark:text-gray-400 mb-1.5 uppercase">
                  Forma
                </p>
                <div className="grid grid-cols-3 gap-1">
                  {PAYMENT_TILES.slice(0, 3).map((t) => (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => {
                        const next = [...splitRows]
                        next[idx] = { ...next[idx], method: t.value }
                        setSplitRows(next)
                      }}
                      className={cn(
                        'py-1.5 rounded-lg text-[10px] font-semibold border transition-colors',
                        row.method === t.value
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200'
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <select
                  value={row.method}
                  onChange={(e) => {
                    const next = [...splitRows]
                    next[idx] = { ...next[idx], method: e.target.value }
                    setSplitRows(next)
                  }}
                  className="mt-1 w-full h-8 text-xs rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 px-2"
                >
                  {PAYMENT_TILES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="w-28">
                <p className="text-[10px] font-medium text-gray-500 dark:text-gray-400 mb-1.5">
                  Valor
                </p>
                <input
                  type="text"
                  inputMode="decimal"
                  value={row.amount}
                  onChange={(e) => {
                    const next = [...splitRows]
                    next[idx] = { ...next[idx], amount: e.target.value }
                    setSplitRows(next)
                  }}
                  placeholder="0,00"
                  className="w-full h-10 rounded-xl border-2 border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-white font-mono text-center text-sm placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none transition-colors"
                />
              </div>
              {splitRows.length > 1 && (
                <button
                  type="button"
                  onClick={() => setSplitRows(splitRows.filter((_, i) => i !== idx))}
                  className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-xl mb-0.5"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
          {splitRows.length < 5 && (
            <Button
              type="button"
              variant="outline"
              className="w-full rounded-2xl border-dashed"
              onClick={() => setSplitRows([...splitRows, { method: 'PIX', amount: '' }])}
            >
              <Plus className="h-4 w-4 mr-1" />
              Outra forma
            </Button>
          )}
          <div
            className={cn(
              'rounded-xl px-4 py-2.5 text-center text-sm font-semibold',
              splitValid
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'
                : 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200'
            )}
          >
            {formatCurrency(splitSum)} de {formatCurrency(receiveNow)}
          </div>
        </div>
      ) : null}
    </CashModal>
  )
}
