'use client'

import { useEffect, useMemo, useState } from 'react'
import { Shield } from 'lucide-react'
import { formatCurrency } from '@/lib/utils/format'

type RevenuePeriod = 'day' | 'week' | 'month' | 'custom'

type RevenuePayload = {
  total: number
  count: number
  period: RevenuePeriod
  start?: string
  end?: string
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export function RevenueReceivedCard() {
  const now = new Date()
  const [period, setPeriod] = useState<RevenuePeriod>('month')
  const [from, setFrom] = useState<string>(isoDate(new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)))
  const [to, setTo] = useState<string>(isoDate(now))
  const [data, setData] = useState<RevenuePayload>({ total: 0, count: 0, period: 'month' })
  const [loading, setLoading] = useState(false)

  const query = useMemo(() => {
    const params = new URLSearchParams({ period })
    if (period === 'custom') {
      params.set('from', from)
      params.set('to', to)
    }
    return params.toString()
  }, [period, from, to])

  useEffect(() => {
    let active = true
    setLoading(true)
    fetch(`/api/admin/dashboard/revenue-received?${query}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((payload: RevenuePayload) => {
        if (!active) return
        setData({
          total: Number(payload?.total || 0),
          count: Number(payload?.count || 0),
          period,
          start: payload?.start,
          end: payload?.end,
        })
      })
      .catch(() => {
        if (!active) return
        setData({ total: 0, count: 0, period })
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [query, period])

  return (
    <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-900/20">
          <Shield className="h-6 w-6 text-amber-600" />
        </div>
        <span className="flex items-center text-[10px] font-bold text-green-600 bg-green-50 dark:bg-green-900/20 px-2 py-1 rounded-full uppercase tracking-wider">
          {data.count} pagamentos aprovados
        </span>
      </div>

      <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Receita recebida</p>
      <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
        {loading ? '...' : formatCurrency(data.total)}
      </p>
      <div className="mt-3 flex items-center gap-2">
        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value as RevenuePeriod)}
          className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
        >
          <option value="day">Dia</option>
          <option value="week">Semana</option>
          <option value="month">Mensal</option>
          <option value="custom">Personalizado</option>
        </select>
        {period === 'custom' ? (
          <>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
            />
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
            />
          </>
        ) : null}
      </div>
      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
        Base: assinaturas aprovadas.
      </p>
    </div>
  )
}

