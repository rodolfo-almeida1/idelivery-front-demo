'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatCurrency } from '@/lib/utils/format'

type ReportRow = {
  name: string
  revenue: number
  itemsQty?: number
  comandasCount?: number
}

type ReportData = {
  summary: { comandasClosed: number; revenue: number; itemsQty: number }
  byWaiter: Array<{ waiterId: string; name: string; itemsQty: number; revenue: number }>
  byMesa: Array<{ mesaId: string; name: string; comandasCount: number; revenue: number }>
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

function TableSection({
  title,
  rows,
  valueLabel,
  qtyLabel,
}: {
  title: string
  rows: ReportRow[]
  valueLabel: string
  qtyLabel: string
}) {
  return (
    <section className="rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
      <h2 className="text-sm font-semibold px-4 py-3 bg-gray-50 dark:bg-gray-800/80 text-gray-900 dark:text-white">
        {title}
      </h2>
      {rows.length === 0 ? (
        <p className="text-sm text-gray-500 px-4 py-6">Sem dados no período.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-gray-500 border-b border-gray-100 dark:border-gray-700">
              <th className="px-4 py-2 font-medium">Nome</th>
              <th className="px-4 py-2 font-medium text-right">{qtyLabel}</th>
              <th className="px-4 py-2 font-medium text-right">{valueLabel}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.name}
                className="border-b border-gray-50 dark:border-gray-800 last:border-0"
              >
                <td className="px-4 py-2.5 text-gray-900 dark:text-white">{row.name}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-gray-600 dark:text-gray-300">
                  {row.itemsQty ?? row.comandasCount ?? 0}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums font-medium">
                  {formatCurrency(row.revenue)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

export function SalaoRelatorioClient() {
  const [from, setFrom] = useState(todayIso)
  const [to, setTo] = useState(todayIso)
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<ReportData | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({ from, to })
      const res = await fetch(`/api/presencial/reports/salao?${qs}`, { cache: 'no-store' })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'Erro ao carregar')
      setData(json as ReportData)
    } catch (e) {
      setData(null)
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [from, to])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <Label htmlFor="rel-from">De</Label>
          <Input
            id="rel-from"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="mt-1 w-40"
          />
        </div>
        <div>
          <Label htmlFor="rel-to">Até</Label>
          <Input
            id="rel-to"
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="mt-1 w-40"
          />
        </div>
        <Button type="button" onClick={() => void load()} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Atualizar'}
        </Button>
      </div>

      {loading && !data ? (
        <div className="flex justify-center py-16 text-gray-500">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500 uppercase font-semibold">Comandas fechadas</p>
              <p className="text-2xl font-bold mt-1 tabular-nums">{data.summary.comandasClosed}</p>
            </div>
            <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500 uppercase font-semibold">Itens vendidos</p>
              <p className="text-2xl font-bold mt-1 tabular-nums">{data.summary.itemsQty}</p>
            </div>
            <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-4">
              <p className="text-xs text-gray-500 uppercase font-semibold">Faturamento</p>
              <p className="text-2xl font-bold mt-1 tabular-nums">
                {formatCurrency(data.summary.revenue)}
              </p>
            </div>
          </div>

          <TableSection
            title="Por garçom (itens lançados)"
            rows={data.byWaiter.map((w) => ({
              name: w.name,
              revenue: w.revenue,
              itemsQty: w.itemsQty,
            }))}
            qtyLabel="Qtd itens"
            valueLabel="Valor itens"
          />

          <TableSection
            title="Por mesa (comandas fechadas)"
            rows={data.byMesa.map((m) => ({
              name: m.name,
              revenue: m.revenue,
              comandasCount: m.comandasCount,
            }))}
            qtyLabel="Comandas"
            valueLabel="Total"
          />
        </>
      ) : (
        <p className="text-sm text-gray-500">Não foi possível carregar o relatório.</p>
      )}
    </div>
  )
}
