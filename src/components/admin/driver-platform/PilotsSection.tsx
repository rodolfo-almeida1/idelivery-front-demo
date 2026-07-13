'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Bike, Search, Check, X, Trash2, ChevronLeft, ChevronRight,
  Phone, Car, Clock, Package, Bell, CheckSquare, Square,
} from 'lucide-react'

type Pilot = {
  id: string
  name: string
  phone: string
  vehicleType: string | null
  vehiclePlate: string | null
  status: string
  isPoolApproved: boolean
  createdAt: string
  totalDeliveries: number
  lastDeliveries: {
    id: string
    acceptedAt: string | null
    order: { total: number; deliveryFee: number }
    tenant: { name: string; storeCity: string | null }
  }[]
}

const STATUS_PILL: Record<string, string> = {
  available: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  delivering: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  offline: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
}
const STATUS_LABEL: Record<string, string> = {
  available: 'Disponível',
  delivering: 'Em entrega',
  offline: 'Offline',
}

function PilotRow({ pilot, onApprove, onReject, onDelete, onSelect, selected, onToggleSelect }: {
  pilot: Pilot
  onApprove: (id: string) => void
  onReject: (id: string) => void
  onDelete: (id: string) => void
  onSelect: (pilot: Pilot) => void
  selected: boolean
  onToggleSelect: (id: string) => void
}) {
  return (
    <tr
      className={`border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors ${selected ? 'bg-orange-50 dark:bg-orange-950/20' : ''}`}
      onClick={() => onSelect(pilot)}
    >
      <td className="px-3 py-3" onClick={(e) => { e.stopPropagation(); onToggleSelect(pilot.id) }}>
        {selected
          ? <CheckSquare className="h-4 w-4 text-orange-500" />
          : <Square className="h-4 w-4 text-slate-300 dark:text-slate-600" />}
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-orange-100 dark:bg-orange-950 flex items-center justify-center text-orange-600 text-xs font-bold shrink-0">
            {pilot.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{pilot.name}</p>
            <p className="text-xs text-slate-400 flex items-center gap-1"><Phone className="h-3 w-3" />{pilot.phone}</p>
          </div>
        </div>
      </td>
      <td className="px-4 py-3 hidden sm:table-cell">
        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_PILL[pilot.status] ?? STATUS_PILL.offline}`}>
          {STATUS_LABEL[pilot.status] ?? pilot.status}
        </span>
      </td>
      <td className="px-4 py-3 hidden md:table-cell text-sm text-slate-600 dark:text-slate-300">
        {pilot.vehicleType ?? '—'}
      </td>
      <td className="px-4 py-3 hidden lg:table-cell text-sm text-slate-600 dark:text-slate-300 text-center">
        {pilot.totalDeliveries}
      </td>
      <td className="px-4 py-3">
        {pilot.isPoolApproved ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 bg-emerald-50 dark:bg-emerald-950 dark:text-emerald-400 px-2 py-0.5 rounded-full">
            <Check className="h-3 w-3" /> Aprovado
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 bg-amber-50 dark:bg-amber-950 dark:text-amber-400 px-2 py-0.5 rounded-full">
            <Clock className="h-3 w-3" /> Pendente
          </span>
        )}
      </td>
      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-1">
          {!pilot.isPoolApproved && (
            <button
              onClick={() => onApprove(pilot.id)}
              className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:hover:bg-emerald-900 transition-colors"
              title="Aprovar"
            >
              <Check className="h-3.5 w-3.5" />
            </button>
          )}
          {pilot.isPoolApproved && (
            <button
              onClick={() => onReject(pilot.id)}
              className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-600 dark:bg-amber-950 dark:hover:bg-amber-900 transition-colors"
              title="Suspender"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            onClick={() => onDelete(pilot.id)}
            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950 dark:hover:bg-rose-900 transition-colors"
            title="Remover"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </td>
    </tr>
  )
}

function PilotDetail({ pilot, onClose }: { pilot: Pilot; onClose: () => void }) {
  const totalFees = pilot.lastDeliveries.reduce((s, d) => s + (d.order.deliveryFee ?? 0), 0)
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-orange-100 dark:bg-orange-950 flex items-center justify-center text-orange-600 font-bold">
              {pilot.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <p className="font-semibold text-slate-800 dark:text-slate-100">{pilot.name}</p>
              <p className="text-xs text-slate-400">{pilot.phone}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3 text-center">
              <p className="text-xl font-bold text-slate-800 dark:text-slate-100">{pilot.totalDeliveries}</p>
              <p className="text-xs text-slate-500 mt-0.5">Entregas</p>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3 text-center">
              <p className="text-xl font-bold text-slate-800 dark:text-slate-100">R$ {totalFees.toFixed(2)}</p>
              <p className="text-xs text-slate-500 mt-0.5">Taxas recebidas</p>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3 text-center">
              <p className={`text-sm font-bold mt-1 ${pilot.isPoolApproved ? 'text-emerald-600' : 'text-amber-600'}`}>
                {pilot.isPoolApproved ? 'Aprovado' : 'Pendente'}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">Status</p>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Veículo</p>
            <div className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
              <Car className="h-4 w-4 text-slate-400" />
              {pilot.vehicleType ?? 'Não informado'} {pilot.vehiclePlate ? `· ${pilot.vehiclePlate}` : ''}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Últimas entregas</p>
            <div className="space-y-2">
              {pilot.lastDeliveries.length === 0 && <p className="text-xs text-slate-400">Nenhuma entrega ainda.</p>}
              {pilot.lastDeliveries.map((d) => (
                <div key={d.id} className="flex items-center justify-between bg-slate-50 dark:bg-slate-800 rounded-xl px-3 py-2.5 text-xs">
                  <div>
                    <p className="font-medium text-slate-700 dark:text-slate-300">{d.tenant.name}</p>
                    <p className="text-slate-400">{d.tenant.storeCity}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-emerald-600">R$ {(d.order.deliveryFee ?? 0).toFixed(2)}</p>
                    {d.acceptedAt && (
                      <p className="text-slate-400">{new Date(d.acceptedAt).toLocaleDateString('pt-BR')}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// Modal de push manual
function PushModal({ pilotId, pilotName, onClose }: { pilotId: string | null; pilotName: string; onClose: () => void }) {
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<string | null>(null)

  const send = async () => {
    if (!title || !message) return
    setSending(true)
    const res = await fetch('/api/admin/driver-platform/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, message, pilotId }),
    })
    const d = await res.json()
    setSending(false)
    setResult(d.sent != null ? `Enviado para ${d.sent} de ${d.total} piloto(s).` : (d.error ?? 'Erro.'))
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <p className="font-semibold text-slate-800 dark:text-slate-100">
            {pilotId ? `Enviar push para ${pilotName}` : 'Enviar push para todos os pilotos'}
          </p>
          <button onClick={onClose}><X className="h-4 w-4 text-slate-400" /></button>
        </div>
        {result ? (
          <div className="bg-emerald-50 dark:bg-emerald-950 rounded-xl p-4 text-sm text-emerald-700 dark:text-emerald-300">{result}</div>
        ) : (
          <>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título da notificação"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:border-orange-400" />
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} placeholder="Mensagem…"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:border-orange-400 resize-none" />
            <div className="flex gap-2 justify-end">
              <button onClick={onClose} className="px-4 py-2 rounded-xl text-sm text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800">Cancelar</button>
              <button onClick={() => void send()} disabled={sending || !title || !message}
                className="px-4 py-2 rounded-xl bg-orange-500 text-white text-sm font-medium hover:bg-orange-600 disabled:opacity-50 transition-colors">
                {sending ? 'Enviando…' : 'Enviar'}
              </button>
            </div>
          </>
        )}
        {result && (
          <button onClick={onClose} className="w-full py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition-colors">Fechar</button>
        )}
      </div>
    </div>
  )
}

export function PilotsSection() {
  const [pilots, setPilots] = useState<Pilot[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Pilot | null>(null)
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set())
  const [pushTarget, setPushTarget] = useState<{ id: string | null; name: string } | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const params = new URLSearchParams({ q: search, status, page: String(page) })
    const res = await fetch(`/api/admin/driver-platform/pilots?${params}`)
    const data = await res.json()
    setPilots(data.pilots ?? [])
    setTotal(data.total ?? 0)
    setPages(data.pages ?? 1)
    setLoading(false)
  }, [search, status, page])

  useEffect(() => { void load() }, [load])
  useEffect(() => { setCheckedIds(new Set()) }, [pilots])

  const patch = async (id: string, isPoolApproved: boolean) => {
    await fetch(`/api/admin/driver-platform/pilots/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isPoolApproved }),
    })
    void load()
  }

  const remove = async (id: string) => {
    if (!confirm('Remover piloto permanentemente?')) return
    await fetch(`/api/admin/driver-platform/pilots/${id}`, { method: 'DELETE' })
    void load()
  }

  const bulkApprove = async (approve: boolean) => {
    if (checkedIds.size === 0) return
    await fetch('/api/admin/driver-platform/pilots/bulk-approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: [...checkedIds], approve }),
    })
    setCheckedIds(new Set())
    void load()
  }

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const allChecked = pilots.length > 0 && pilots.every((p) => checkedIds.has(p.id))

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100">Pilotos</h1>
          <p className="text-sm text-slate-500 mt-0.5">{total} cadastrado{total !== 1 ? 's' : ''} na rede</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => setPushTarget({ id: null, name: 'todos' })}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50"
          >
            <Bell className="h-3.5 w-3.5" /> Push geral
          </button>
          {(['all', 'pending', 'approved', 'online'] as const).map((s) => (
            <button
              key={s}
              onClick={() => { setStatus(s); setPage(1) }}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                status === s
                  ? 'bg-orange-500 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
              }`}
            >
              {{ all: 'Todos', pending: 'Pendentes', approved: 'Aprovados', online: 'Online' }[s]}
            </button>
          ))}
        </div>
      </div>

      {/* Batch actions bar */}
      {checkedIds.size > 0 && (
        <div className="flex items-center gap-3 px-4 py-3 bg-orange-50 dark:bg-orange-950/30 rounded-2xl border border-orange-200 dark:border-orange-800">
          <p className="text-sm font-medium text-orange-700 dark:text-orange-300 flex-1">{checkedIds.size} selecionado(s)</p>
          <button onClick={() => void bulkApprove(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 text-white text-xs font-medium hover:bg-emerald-600 transition-colors">
            <Check className="h-3.5 w-3.5" /> Aprovar todos
          </button>
          <button onClick={() => void bulkApprove(false)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-medium hover:bg-amber-600 transition-colors">
            <X className="h-3.5 w-3.5" /> Suspender todos
          </button>
          <button onClick={() => setCheckedIds(new Set())} className="p-1.5 text-slate-400 hover:text-slate-600">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input
          type="text"
          placeholder="Buscar por nome ou telefone…"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1) }}
          className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-400"
        />
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                <th className="px-3 py-3 w-8">
                  <button onClick={() => {
                    if (allChecked) setCheckedIds(new Set())
                    else setCheckedIds(new Set(pilots.map((p) => p.id)))
                  }}>
                    {allChecked
                      ? <CheckSquare className="h-4 w-4 text-orange-500" />
                      : <Square className="h-4 w-4 text-slate-300 dark:text-slate-600" />}
                  </button>
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Piloto</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider hidden sm:table-cell">Status</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider hidden md:table-cell">Veículo</th>
                <th className="px-4 py-3 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider hidden lg:table-cell">Entregas</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Aprovação</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="border-b border-slate-100 dark:border-slate-800">
                      <td colSpan={7} className="px-4 py-4">
                        <div className="h-4 bg-slate-100 dark:bg-slate-800 rounded animate-pulse w-3/4" />
                      </td>
                    </tr>
                  ))
                : pilots.map((p) => (
                    <PilotRow
                      key={p.id}
                      pilot={p}
                      onApprove={(id) => void patch(id, true)}
                      onReject={(id) => void patch(id, false)}
                      onDelete={(id) => void remove(id)}
                      onSelect={setSelected}
                      selected={checkedIds.has(p.id)}
                      onToggleSelect={toggleCheck}
                    />
                  ))}
              {!loading && pilots.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-sm text-slate-400">
                    Nenhum piloto encontrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs text-slate-400">Página {page} de {pages}</p>
            <div className="flex gap-1">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                onClick={() => setPage((p) => Math.min(pages, p + 1))}
                disabled={page === pages}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {selected && <PilotDetail pilot={selected} onClose={() => setSelected(null)} />}
      {pushTarget && <PushModal pilotId={pushTarget.id} pilotName={pushTarget.name} onClose={() => setPushTarget(null)} />}
    </div>
  )
}
