'use client'

import { useCallback, useEffect, useState } from 'react'
import { Brain, CalendarClock, Users } from 'lucide-react'
import {
  MarketingDateRangeBar,
  useMarketingDateRange,
} from '@/components/tenant/marketing/MarketingDateRangeBar'
import { formatCurrency } from '@/lib/utils/format'
import { cn } from '@/lib/utils'
import { tenantPanelAccent } from '@/lib/tenant/tenant-panel-styles'

type StatsTab = 'smart' | 'scheduled' | 'customers'

const SUB_TABS: { id: StatsTab; label: string; icon: typeof Brain }[] = [
  { id: 'smart', label: 'Disparos Inteligentes', icon: Brain },
  { id: 'scheduled', label: 'Disparos Programados', icon: CalendarClock },
  { id: 'customers', label: 'Base de Clientes', icon: Users },
]

export function EstatisticasClient() {
  const { range, setToday } = useMarketingDateRange()
  const [tab, setTab] = useState<StatsTab>('smart')
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<Record<string, unknown> | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({
        type: tab,
        from: range.from.toISOString(),
        to: range.to.toISOString(),
      })
      const res = await fetch(`/api/marketing/disparos/stats?${qs}`)
      const json = await res.json()
      if (res.ok) setData(json)
    } finally {
      setLoading(false)
    }
  }, [tab, range])

  useEffect(() => {
    void load()
  }, [load])

  const title =
    tab === 'smart'
      ? 'Disparos Inteligentes'
      : tab === 'scheduled'
        ? 'Disparos Programados'
        : 'Base de Clientes'

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <h1 className={cn('text-2xl font-bold', tenantPanelAccent.activeText)}>{title}</h1>
        <MarketingDateRangeBar range={range} onToday={setToday} />
      </div>

      <div className="flex gap-6 overflow-x-auto border-b border-gray-200 dark:border-gray-800">
        {SUB_TABS.map((st) => {
          const Icon = st.icon
          const active = tab === st.id
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setTab(st.id)}
              className={cn(
                'flex shrink-0 items-center gap-2 border-b-2 pb-3 text-sm font-medium transition-colors',
                active ? tenantPanelAccent.tabActive : tenantPanelAccent.tabIdle
              )}
            >
              <Icon className="h-4 w-4" />
              {st.label}
            </button>
          )
        })}
      </div>

      {loading ? (
        <p className="py-16 text-center text-sm text-gray-500">Carregando...</p>
      ) : tab === 'customers' ? (
        <CustomersStats data={data} />
      ) : tab === 'scheduled' ? (
        <ScheduledStats data={data} />
      ) : (
        <SmartStats data={data} />
      )}
    </div>
  )
}

function SmartStats({ data }: { data: Record<string, unknown> | null }) {
  const metrics = (data?.metrics as Array<{
    label: string
    sends: number
    orders: number
    conversionPct: number
    revenue: number
  }>) || []

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        {metrics.map((m) => (
          <div
            key={m.label}
            className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900/40"
          >
            <p className="text-sm font-semibold text-gray-900 dark:text-white">{m.label}</p>
            <p className="mt-2 text-xs text-gray-500">{m.sends} envios</p>
            <p className="mt-3 text-sm">
              <span className="font-medium">{m.orders} pedidos</span>
              <span className="mx-2 text-gray-300">|</span>
              <span className="text-green-600 dark:text-green-400">{m.conversionPct}%</span>
            </p>
            <p className="mt-1 text-sm font-medium text-green-600 dark:text-green-400">
              {formatCurrency(m.revenue)}
            </p>
          </div>
        ))}
      </div>
      <EnviosPorDiaChart data={data} />
    </div>
  )
}

function ScheduledStats({ data }: { data: Record<string, unknown> | null }) {
  const summary = data?.summary as {
    campaigns: number
    sends: number
    orders: number
    conversionPct: number
    revenue: number
  }
  const campaigns =
    (data?.campaigns as Array<{
      id: string
      name: string
      status: string
      sends: number
      orders: number
      revenue: number
      scheduledAt: string | null
    }>) || []

  const cards = [
    { label: 'Número de Campanhas', value: String(summary?.campaigns ?? 0), color: '' },
    { label: 'Envios', value: String(summary?.sends ?? 0), color: '' },
    { label: 'Pedidos', value: String(summary?.orders ?? 0), color: 'text-green-600 dark:text-green-400' },
    {
      label: 'Conversão Média',
      value: `${(summary?.conversionPct ?? 0).toFixed(2)}%`,
      color: 'text-amber-600 dark:text-amber-400',
    },
    {
      label: 'Valor Gerado',
      value: formatCurrency(summary?.revenue ?? 0),
      color: 'text-green-600 dark:text-green-400',
    },
  ]

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((c) => (
          <div
            key={c.label}
            className="rounded-xl border border-gray-200 bg-white p-4 text-center dark:border-gray-700 dark:bg-gray-900/40"
          >
            <p className="text-xs text-gray-500">{c.label}</p>
            <p className={cn('mt-2 text-xl font-bold', c.color || 'text-gray-900 dark:text-white')}>
              {c.value}
            </p>
          </div>
        ))}
      </div>
      {campaigns.length === 0 ? (
        <div className="rounded-xl border border-gray-200 p-12 text-center dark:border-gray-700">
          <p className="text-sm text-gray-500">
            Nenhuma campanha programada encontrada neste período
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 dark:bg-gray-800/80">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">Campanha</th>
                <th className="px-4 py-3 text-left font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Envios</th>
                <th className="px-4 py-3 text-right font-semibold">Pedidos</th>
                <th className="px-4 py-3 text-right font-semibold">Receita</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {campaigns.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3 font-medium text-gray-900 dark:text-white">{c.name}</td>
                  <td className="px-4 py-3 text-gray-600 dark:text-gray-400">{c.status}</td>
                  <td className="px-4 py-3 text-right">{c.sends}</td>
                  <td className="px-4 py-3 text-right text-green-600">{c.orders}</td>
                  <td className="px-4 py-3 text-right text-green-600">{formatCurrency(c.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function EnviosPorDiaChart({ data }: { data: Record<string, unknown> | null }) {
  const chart = (data?.chart as Array<{ day: string; count: number }>) || []
  if (!chart.length) {
    return (
      <div className="rounded-xl border border-gray-200 p-12 text-center dark:border-gray-700">
        <p className="text-sm font-medium text-gray-900 dark:text-white">Envios por Dia</p>
        <p className="mt-4 text-sm text-gray-500">
          Nenhum dado disponível para o período selecionado
        </p>
      </div>
    )
  }
  const max = Math.max(...chart.map((c) => c.count), 1)
  return (
    <div className="rounded-xl border border-gray-200 p-6 dark:border-gray-700">
      <p className="mb-4 text-sm font-medium text-gray-900 dark:text-white">Envios por Dia</p>
      <div className="flex h-40 items-end gap-2">
        {chart.map((row) => (
          <div key={String(row.day)} className="flex flex-1 flex-col items-center gap-1">
            <div
              className="w-full rounded-t bg-blue-500 dark:bg-blue-600"
              style={{ height: `${Math.max(8, (row.count / max) * 100)}%` }}
              title={`${row.count} envios`}
            />
            <span className="text-[10px] text-gray-500">
              {new Date(row.day).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function CustomersStats({ data }: { data: Record<string, unknown> | null }) {
  const total = Number(data?.totalCustomers ?? 0)
  const reachable = Number(data?.reachableContacts ?? 0)
  const segmentSummary = data?.segmentSummary as
    | { smartNew: number; scheduledReach: number; recovery: number }
    | undefined
  const rows =
    (data?.rows as Array<{
      type: string
      segmentation: string
      count: number
      pct: string
    }>) || []

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-5 dark:border-blue-900 dark:bg-blue-950/30">
          <Users className="h-6 w-6 text-blue-600" />
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">Total de Clientes</p>
          <p className="text-3xl font-bold text-blue-700 dark:text-blue-300">{total}</p>
        </div>
        <div className="rounded-xl border border-green-200 bg-green-50/50 p-5 dark:border-green-900 dark:bg-green-950/30">
          <Brain className="h-6 w-6 text-green-600" />
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">Novos clientes (smart)</p>
          <p className="text-3xl font-bold text-green-700 dark:text-green-300">
            {segmentSummary?.smartNew ?? 0}
          </p>
          <p className="text-xs text-gray-500">WhatsApp sem pedido</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-5 dark:border-amber-900 dark:bg-amber-950/30">
          <CalendarClock className="h-6 w-6 text-amber-600" />
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">Alcance programado</p>
          <p className="text-3xl font-bold text-amber-700 dark:text-amber-300">{reachable}</p>
          <p className="text-xs text-gray-500">Contatos no WhatsApp</p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 dark:bg-gray-800/80">
            <tr>
              <th className="px-4 py-3 text-left font-semibold text-gray-700 dark:text-gray-300">
                Tipo
              </th>
              <th className="px-4 py-3 text-left font-semibold text-gray-700 dark:text-gray-300">
                Segmentação
              </th>
              <th className="px-4 py-3 text-right font-semibold text-gray-700 dark:text-gray-300">
                Quantidade de Clientes
              </th>
              <th className="px-4 py-3 text-right font-semibold text-gray-700 dark:text-gray-300">
                % do Total
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-gray-500">
                  Nenhum cliente com pedidos ainda
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={`${row.type}-${row.segmentation}`}>
                  <td className="px-4 py-3 text-gray-900 dark:text-white">{row.type}</td>
                  <td className="px-4 py-3 text-gray-700 dark:text-gray-300">{row.segmentation}</td>
                  <td className="px-4 py-3 text-right font-medium">{row.count}</td>
                  <td className="px-4 py-3 text-right">{row.pct}%</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
