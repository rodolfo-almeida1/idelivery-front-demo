'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import {
  Banknote,
  Lock,
  Unlock,
  ArrowDownCircle,
  ArrowUpCircle,
  Receipt,
  TrendingUp,
  Clock,
  Sparkles,
  AlertTriangle,
} from 'lucide-react'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import { toast } from '@/hooks/useToast'
import { PAYMENT_METHOD_LABELS } from '@/lib/constants/payment-method'
import type { CashShiftSummary } from '@/lib/cash-register/shift-summary'
import {
  ActionTile,
  CashModal,
  CashRegisterLoading,
  MoneyField,
  QuickMoneyPad,
  ReconciliationBanner,
  TotalDisplay,
} from '@/components/cash-register/cash-register-ui'
import { cn } from '@/lib/utils/index'

type OpenShiftPayload = {
  id: string
  status: string
  openedAt: string
  openingCash: number
  openedByName: string | null
  movements: Array<{
    id: string
    type: string
    amount: number
    notes: string | null
    createdAt: string
    createdByName: string | null
  }>
}

function parseMoneyInput(value: string): number {
  const n = parseFloat(String(value).replace(',', '.'))
  return Number.isFinite(n) ? Math.max(0, Math.round(n * 100) / 100) : 0
}

export function CashRegisterPanel() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [openShift, setOpenShift] = useState<OpenShiftPayload | null>(null)
  const [summary, setSummary] = useState<CashShiftSummary | null>(null)
  const [openComandasCount, setOpenComandasCount] = useState(0)

  const [openModal, setOpenModal] = useState(false)
  const [closeModal, setCloseModal] = useState(false)
  const [movementModal, setMovementModal] = useState<'SUPPLY' | 'WITHDRAWAL' | null>(null)

  const [openingCash, setOpeningCash] = useState('')
  const [countedCash, setCountedCash] = useState('')
  const [closingNotes, setClosingNotes] = useState('')
  const [movementAmount, setMovementAmount] = useState('')
  const [movementNotes, setMovementNotes] = useState('')
  const [actionLoading, setActionLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/cash-register/shift')
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar')
      setOpenShift(data.openShift ?? null)
      setSummary(data.summary ?? null)
      setOpenComandasCount(typeof data.openComandasCount === 'number' ? data.openComandasCount : 0)
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao carregar caixa',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const countedNum = useMemo(() => {
    if (!countedCash.trim()) return null
    return parseMoneyInput(countedCash)
  }, [countedCash])

  const expectedCash = summary?.expectedCash ?? openShift?.openingCash ?? 0

  const handleOpenShift = async () => {
    setActionLoading(true)
    try {
      const res = await fetch('/api/cash-register/shift/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ openingCash: parseMoneyInput(openingCash) }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao abrir caixa')
      toast({ title: 'Caixa aberto', description: 'Turno iniciado com sucesso.' })
      setOpenModal(false)
      setOpeningCash('')
      await load()
      router.refresh()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro',
        variant: 'destructive',
      })
    } finally {
      setActionLoading(false)
    }
  }

  const handleMovement = async () => {
    if (!openShift || !movementModal) return
    const amount = parseMoneyInput(movementAmount)
    if (amount <= 0) {
      toast({ title: 'Informe um valor válido', variant: 'destructive' })
      return
    }
    setActionLoading(true)
    try {
      const res = await fetch(`/api/cash-register/shift/${openShift.id}/movements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: movementModal,
          amount,
          notes: movementNotes.trim() || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao registrar')
      toast({
        title: movementModal === 'SUPPLY' ? 'Suprimento registrado' : 'Sangria registrada',
      })
      setMovementModal(null)
      setMovementAmount('')
      setMovementNotes('')
      await load()
      router.refresh()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro',
        variant: 'destructive',
      })
    } finally {
      setActionLoading(false)
    }
  }

  const handleCloseShift = async () => {
    if (!openShift) return
    setActionLoading(true)
    try {
      const res = await fetch(`/api/cash-register/shift/${openShift.id}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          closingCashCounted: countedCash.trim() === '' ? null : countedNum,
          closingNotes: closingNotes.trim() || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao fechar caixa')

      const diff = data.shift?.cashDifference
      if (diff !== null && diff !== undefined && Math.abs(diff) > 0.01) {
        toast({
          title: 'Caixa fechado',
          description: `Diferença: ${formatCurrency(diff)}`,
        })
      } else {
        toast({ title: 'Turno encerrado', description: 'Caixa fechado com sucesso.' })
      }
      setCloseModal(false)
      setCountedCash('')
      setClosingNotes('')
      await load()
      router.refresh()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro',
        variant: 'destructive',
      })
    } finally {
      setActionLoading(false)
    }
  }

  if (loading) return <CashRegisterLoading />

  if (!openShift) {
    return (
      <div className="max-w-lg mx-auto">
        <div className="relative overflow-hidden rounded-3xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-xl">
          <div className="absolute inset-0 bg-gradient-to-br from-slate-100 to-emerald-50/80 dark:from-gray-900 dark:to-emerald-950/30" />
          <div className="relative px-8 py-12 text-center">
            <div className="mx-auto w-20 h-20 rounded-2xl bg-gradient-to-br from-slate-700 to-slate-900 flex items-center justify-center shadow-lg mb-6">
              <Lock className="h-10 w-10 text-white/90" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Caixa fechado</h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-2 max-w-xs mx-auto leading-relaxed">
              Inicie o turno para registrar pagamentos do salão e conferir o dinheiro ao final do dia.
            </p>
            <Button
              size="lg"
              className="mt-8 h-12 px-8 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white shadow-lg shadow-emerald-500/25 font-semibold"
              onClick={() => setOpenModal(true)}
            >
              <Unlock className="h-5 w-5 mr-2" />
              Abrir caixa
            </Button>
          </div>
        </div>

        <CashModal
          open={openModal}
          onClose={() => !actionLoading && setOpenModal(false)}
          title="Abrir caixa"
          subtitle="Informe o fundo de troco na gaveta"
          icon={Unlock}
          accent="emerald"
          footer={
            <Button
              className="w-full h-12 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 font-semibold text-base"
              disabled={actionLoading}
              onClick={handleOpenShift}
            >
              {actionLoading ? 'Abrindo…' : 'Iniciar turno'}
            </Button>
          }
        >
          <MoneyField
            label="Fundo de troco inicial"
            hint="Quanto há em dinheiro na gaveta agora"
            value={openingCash}
            onChange={setOpeningCash}
            autoFocus
          />
          <QuickMoneyPad
            onPick={(n) =>
              setOpeningCash(String(parseMoneyInput(openingCash) + n))
            }
          />
        </CashModal>
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {/* Hero turno aberto */}
      <div className="relative overflow-hidden rounded-3xl shadow-xl border border-emerald-200/60 dark:border-emerald-800">
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-600 via-teal-600 to-emerald-800" />
        <div className="absolute top-0 right-0 w-48 h-48 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/4 blur-2xl" />
        <div className="relative p-6 text-white">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/20 text-xs font-semibold backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-lime-300 animate-pulse" />
              Turno ativo
            </span>
          </div>
          <p className="text-sm text-emerald-100 mt-3 flex items-center gap-1.5">
            <Clock className="h-4 w-4 shrink-0" />
            {formatDateTime(openShift.openedAt)}
            {openShift.openedByName ? ` · ${openShift.openedByName}` : ''}
          </p>
          <p className="text-emerald-100/90 text-xs mt-1">Dinheiro esperado na gaveta</p>
          <p className="text-4xl sm:text-5xl font-bold tabular-nums tracking-tight mt-1">
            {formatCurrency(expectedCash)}
          </p>
          {summary && summary.salesTotal > 0 && (
            <p className="text-sm text-emerald-100/80 mt-2 flex items-center gap-1">
              <TrendingUp className="h-4 w-4" />
              {formatCurrency(summary.salesTotal)} em vendas neste turno
            </p>
          )}
        </div>
      </div>

      {/* Ações rápidas */}
      <div className="grid grid-cols-3 gap-3">
        <ActionTile
          label="Suprimento"
          description="Entrada de dinheiro"
          icon={ArrowDownCircle}
          variant="supply"
          onClick={() => setMovementModal('SUPPLY')}
        />
        <ActionTile
          label="Sangria"
          description="Retirada da gaveta"
          icon={ArrowUpCircle}
          variant="withdrawal"
          onClick={() => setMovementModal('WITHDRAWAL')}
        />
        <ActionTile
          label="Fechar caixa"
          description="Encerrar turno"
          icon={Lock}
          variant="danger"
          onClick={() => setCloseModal(true)}
        />
      </div>

      {summary && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <MiniStat icon={Receipt} label="Vendas" value={formatCurrency(summary.salesTotal)} />
            <MiniStat
              icon={Sparkles}
              label="Comandas"
              value={String(summary.comandasCount)}
              sub={`${summary.ordersCount} pedidos`}
            />
          </div>

          <section className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 overflow-hidden shadow-sm">
            <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-800 flex items-center gap-2">
              <Banknote className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                Formas de pagamento
              </h3>
            </div>
            <div className="p-3 grid gap-2">
              {(Object.entries(summary.byMethod) as Array<[string, number]>)
                .filter(([, v]) => v > 0)
                .map(([method, amount]) => (
                  <div
                    key={method}
                    className="flex items-center justify-between px-4 py-3 rounded-xl bg-gray-50 dark:bg-gray-800/80"
                  >
                    <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                      {PAYMENT_METHOD_LABELS[method] || method}
                    </span>
                    <span className="font-bold tabular-nums text-gray-900 dark:text-white">
                      {formatCurrency(amount)}
                    </span>
                  </div>
                ))}
              {Object.values(summary.byMethod).every((v) => v === 0) && (
                <p className="text-sm text-gray-500 text-center py-6">
                  Nenhuma venda ainda neste turno.
                </p>
              )}
            </div>
          </section>

          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl bg-gray-50 dark:bg-gray-800 p-3">
              <p className="text-gray-500">Fundo inicial</p>
              <p className="font-bold tabular-nums mt-0.5">{formatCurrency(summary.openingCash)}</p>
            </div>
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-900/20 p-3">
              <p className="text-emerald-700 dark:text-emerald-400">+ Suprimentos</p>
              <p className="font-bold tabular-nums mt-0.5 text-emerald-800 dark:text-emerald-300">
                {formatCurrency(summary.suppliesTotal)}
              </p>
            </div>
            <div className="rounded-xl bg-amber-50 dark:bg-amber-900/20 p-3">
              <p className="text-amber-700 dark:text-amber-400">− Sangrias</p>
              <p className="font-bold tabular-nums mt-0.5 text-amber-800 dark:text-amber-300">
                {formatCurrency(summary.withdrawalsTotal)}
              </p>
            </div>
          </div>
        </>
      )}

      {openShift.movements.length > 0 && (
        <section className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 overflow-hidden">
          <h3 className="text-sm font-semibold px-4 py-3 border-b border-gray-100 dark:border-gray-800 text-gray-900 dark:text-white">
            Movimentos
          </h3>
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {openShift.movements.map((m) => (
              <li key={m.id} className="px-4 py-3 flex justify-between items-center gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900 dark:text-white">
                    {m.type === 'SUPPLY' ? 'Suprimento' : 'Sangria'}
                  </p>
                  {m.notes ? (
                    <p className="text-xs text-gray-500 truncate">{m.notes}</p>
                  ) : null}
                  <p className="text-[11px] text-gray-400 mt-0.5">{formatDateTime(m.createdAt)}</p>
                </div>
                <span
                  className={cn(
                    'text-base font-bold tabular-nums shrink-0',
                    m.type === 'SUPPLY' ? 'text-emerald-600' : 'text-amber-600'
                  )}
                >
                  {m.type === 'SUPPLY' ? '+' : '−'}
                  {formatCurrency(m.amount)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-center text-xs text-gray-500">
        <Link href="/presencial/mesas" className="text-emerald-600 hover:underline font-medium">
          Ir para mesas
        </Link>
        {' · '}
        <Link href="/tenant-dashboard" className="text-emerald-600 hover:underline font-medium">
          Dashboard
        </Link>
      </p>

      <CashModal
        open={closeModal}
        onClose={() => !actionLoading && setCloseModal(false)}
        title="Fechar caixa"
        subtitle="Conte o dinheiro e encerre o turno"
        icon={Lock}
        accent="slate"
        wide
        footer={
          <Button
            className="w-full h-12 rounded-2xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 font-semibold"
            disabled={actionLoading}
            onClick={handleCloseShift}
          >
            {actionLoading ? 'Encerrando…' : 'Confirmar fechamento'}
          </Button>
        }
      >
        <TotalDisplay label="Dinheiro esperado na gaveta" amount={expectedCash} />
        {openComandasCount > 0 && (
          <div className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 flex gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <p className="text-sm text-amber-900 dark:text-amber-100">
              <span className="font-semibold">
                {openComandasCount}{' '}
                {openComandasCount === 1 ? 'comanda ainda aberta' : 'comandas ainda abertas'}
              </span>{' '}
              no salão. Feche as contas antes de encerrar o caixa, se possível.{' '}
              <Link href="/presencial/mesas" className="font-semibold underline hover:no-underline">
                Ver mesas
              </Link>
            </p>
          </div>
        )}
        <MoneyField
          label="Dinheiro contado"
          hint="Opcional — use para ver sobra ou falta"
          value={countedCash}
          onChange={setCountedCash}
        />
        <QuickMoneyPad
          exactAmount={expectedCash}
          onPick={(n) => setCountedCash(String(n))}
        />
        <ReconciliationBanner expected={expectedCash} counted={countedNum} />
        <MoneyField
          label="Observações"
          value={closingNotes}
          onChange={setClosingNotes}
          placeholder="Opcional"
          size="md"
          multiline
        />
      </CashModal>

      <CashModal
        open={!!movementModal}
        onClose={() => !actionLoading && setMovementModal(null)}
        title={movementModal === 'SUPPLY' ? 'Suprimento' : 'Sangria'}
        subtitle={
          movementModal === 'SUPPLY'
            ? 'Entrada de dinheiro na gaveta'
            : 'Retirada de dinheiro da gaveta'
        }
        icon={movementModal === 'SUPPLY' ? ArrowDownCircle : ArrowUpCircle}
        accent={movementModal === 'SUPPLY' ? 'emerald' : 'amber'}
        footer={
          <Button
            className={cn(
              'w-full h-12 rounded-2xl font-semibold',
              movementModal === 'SUPPLY'
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-amber-600 hover:bg-amber-700'
            )}
            disabled={actionLoading}
            onClick={handleMovement}
          >
            {actionLoading ? 'Salvando…' : 'Confirmar'}
          </Button>
        }
      >
        <MoneyField
          label="Valor"
          value={movementAmount}
          onChange={setMovementAmount}
          autoFocus
        />
        <QuickMoneyPad onPick={(n) => setMovementAmount(String(n))} />
        <MoneyField
          label="Motivo / observação"
          value={movementNotes}
          onChange={setMovementNotes}
          size="md"
          multiline
        />
      </CashModal>
    </div>
  )
}

function MiniStat({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: string
  sub?: string
}) {
  return (
    <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-4 flex items-center gap-3">
      <div className="p-2.5 rounded-xl bg-gray-100 dark:bg-gray-800">
        <Icon className="h-5 w-5 text-gray-600 dark:text-gray-400" />
      </div>
      <div>
        <p className="text-xs text-gray-500">{label}</p>
        <p className="font-bold text-lg tabular-nums text-gray-900 dark:text-white">{value}</p>
        {sub ? <p className="text-[10px] text-gray-400">{sub}</p> : null}
      </div>
    </div>
  )
}
