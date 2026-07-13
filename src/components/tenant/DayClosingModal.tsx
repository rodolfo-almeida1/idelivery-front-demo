'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import {
  Calendar,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  Printer,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import type { DayClosingPayload } from '@/lib/reports/day-closing-types'
import { paymentMethodLabel } from '@/lib/constants/payment-method'
import {
  enqueuePrintAssistantJob,
  isPrintAssistantHandlingJobs,
} from '@/lib/print/print-assistant-client'
import { openDayClosingPrintWindow } from '@/lib/reports/day-closing-print-html'
import { brazilTodayYmd } from '@/lib/utils/brazil-time'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import { useTenantPrintPrefs } from '@/contexts/TenantPrintPrefsContext'

type Props = {
  open: boolean
  onClose: () => void
}

export function DayClosingModal({ open, onClose }: Props) {
  const printPrefs = useTenantPrintPrefs()
  const [date, setDate] = useState(() => brazilTodayYmd())
  const [data, setData] = useState<DayClosingPayload | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (open) setDate(brazilTodayYmd())
  }, [open])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/reports/day-closing?date=${encodeURIComponent(date)}`, {
        cache: 'no-store',
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Erro ao carregar fechamento')
      setData(json as DayClosingPayload)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao carregar fechamento')
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [date])

  useEffect(() => {
    if (!open) return
    void load()
  }, [open, load])

  const handlePrintOrPdf = async () => {
    if (!data) return
    const paperWidth = printPrefs.thermalPaperWidth === 58 ? 58 : 80

    if (await isPrintAssistantHandlingJobs(printPrefs.printAssistantEnabled)) {
      const { ok } = await enqueuePrintAssistantJob({
        jobType: 'day_closing',
        closingDate: date,
      })
      if (!ok) {
        toast.error('Assistente indisponível. Verifique se está conectado no Windows.')
        return
      }
      toast.success('Fechamento enviado para impressão no Assistente Windows.')
      return
    }

    const opened = openDayClosingPrintWindow(data, paperWidth)
    if (!opened) {
      toast.error('Permita pop-ups para imprimir na impressora térmica.')
      return
    }
    toast.message(
      `Confirme papel ${paperWidth}mm na impressora. Para PDF, use "Salvar como PDF" no diálogo.`
    )
  }

  const handleXlsx = async () => {
    try {
      const params = new URLSearchParams({
        type: 'sales',
        format: 'xlsx',
        period: 'custom',
        startDate: date,
        endDate: date,
      })
      const response = await fetch(`/api/reports/generate?${params.toString()}`)
      if (!response.ok) throw new Error('Falha ao gerar planilha')
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `fechamento-vendas-${date}.xlsx`
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)
      toast.success('Planilha Excel baixada.')
    } catch {
      toast.error('Erro ao baixar Excel.')
    }
  }

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center bg-black/50 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="day-closing-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className="flex max-h-[100dvh] sm:max-h-[92vh] w-full max-w-4xl flex-col rounded-t-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-900 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-gray-200 px-4 py-3 dark:border-gray-700">
          <div>
            <h2 id="day-closing-title" className="text-lg font-bold text-gray-900 dark:text-white">
              Fechamento do dia
            </h2>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              Resumo e vendas detalhadas (fuso Brasília). A impressão usa o papel configurado em
              Configurações → Impressão ({printPrefs.thermalPaperWidth === 58 ? '58' : '80'} mm).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-2 dark:border-gray-800">
          <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
            <Calendar className="h-4 w-4" />
            <span className="sr-only">Data</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-md border border-gray-300 bg-white px-2 py-1 text-sm dark:border-gray-600 dark:bg-gray-800"
            />
          </label>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:hover:bg-gray-800"
          >
            Atualizar
          </button>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintOrPdf}
              disabled={!data || loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir térmica
            </button>
            <button
              type="button"
              onClick={() => void handleXlsx()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:hover:bg-gray-700"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Excel
            </button>
            <Link
              href="/reports"
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
              onClick={onClose}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Relatórios avançados
            </Link>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {loading && !data ? (
            <div className="flex items-center justify-center gap-2 py-16 text-gray-500">
              <Loader2 className="h-6 w-6 animate-spin" />
              Carregando fechamento…
            </div>
          ) : data ? (
            <div className="space-y-6 pb-6">
              <div className="text-xs text-gray-500 dark:text-gray-400">
                <strong className="text-gray-800 dark:text-gray-200">{data.tenantName}</strong>
                {' · '}
                Gerado em {data.generatedAtLabel}
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800/50">
                  <p className="text-[10px] font-semibold uppercase text-gray-500">Pedidos</p>
                  <p className="text-xl font-bold text-gray-900 dark:text-white">{data.summary.ordersCount}</p>
                </div>
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800/50">
                  <p className="text-[10px] font-semibold uppercase text-gray-500">Faturamento</p>
                  <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(data.summary.totalSum)}
                  </p>
                </div>
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800/50">
                  <p className="text-[10px] font-semibold uppercase text-gray-500">Cancelados</p>
                  <p className="text-xl font-bold text-gray-900 dark:text-white">
                    {data.summary.ordersCancelledCount}
                  </p>
                </div>
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800/50">
                  <p className="text-[10px] font-semibold uppercase text-gray-500">Subtotal</p>
                  <p className="text-sm font-semibold">{formatCurrency(data.summary.subtotalSum)}</p>
                </div>
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800/50">
                  <p className="text-[10px] font-semibold uppercase text-gray-500">Entregas</p>
                  <p className="text-sm font-semibold">{formatCurrency(data.summary.deliveryFeeSum)}</p>
                </div>
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800/50">
                  <p className="text-[10px] font-semibold uppercase text-gray-500">Descontos</p>
                  <p className="text-sm font-semibold">{formatCurrency(data.summary.discountSum)}</p>
                </div>
                {data.comandasSummary ? (
                  <>
                    <div className="col-span-2 rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-900/40 dark:bg-amber-900/20 sm:col-span-2">
                      <p className="text-[10px] font-semibold uppercase text-amber-800 dark:text-amber-200">
                        Presencial (comandas fechadas)
                      </p>
                      <p className="text-sm font-bold text-amber-900 dark:text-amber-100">
                        {data.comandasSummary.count} comanda(s) · {formatCurrency(data.comandasSummary.total)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 dark:border-blue-900/40 dark:bg-blue-900/20">
                      <p className="text-[10px] font-semibold uppercase text-blue-800 dark:text-blue-200">
                        Total do dia (online + presencial)
                      </p>
                      <p className="text-sm font-bold text-blue-900 dark:text-blue-100">
                        {formatCurrency(data.summary.totalSum + data.comandasSummary.total)}
                      </p>
                    </div>
                  </>
                ) : null}
              </div>

              <section>
                <h3 className="mb-2 text-sm font-bold text-gray-800 dark:text-gray-200">Por forma de pagamento</h3>
                <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-100 dark:bg-gray-800">
                      <tr>
                        <th className="px-3 py-2">Forma</th>
                        <th className="px-3 py-2">Qtd</th>
                        <th className="px-3 py-2">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.summary.byPaymentMethod.map((r) => (
                        <tr key={r.key} className="border-t border-gray-100 dark:border-gray-800">
                          <td className="px-3 py-2">{r.label}</td>
                          <td className="px-3 py-2">{r.count}</td>
                          <td className="px-3 py-2 font-medium">{formatCurrency(r.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section>
                <h3 className="mb-2 text-sm font-bold text-gray-800 dark:text-gray-200">Por tipo de pedido</h3>
                <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-100 dark:bg-gray-800">
                      <tr>
                        <th className="px-3 py-2">Tipo</th>
                        <th className="px-3 py-2">Qtd</th>
                        <th className="px-3 py-2">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.summary.byOrderType.map((r) => (
                        <tr key={r.key} className="border-t border-gray-100 dark:border-gray-800">
                          <td className="px-3 py-2">{r.label}</td>
                          <td className="px-3 py-2">{r.count}</td>
                          <td className="px-3 py-2 font-medium">{formatCurrency(r.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section>
                <h3 className="mb-2 text-sm font-bold text-gray-800 dark:text-gray-200">Produtos (consolidado)</h3>
                <div className="max-h-48 overflow-y-auto rounded-lg border border-gray-200 dark:border-gray-700">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-gray-100 dark:bg-gray-800">
                      <tr>
                        <th className="px-3 py-2">Produto</th>
                        <th className="px-3 py-2">Qtd</th>
                        <th className="px-3 py-2">Receita</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.productTotals.map((p) => (
                        <tr key={p.name} className="border-t border-gray-100 dark:border-gray-800">
                          <td className="px-3 py-2">{p.name}</td>
                          <td className="px-3 py-2">{p.quantity}</td>
                          <td className="px-3 py-2">{formatCurrency(p.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section>
                <h3 className="mb-2 text-sm font-bold text-gray-800 dark:text-gray-200">
                  Pedidos do dia ({data.orders.length})
                </h3>
                <div className="space-y-2">
                  {data.orders.map((o) => (
                    <details
                      key={o.id}
                      className="rounded-lg border border-gray-200 bg-[#f8fafc] dark:border-gray-700 dark:bg-gray-800/40"
                    >
                      <summary className="cursor-pointer list-none px-3 py-2 text-xs font-semibold text-gray-900 dark:text-white">
                        <span className="mr-2">#{o.orderNumber}</span>
                        <span className="font-normal text-gray-600 dark:text-gray-400">
                          {formatDateTime(o.createdAt)} · {o.typeLabel} · {formatCurrency(o.total)}
                        </span>
                      </summary>
                      <div className="border-t border-gray-200 px-3 py-2 text-xs dark:border-gray-700">
                        <p className="text-gray-600 dark:text-gray-300">
                          {o.customerName}
                          {o.customerPhone ? ` · ${o.customerPhone}` : ''}
                        </p>
                        <p className="text-gray-500">
                          {o.statusLabel} · {o.paymentSummaryLine}
                        </p>
                        {o.deliveryAddress ? (
                          <p className="mt-1 text-gray-600 dark:text-gray-400">{o.deliveryAddress}</p>
                        ) : null}
                        {o.notes ? (
                          <p className="mt-1 text-amber-700 dark:text-amber-300">Obs.: {o.notes}</p>
                        ) : null}
                        <ul className="mt-2 space-y-1 border-t border-gray-200 pt-2 dark:border-gray-600">
                          {o.items.map((i, idx) => (
                            <li key={idx}>
                              <span className="font-medium">
                                {i.quantity}x {i.productName}
                              </span>
                              {' — '}
                              {formatCurrency(i.totalPrice)}
                              {[...i.variants, ...i.extras].length > 0 ? (
                                <span className="text-gray-500">
                                  {' '}
                                  ({[...i.variants, ...i.extras].join(', ')})
                                </span>
                              ) : null}
                              {i.notes ? <span className="text-gray-500"> — {i.notes}</span> : null}
                            </li>
                          ))}
                        </ul>
                        <p className="mt-2 text-[11px] text-gray-500">
                          Subtotal {formatCurrency(o.subtotal)} · Entrega {formatCurrency(o.deliveryFee)} · Desc.{' '}
                          {formatCurrency(o.discount)}
                        </p>
                      </div>
                    </details>
                  ))}
                </div>
              </section>

              {data.cancelledOrders.length > 0 ? (
                <section>
                  <h3 className="mb-2 text-sm font-bold text-red-700 dark:text-red-400">
                    Cancelados ({data.cancelledOrders.length})
                  </h3>
                  <div className="space-y-2">
                    {data.cancelledOrders.map((o) => (
                      <div
                        key={o.id}
                        className="rounded-lg border border-red-200 bg-red-50/50 px-3 py-2 text-xs dark:border-red-900/50 dark:bg-red-900/10"
                      >
                        #{o.orderNumber} · {formatDateTime(o.createdAt)} · {o.customerName} ·{' '}
                        {formatCurrency(o.total)}
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {data.comandas.length > 0 ? (
                <section>
                  <h3 className="mb-2 text-sm font-bold text-gray-800 dark:text-gray-200">
                    Comandas fechadas ({data.comandas.length})
                  </h3>
                  <div className="space-y-2">
                    {data.comandas.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs dark:border-gray-700 dark:bg-gray-800/50"
                      >
                        <p className="font-semibold">
                          {c.mesaName}
                          {c.closedAt ? ` · ${formatDateTime(c.closedAt)}` : ''}
                        </p>
                        <p className="text-gray-600 dark:text-gray-400">{c.items.join('; ')}</p>
                        <p className="mt-1 font-medium">
                          Total {formatCurrency(c.total)}
                          {c.paymentMethod ? ` · ${paymentMethodLabel(c.paymentMethod)}` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}
            </div>
          ) : (
            <p className="py-12 text-center text-sm text-gray-500">Não foi possível carregar os dados.</p>
          )}
        </div>
      </div>
    </div>
  )
}
