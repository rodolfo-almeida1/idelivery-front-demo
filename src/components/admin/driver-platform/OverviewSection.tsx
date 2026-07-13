'use client'

import { useEffect, useState } from 'react'
import {
  Bike, Package, MapPin, CheckCircle2, Clock, XCircle,
  TrendingUp, Users, Star, AlertTriangle,
} from 'lucide-react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts'

type Stats = {
  pilots: { total: number; approved: number; pending: number; online: number }
  offers: { total: number; accepted: number; pending: number; expired: number; conversionRate: number }
  cities: { withPool: number; activeWithPool: number }
  deliveries: { today: number; last7d: number }
  chart: { date: string; total: number; aceitas: number; expiradas: number }[]
  recentActivity: {
    id: string; status: string; createdAt: string; acceptedAt: string | null
    acceptedBy: { name: string; phone: string } | null
    tenant: { name: string; storeCity: string | null }
    order: { orderNumber: string; total: number; deliveryAddress: string }
  }[]
}

function KpiCard({
  icon, label, value, sub, color,
}: { icon: React.ReactNode; label: string; value: string | number; sub?: string; color: string }) {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col gap-3 shadow-sm hover:shadow-md transition-shadow">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${color}`}>{icon}</div>
      <div>
        <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">{label}</p>
        <p className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-0.5">{value}</p>
        {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
      </div>
    </div>
  )
}

const STATUS_COLORS: Record<string, string> = {
  accepted: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400',
  expired: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
  pending: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400',
}

const STATUS_LABELS: Record<string, string> = {
  accepted: 'Aceita',
  expired: 'Expirada',
  pending: 'Aguardando',
}

const SLA_MINUTES = 10

export function OverviewSection() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [loading, setLoading] = useState(true)
  const [slaAlerts, setSlaAlerts] = useState<Stats['recentActivity']>([])
  const [notifyPendingMsg, setNotifyPendingMsg] = useState<string | null>(null)
  const [notifyLoading, setNotifyLoading] = useState(false)

  useEffect(() => {
    fetch('/api/admin/driver-platform/stats')
      .then((r) => r.json())
      .then((d: Stats) => {
        setStats(d)
        // Calcular alertas SLA: ofertas pendentes há mais de SLA_MINUTES
        const stale = (d.recentActivity ?? []).filter((a) => {
          if (a.status !== 'pending') return false
          const ageMs = Date.now() - new Date(a.createdAt).getTime()
          return ageMs > SLA_MINUTES * 60 * 1000
        })
        setSlaAlerts(stale)
      })
      .finally(() => setLoading(false))
  }, [])

  const notifyPending = async () => {
    setNotifyLoading(true)
    const res = await fetch('/api/admin/driver-platform/notify-pending', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
    const d = await res.json()
    setNotifyPendingMsg(d.message ?? (d.ok ? 'E-mail enviado.' : 'Erro ao enviar e-mail.'))
    setNotifyLoading(false)
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 h-28 animate-pulse" />
          ))}
        </div>
      </div>
    )
  }

  if (!stats) return <p className="text-slate-500">Erro ao carregar dados.</p>

  return (
    <div className="space-y-6">
      {/* SLA Alerts */}
      {slaAlerts.length > 0 && (
        <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-2xl p-4 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-rose-500 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">
              Alerta SLA — {slaAlerts.length} oferta{slaAlerts.length > 1 ? 's' : ''} sem aceite há mais de {SLA_MINUTES} min
            </p>
            <div className="mt-2 space-y-1">
              {slaAlerts.map((a) => (
                <p key={a.id} className="text-xs text-rose-600 dark:text-rose-400">
                  #{a.order.orderNumber} · {a.tenant.name} · {Math.round((Date.now() - new Date(a.createdAt).getTime()) / 60000)}min aguardando
                </p>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Pilots pending notification */}
      {stats && stats.pilots.pending > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Clock className="h-5 w-5 text-amber-500 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-amber-700 dark:text-amber-300">
                {stats.pilots.pending} piloto{stats.pilots.pending > 1 ? 's' : ''} aguardando aprovação
              </p>
              {notifyPendingMsg && (
                <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">{notifyPendingMsg}</p>
              )}
            </div>
          </div>
          <button
            onClick={() => void notifyPending()}
            disabled={notifyLoading}
            className="shrink-0 px-3 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-medium hover:bg-amber-600 disabled:opacity-50 transition-colors"
          >
            {notifyLoading ? 'Enviando…' : '📧 Notificar por e-mail'}
          </button>
        </div>
      )}

      <div>
        <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100">Visão Geral</h1>
        <p className="text-sm text-slate-500 mt-0.5">Plataforma de entregadores · rede multi-loja</p>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiCard
          icon={<Bike className="h-5 w-5 text-white" />}
          label="Pilotos na rede"
          value={stats.pilots.total}
          sub={`${stats.pilots.approved} aprovados · ${stats.pilots.pending} pendentes`}
          color="bg-orange-500"
        />
        <KpiCard
          icon={<Users className="h-5 w-5 text-white" />}
          label="Online agora"
          value={stats.pilots.online}
          sub="em turno ativo"
          color="bg-emerald-500"
        />
        <KpiCard
          icon={<MapPin className="h-5 w-5 text-white" />}
          label="Cidades com rede"
          value={stats.cities.withPool}
          sub={`${stats.cities.activeWithPool} ativas`}
          color="bg-blue-500"
        />
        <KpiCard
          icon={<Package className="h-5 w-5 text-white" />}
          label="Entregas hoje"
          value={stats.deliveries.today}
          sub={`${stats.deliveries.last7d} nos últimos 7 dias`}
          color="bg-violet-500"
        />
        <KpiCard
          icon={<TrendingUp className="h-5 w-5 text-white" />}
          label="Taxa de aceite"
          value={`${stats.offers.conversionRate}%`}
          sub={`${stats.offers.accepted} de ${stats.offers.total} ofertas`}
          color="bg-sky-500"
        />
        <KpiCard
          icon={<CheckCircle2 className="h-5 w-5 text-white" />}
          label="Ofertas aceitas"
          value={stats.offers.accepted}
          sub="total histórico"
          color="bg-teal-500"
        />
        <KpiCard
          icon={<Clock className="h-5 w-5 text-white" />}
          label="Aguardando"
          value={stats.offers.pending}
          sub="em aberto agora"
          color="bg-amber-500"
        />
        <KpiCard
          icon={<AlertTriangle className="h-5 w-5 text-white" />}
          label="Pilotos pendentes"
          value={stats.pilots.pending}
          sub="aguardando aprovação"
          color="bg-rose-500"
        />
      </div>

      {/* Chart + Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        {/* Chart */}
        <div className="xl:col-span-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-4">
            Ofertas ao longo do tempo · últimos 30 dias
          </h2>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={stats.chart} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="gAceitas" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f97316" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gTotal" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Area type="monotone" dataKey="total" name="Total" stroke="#3b82f6" fill="url(#gTotal)" strokeWidth={2} dot={false} />
              <Area type="monotone" dataKey="aceitas" name="Aceitas" stroke="#f97316" fill="url(#gAceitas)" strokeWidth={2} dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Recent Activity */}
        <div className="xl:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-4">Atividades recentes</h2>
          <div className="space-y-3 max-h-[280px] overflow-y-auto pr-1">
            {stats.recentActivity.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-8">Sem atividades recentes.</p>
            )}
            {stats.recentActivity.map((item) => (
              <div key={item.id} className="flex items-start gap-3 text-xs">
                <span className={`px-1.5 py-0.5 rounded-full font-medium shrink-0 mt-0.5 ${STATUS_COLORS[item.status] ?? 'bg-slate-100 text-slate-500'}`}>
                  {STATUS_LABELS[item.status] ?? item.status}
                </span>
                <div className="min-w-0">
                  <p className="text-slate-700 dark:text-slate-300 font-medium truncate">
                    {item.acceptedBy?.name ?? 'Sem piloto'} · {item.tenant.name}
                  </p>
                  <p className="text-slate-400 truncate">{item.order.deliveryAddress}</p>
                  <p className="text-slate-400">
                    {format(new Date(item.createdAt), "dd/MM HH:mm", { locale: ptBR })}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
