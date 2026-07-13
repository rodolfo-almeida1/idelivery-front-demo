'use client'

import { useMemo, useState } from 'react'
import { Loader2, MinusCircle, PlusCircle, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { adjustTenantWalletBalance } from '@/server/actions/admin'
import { formatCurrency } from '@/lib/utils/format'

type Operation = 'credit' | 'debit' | 'set'

export function TenantWalletEditor({
  tenantId,
  tenantName,
  currentBalance,
}: {
  tenantId: string
  tenantName: string
  currentBalance: number
}) {
  const [busy, setBusy] = useState<Operation | null>(null)
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [localBalance, setLocalBalance] = useState(Number(currentBalance || 0))

  const parsedAmount = useMemo(() => Number(String(amount).replace(',', '.')), [amount])

  const runAdjust = async (operation: Operation) => {
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      toast.error('Informe um valor valido maior ou igual a zero.')
      return
    }
    if (parsedAmount === 0 && operation !== 'set') {
      toast.error('Para credito/debito, informe um valor maior que zero.')
      return
    }

    const label =
      operation === 'credit' ? 'creditar' : operation === 'debit' ? 'debitar' : 'definir saldo'
    if (!confirm(`Deseja ${label} ${formatCurrency(parsedAmount)} na carteira de ${tenantName}?`)) {
      return
    }

    setBusy(operation)
    try {
      const result = await adjustTenantWalletBalance({
        tenantId,
        operation,
        amount: parsedAmount,
        reason,
      })
      if (!result.success) {
        toast.error(result.error || 'Nao foi possivel ajustar a carteira.')
        return
      }
      setLocalBalance(result.newBalance ?? localBalance)
      toast.success(`Carteira atualizada. Novo saldo: ${formatCurrency(result.newBalance ?? 0)}.`)
      if (operation !== 'set') {
        setAmount('')
      }
      setReason('')
    } catch {
      toast.error('Erro de conexao ao ajustar carteira.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 p-4">
        <p className="text-[10px] uppercase font-semibold text-slate-500">Saldo atual em carteira</p>
        <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{formatCurrency(localBalance)}</p>
      </div>

      <div className="grid grid-cols-1 gap-3">
        <input
          type="number"
          min={0}
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Valor do ajuste (R$)"
          className="w-full px-3 py-2 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-blue-500"
        />
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Motivo do ajuste (opcional, recomendado)"
          rows={3}
          className="w-full px-3 py-2 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-blue-500 resize-y"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void runAdjust('credit')}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
        >
          {busy === 'credit' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlusCircle className="h-3.5 w-3.5" />}
          Creditar
        </button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void runAdjust('debit')}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-50"
        >
          {busy === 'debit' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MinusCircle className="h-3.5 w-3.5" />}
          Debitar
        </button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void runAdjust('set')}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-slate-700 hover:bg-slate-800 text-white disabled:opacity-50"
        >
          {busy === 'set' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wallet className="h-3.5 w-3.5" />}
          Definir saldo
        </button>
      </div>
    </div>
  )
}

