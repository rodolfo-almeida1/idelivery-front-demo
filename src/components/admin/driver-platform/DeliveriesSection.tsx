'use client'

import { useCallback, useEffect, useState } from 'react'
import { Search, ChevronLeft, ChevronRight, Package, CheckCircle2, Clock, XCircle, UserCheck, X } from 'lucide-react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'

type PilotOption = { id: string; name: string; phone: string }

function ForceAssignModal({ offerId, onClose, onDone }: { offerId: string; onClose: () => void; onDone: () => void }) {
  const [pilots, setPilots] = useState<PilotOption[]>([])
  const [pilotId, setPilotId] = useState('')
  const [sending, setSending] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/admin/driver-platform/pilots?status=online&page=1')
      .then((r) => r.json())
      .then((d) => setPilots(d.pilots ?? []))
      .catch(() => {})
  }, [])

  const assign = async () => {
    if (!pilotId) return
    setSending(true)
    const res = await fetch('/api/admin/driver-platform/assign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ offerId, pilotId }),
    })
    const d = await res.json()
    setSending(false)
    if (d.ok) {
      setMsg(`Atribuído a ${d.pilotName} com sucesso.`)
      setTimeout(() => { onDone(); onClose() }, 1500)
    } else {
      setMsg(d.error ?? 'Erro ao atribuir.')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <p className="font-semibold text-slate-800 dark:text-slate-100">Forçar atribuição</p>
          <button onClick={onClose}><X className="h-4 w-4 text-slate-400" /></button>
        </div>
        {msg ? (
          <p className="text-sm text-emerald-600">{msg}</p>
        ) : (
          <>
            <p className="text-xs text-slate-500">Selecione um piloto online para atribuir esta entrega:</p>
            {pilots.length === 0 ? (
              <p className="text-xs text-slate-400">Nenhum piloto online com GPS.</p>
            ) : (
              <select value={pilotId} onChange={(e) => setPilotId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:border-orange-400">
                <option value="">Selecionar piloto…</option>
                {pilots.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} · {p.phone}</option>
                ))}
              </select>
            )}
            <div className="flex gap-2 justify-end">
              <button onClick={onClose} className="px-4 py-2 rounded-xl text-sm text-slate-500 hover:bg-slate-50">Cancelar</button>
              <button onClick={() => void assign()} disabled={sending || !pilotId}
                className="px-4 py-2 rounded-xl bg-orange-500 text-white text-sm font-medium hover:bg-orange-600 disabled:opacity-50">
                {sending ? 'Atribuindo…' : 'Confirmar'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

type Offer = {
  id: string
  status: string
  createdAt: string
  acceptedAt: string | null
  acceptedBy: { name: string; phone: string; vehicleType: string | null } | null
  tenant: { name: string; storeCity: string | null; storeState: string | null }
  order: {
    orderNumber: string
    total: number
    deliveryFee: number
    deliveryAddress: string
    status: string
    createdAt: string
    customerName: string
  }
}

const STATUS_CONFIG: Record<string, { label: string; cls: string; icon: React.ReactNode }> = {
  accepted: {
    label: 'Aceita',
    cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400',
    icon: <CheckCircle2 className="h-3 w-3" />,
  },
  pending: {
    label: 'Aguardando',
    cls: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400',
    icon: <Clock className="h-3 w-3" />,
  },
  expired: {
    label: 'Expirada',
    cls: 'bg-slate-100 text-slate-500 dark:bg-slate-800',
    icon: <XCircle className="h-3 w-3" />,
  },
}

export function DeliveriesSection() {
  const [offers, setOffers] = useState<Offer[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [loading, setLoading] = useState(true)
  const [assignOffer, setAssignOffer] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const params = new URLSearchParams({ q: search, status, page: String(page) })
    if (from) params.set('from', from)
    if (to) params.set('to', to)
    const res = await fetch(`/api/admin/driver-platform/deliveries?${params}`)
    const data = await res.json()
    setOffers(data.offers ?? [])
    setTotal(data.total ?? 0)
    setPages(data.pages ?? 1)
    setLoading(false)
  }, [search, status, page, from, to])

  useEffect(() => { void load() }, [load])

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100">Entregas</h1>
        <p className="text-sm text-slate-500 mt-0.5">{total} registro{total !== 1 ? 's' : ''}</p>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar piloto, loja ou endereço…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          {(['all', 'accepted', 'pending', 'expired'] as const).map((s) => (
            <button
              key={s}
              onClick={() => { setStatus(s); setPage(1) }}
              className={`px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                status === s
                  ? 'bg-orange-500 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {{ all: 'Todos', accepted: 'Aceitas', pending: 'Aguardando', expired: 'Expiradas' }[s]}
            </button>
          ))}
        </div>
        <input
          type="date"
          value={from}
          onChange={(e) => { setFrom(e.target.value); setPage(1) }}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-orange-400"
        />
        <input
          type="date"
          value={to}
          onChange={(e) => { setTo(e.target.value); setPage(1) }}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-orange-400"
        />
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Pedido</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider hidden sm:table-cell">Loja</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider hidden md:table-cell">Piloto</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider hidden lg:table-cell">Taxa</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider hidden xl:table-cell">Data</th>
                <th className="px-4 py-3 w-24"></th>
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: 8 }).map((_, i) => (
                    <tr key={i} className="border-b border-slate-100 dark:border-slate-800">
                      <td colSpan={6} className="px-4 py-4">
                        <div className="h-4 bg-slate-100 dark:bg-slate-800 rounded animate-pulse" />
                      </td>
                    </tr>
                  ))
                : offers.map((offer) => {
                    const cfg = STATUS_CONFIG[offer.status] ?? STATUS_CONFIG.expired
                    return (
                      <tr key={offer.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="px-4 py-3">
                          <div>
                            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                              #{offer.order.orderNumber}
                            </p>
                            <p className="text-xs text-slate-400 truncate max-w-[150px]">{offer.order.deliveryAddress}</p>
                          </div>
                        </td>
                        <td className="px-4 py-3 hidden sm:table-cell">
                          <p className="text-sm text-slate-700 dark:text-slate-300">{offer.tenant.name}</p>
                          <p className="text-xs text-slate-400">{offer.tenant.storeCity}</p>
                        </td>
                        <td className="px-4 py-3 hidden md:table-cell">
                          {offer.acceptedBy ? (
                            <div>
                              <p className="text-sm text-slate-700 dark:text-slate-300">{offer.acceptedBy.name}</p>
                              <p className="text-xs text-slate-400">{offer.acceptedBy.phone}</p>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 hidden lg:table-cell text-right">
                          <span className="text-sm font-semibold text-emerald-600">
                            R$ {(offer.order.deliveryFee ?? 0).toFixed(2)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium ${cfg.cls}`}>
                            {cfg.icon} {cfg.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 hidden xl:table-cell text-xs text-slate-400">
                          {format(new Date(offer.createdAt), "dd/MM/yy HH:mm", { locale: ptBR })}
                        </td>
                        <td className="px-4 py-3">
                          {offer.status === 'pending' && (
                            <button
                              onClick={() => setAssignOffer(offer.id)}
                              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 text-xs font-medium hover:bg-orange-100 transition-colors"
                              title="Forçar atribuição"
                            >
                              <UserCheck className="h-3.5 w-3.5" /> Atribuir
                            </button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
              {!loading && offers.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-16 text-center">
                    <Package className="h-10 w-10 mx-auto mb-3 text-slate-200 dark:text-slate-700" />
                    <p className="text-sm text-slate-400">Nenhuma entrega encontrada.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {pages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs text-slate-400">Página {page} de {pages} · {total} registros</p>
            <div className="flex gap-1">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                onClick={() => setPage((p) => Math.min(pages, p + 1))}
                disabled={page === pages}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
      {assignOffer && (
        <ForceAssignModal
          offerId={assignOffer}
          onClose={() => setAssignOffer(null)}
          onDone={() => void load()}
        />
      )}
    </div>
  )
}
