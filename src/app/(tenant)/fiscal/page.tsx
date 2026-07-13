'use client'

import { useEffect, useState } from 'react'
import { FileText, Loader2, RefreshCw, Save, Send, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { formatCurrency } from '@/lib/utils/format'

type FiscalOrder = {
  id: string
  orderNumber: string
  status: string
  orderSource: string
  customerName: string | null
  customerPhone: string | null
  total: number
  createdAt: string
  deliveredAt: string | null
  latestExport: {
    id: string
    status: string
    error: string | null
    sentAt: string | null
    createdAt: string
  } | null
}

type FiscalResponse = {
  settings: {
    enabled: boolean
    endpointUrl: string
    apiTokenConfigured: boolean
    apiTokenMasked: string | null
    storeId: string
    autoSendOnDelivered: boolean
  }
  stats: { sent: number; failed: number; pending: number }
  orders: FiscalOrder[]
}

const STATUS_LABELS: Record<string, string> = {
  DELIVERED: 'Entregue',
  CANCELLED: 'Cancelado',
}

const EXPORT_LABELS: Record<string, string> = {
  SENT: 'Enviado',
  FAILED: 'Falhou',
  PENDING: 'Pendente',
}

export default function FiscalPage() {
  const [data, setData] = useState<FiscalResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [sendingId, setSendingId] = useState<string | null>(null)
  const [form, setForm] = useState({
    enabled: false,
    endpointUrl: '',
    apiToken: '',
    clearApiToken: false,
    storeId: '',
    autoSendOnDelivered: false,
  })

  async function load() {
    setLoading(true)
    try {
      const res = await fetch('/api/tenant/fiscal/consumer', { cache: 'no-store' })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'Erro ao carregar central fiscal.')
      setData(json)
      setForm((prev) => ({
        ...prev,
        enabled: Boolean(json.settings.enabled),
        endpointUrl: String(json.settings.endpointUrl || ''),
        apiToken: '',
        clearApiToken: false,
        storeId: String(json.settings.storeId || ''),
        autoSendOnDelivered: Boolean(json.settings.autoSendOnDelivered),
      }))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar central fiscal.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  async function saveSettings() {
    setSaving(true)
    try {
      const res = await fetch('/api/tenant/fiscal/consumer', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'Erro ao salvar integração.')
      toast.success('Configuração fiscal salva.')
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar integração.')
    } finally {
      setSaving(false)
    }
  }

  async function sendOrder(orderId: string, force = false) {
    setSendingId(orderId)
    try {
      const res = await fetch('/api/tenant/fiscal/consumer/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, force }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'Erro ao enviar pedido.')
      toast.success('Pedido enviado para o Consumer/conector fiscal.')
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao enviar pedido.')
    } finally {
      setSendingId(null)
    }
  }

  return (
    <div className="w-full space-y-6">
      <div className="mobile-title-padding">
        <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 dark:text-white">
          Central Fiscal
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-gray-600 dark:text-gray-400">
          Exporte vendas e envie pedidos para o Consumer ou conector fiscal responsável pela emissão da nota.
        </p>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
          Carregando central fiscal...
        </div>
      ) : (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
            <div className="mb-5 flex items-start gap-3">
              <div className="rounded-xl bg-blue-100 p-2 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Integração Consumer Fiscal</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Informe a URL do Consumer, n8n ou endpoint fornecido pelo suporte técnico. O iDelivery envia um JSON
                  fiscal com cliente, itens, pagamento e valores do pedido.
                </p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">
                  URL do Consumer/conector
                </label>
                <input
                  type="url"
                  value={form.endpointUrl}
                  onChange={(e) => setForm((prev) => ({ ...prev, endpointUrl: e.target.value }))}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">
                  Store ID no Consumer
                </label>
                <input
                  type="text"
                  value={form.storeId}
                  onChange={(e) => setForm((prev) => ({ ...prev, storeId: e.target.value }))}
                  placeholder="Opcional"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">
                  Token/Bearer
                </label>
                <input
                  type="password"
                  value={form.apiToken}
                  onChange={(e) => setForm((prev) => ({ ...prev, apiToken: e.target.value }))}
                  placeholder={data?.settings.apiTokenConfigured ? data.settings.apiTokenMasked || '••••••••' : 'Opcional'}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-3 border-t border-slate-200 pt-4 dark:border-slate-800 sm:flex-row sm:items-center">
              <label className="flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm((prev) => ({ ...prev, enabled: e.target.checked }))}
                />
                Integração ativa
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={form.autoSendOnDelivered}
                  onChange={(e) => setForm((prev) => ({ ...prev, autoSendOnDelivered: e.target.checked }))}
                />
                Enviar automaticamente ao marcar como entregue
              </label>
              {data?.settings.apiTokenConfigured && (
                <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={form.clearApiToken}
                    onChange={(e) => setForm((prev) => ({ ...prev, clearApiToken: e.target.checked }))}
                  />
                  Remover token salvo
                </label>
              )}
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <Button onClick={saveSettings} disabled={saving}>
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                Salvar integração
              </Button>
              <Button variant="outline" onClick={load}>
                <RefreshCw className="mr-2 h-4 w-4" />
                Atualizar
              </Button>
            </div>
          </section>

          <section className="grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs uppercase tracking-wide text-slate-500">Enviados</p>
              <p className="mt-1 text-2xl font-black text-emerald-600 dark:text-emerald-300">{data?.stats.sent || 0}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs uppercase tracking-wide text-slate-500">Falhas</p>
              <p className="mt-1 text-2xl font-black text-red-600 dark:text-red-300">{data?.stats.failed || 0}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs uppercase tracking-wide text-slate-500">Pendentes</p>
              <p className="mt-1 text-2xl font-black text-amber-600 dark:text-amber-300">{data?.stats.pending || 0}</p>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 p-5 dark:border-slate-800">
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
                <FileText className="h-5 w-5" />
                Pedidos para nota fiscal
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Envie pedidos entregues para emissão fiscal no Consumer. Pedidos cancelados aparecem apenas para auditoria.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-800">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-950/50">
                  <tr>
                    <th className="px-5 py-3">Pedido</th>
                    <th className="px-5 py-3">Cliente</th>
                    <th className="px-5 py-3">Total</th>
                    <th className="px-5 py-3">Status fiscal</th>
                    <th className="px-5 py-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(data?.orders || []).map((order) => {
                    const fiscal = order.latestExport
                    const canSend = order.status === 'DELIVERED'
                    return (
                      <tr key={order.id}>
                        <td className="px-5 py-4">
                          <p className="font-semibold text-slate-900 dark:text-white">#{order.orderNumber}</p>
                          <p className="text-xs text-slate-500">
                            {STATUS_LABELS[order.status] || order.status} · {order.orderSource}
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <p className="text-slate-900 dark:text-white">{order.customerName || 'Cliente'}</p>
                          <p className="text-xs text-slate-500">{order.customerPhone || 'Sem telefone'}</p>
                        </td>
                        <td className="px-5 py-4 font-semibold text-slate-900 dark:text-white">
                          {formatCurrency(order.total)}
                        </td>
                        <td className="px-5 py-4">
                          {fiscal ? (
                            <div>
                              <span
                                className={`rounded-full px-2 py-1 text-xs font-semibold ${
                                  fiscal.status === 'SENT'
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                                    : fiscal.status === 'FAILED'
                                      ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300'
                                      : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                                }`}
                              >
                                {EXPORT_LABELS[fiscal.status] || fiscal.status}
                              </span>
                              {fiscal.error && <p className="mt-1 max-w-xs truncate text-xs text-red-500">{fiscal.error}</p>}
                            </div>
                          ) : (
                            <span className="text-slate-400">Não enviado</span>
                          )}
                        </td>
                        <td className="px-5 py-4 text-right">
                          <Button
                            size="sm"
                            variant={fiscal?.status === 'SENT' ? 'outline' : 'default'}
                            disabled={!canSend || sendingId === order.id}
                            onClick={() => sendOrder(order.id, fiscal?.status === 'SENT')}
                          >
                            {sendingId === order.id ? (
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            ) : (
                              <Send className="mr-2 h-4 w-4" />
                            )}
                            {fiscal?.status === 'SENT' ? 'Reenviar' : 'Enviar'}
                          </Button>
                        </td>
                      </tr>
                    )
                  })}
                  {(!data?.orders || data.orders.length === 0) && (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                        Nenhum pedido entregue ou cancelado encontrado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
