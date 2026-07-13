'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'

function formatPercent(value: number): string {
  if (!Number.isFinite(value)) return '0'
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '')
}

export function AffiliateCommissionEditor({
  profileId,
  initialPercent,
  compact = false,
}: {
  profileId: string
  initialPercent: number
  compact?: boolean
}) {
  const router = useRouter()
  const [value, setValue] = useState(formatPercent(initialPercent))
  const [loading, setLoading] = useState(false)

  async function save() {
    const pct = Number(value.replace(',', '.'))
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      toast.error('Use um valor entre 0 e 100')
      return
    }
    setLoading(true)
    try {
      const res = await fetch(`/api/admin/affiliates/${profileId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commissionPercent: pct }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || 'Erro ao salvar')
        return
      }
      setValue(formatPercent(pct))
      toast.success('Comissão atualizada')
      router.refresh()
    } catch {
      toast.error('Erro de rede')
    } finally {
      setLoading(false)
    }
  }

  if (compact) {
    return (
      <div className="flex items-center gap-2 max-w-[140px]">
        <input
          type="number"
          min={0}
          max={100}
          step="0.01"
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="h-8 w-16 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
        <button
          type="button"
          disabled={loading}
          onClick={save}
          className="shrink-0 rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          {loading ? '…' : 'OK'}
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        type="number"
        min={0}
        max={100}
        step="0.01"
        inputMode="decimal"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="h-10 w-28 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
      />
      <span className="text-sm font-semibold text-slate-500">%</span>
      <button
        type="button"
        disabled={loading}
        onClick={save}
        className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50 dark:bg-slate-700"
      >
        {loading ? 'Salvando…' : 'Salvar comissão'}
      </button>
    </div>
  )
}
