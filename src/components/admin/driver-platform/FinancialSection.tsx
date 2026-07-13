'use client'

import { useCallback, useEffect, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { DollarSign, Download, TrendingUp } from 'lucide-react'

type Financial = {
  summary: { totalDeliveries: number; totalFees: number; averageFee: number }
  pilots: { id: string; name: string; count: number; fees: number }[]
  chart: { date: string; fees: number; count: number }[]
  transactions: { id: string; date: string | undefined; pilotName: string; tenantName: string; fee: number }[]
}

export function FinancialSection() {
  const [data, setData] = useState<Financial | null>(null)
  const [loading, setLoading] = useState(true)
  const [range, setRange] = useState('30')
  const [pilotId, setPilotId] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    const params = new URLSearchParams({ range })
    if (pilotId) params.set('pilotId', pilotId)
    const res = await fetch(`/api/admin/driver-platform/financial?${params}`)
    const d = await res.json()
    setData(d)
    setLoading(false)
  }, [range, pilotId])

  useEffect(() => { void load() }, [load])

  const exportCsv = () => {
    if (!data) return
    const rows = data.transactions.map((t) =>
      `${t.date ? new Date(t.date).toLocaleDateString('pt-BR') : ''},${t.pilotName},${t.tenantName},${t.fee.toFixed(2)}`
    )
    const csv = ['Data,Piloto,Loja,Taxa (R$)', ...rows].join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.download = `financeiro-entregadores-${range}d.csv`
    a.click()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100">Financeiro</h1>
          <p className="text-sm text-slate-500 mt-0.5">Taxas de entrega e repasses por piloto</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            {(['7', '30', '90'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`px-3 py-1.5 text-xs font-medium transition-all ${range === r ? 'bg-orange-500 text-white' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50'}`}
              >
                {r}d
              </button>
            ))}
          </div>
          <button
            onClick={exportCsv}
            disabled={!data || loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
        </div>
      </div>

      {loading || !data ? (
        <div className="grid grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl animate-pulse bg-slate-100 dark:bg-slate-800" />
          ))}
        </div>
      ) : (
        <>
          {/* Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-emerald-500 text-white rounded-2xl p-5">
              <p className="text-xs font-semibold opacity-80">Total de taxas</p>
              <p className="text-2xl font-bold mt-1">R$ {data.summary.totalFees.toFixed(2)}</p>
              <p className="text-xs opacity-70 mt-0.5">últimos {range} dias</p>
            </div>
            <div className="bg-orange-500 text-white rounded-2xl p-5">
              <p className="text-xs font-semibold opacity-80">Entregas</p>
              <p className="text-2xl font-bold mt-1">{data.summary.totalDeliveries}</p>
              <p className="text-xs opacity-70 mt-0.5">pagas via rede</p>
            </div>
            <div className="bg-violet-500 text-white rounded-2xl p-5">
              <p className="text-xs font-semibold opacity-80">Taxa média</p>
              <p className="text-2xl font-bold mt-1">R$ {data.summary.averageFee.toFixed(2)}</p>
              <p className="text-xs opacity-70 mt-0.5">por entrega</p>
            </div>
          </div>

          {/* Chart */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-4 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-500" /> Taxas por dia (R$)
            </h2>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={data.chart} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12 }} formatter={(v) => `R$ ${Number(v).toFixed(2)}`} />
                <Bar dataKey="fees" name="Taxas (R$)" fill="#16a34a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Pilots ranking */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-4 flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-orange-500" /> Repasse por piloto
              </h2>
              <div className="space-y-3">
                {data.pilots.length === 0 && <p className="text-xs text-slate-400">Sem dados.</p>}
                {data.pilots.map((p, i) => (
                  <div key={p.id} className="flex items-center gap-3">
                    <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${i === 0 ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'}`}>{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300 truncate">{p.name}</p>
                      <p className="text-xs text-slate-400">{p.count} entregas</p>
                    </div>
                    <span className="text-sm font-bold text-emerald-600 shrink-0">R$ {p.fees.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Recent transactions */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-4">Últimas transações</h2>
              <div className="space-y-2.5 max-h-64 overflow-y-auto">
                {data.transactions.length === 0 && <p className="text-xs text-slate-400">Sem transações.</p>}
                {data.transactions.map((t) => (
                  <div key={t.id} className="flex items-center gap-3 text-xs">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-slate-700 dark:text-slate-300 truncate">{t.pilotName}</p>
                      <p className="text-slate-400 truncate">{t.tenantName}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-emerald-600">R$ {t.fee.toFixed(2)}</p>
                      {t.date && <p className="text-slate-400">{new Date(t.date).toLocaleDateString('pt-BR')}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
