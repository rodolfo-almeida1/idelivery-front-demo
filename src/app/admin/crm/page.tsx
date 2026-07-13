'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Instagram,
  LayoutList,
  MessageSquare,
  RefreshCw,
  Search,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react'
import type { UnifiedLead } from '@/app/api/admin/crm/unified-leads/route'
import { CrmLeadCard } from '@/components/admin/CrmLeadCard'
import { CrmAutomationToolbar } from '@/components/admin/CrmAutomationToolbar'

type Owner = { id: string; name: string; email: string }
type Stats = {
  total: number
  needAction: number
  hotLeads: number
  awaitingConsultant: number
  followUpToday: number
  followUpOverdue: number
  instagramActive: number
  won: number
}
type Channel = 'ALL' | 'INSTAGRAM' | 'WHATSAPP' | 'LANDING'
type View = 'priority' | 'pipeline'

const PIPELINE_COLS: {
  key: string
  label: string
  emoji: string
  color: string
  matchFn: (l: UnifiedLead) => boolean
}[] = [
  {
    key: 'new',
    label: 'Novos',
    emoji: '🆕',
    color: 'border-blue-400',
    matchFn: (l) => l.status === 'NEW' || l.status === 'PENDING',
  },
  {
    key: 'ai',
    label: 'IA atendendo',
    emoji: '🤖',
    color: 'border-purple-400',
    matchFn: (l) =>
      l.status === 'SENT' ||
      (l.channel === 'INSTAGRAM' && l.conversationStatus === 'AI_ACTIVE'),
  },
  {
    key: 'human',
    label: 'Precisa humano',
    emoji: '👋',
    color: 'border-amber-400',
    matchFn: (l) =>
      l.handoff ||
      l.status === 'REPLIED' ||
      l.status === 'HUMAN_ASSIGNED' ||
      l.status === 'QUALIFIED' ||
      l.conversationStatus === 'HUMAN_ASSIGNED',
  },
  {
    key: 'negotiation',
    label: 'Em negociação',
    emoji: '🤝',
    color: 'border-indigo-400',
    matchFn: (l) =>
      l.status === 'CONTACTED' || l.status === 'MEETING' || l.status === 'PROPOSAL',
  },
  {
    key: 'won',
    label: 'Fechados',
    emoji: '🏆',
    color: 'border-emerald-400',
    matchFn: (l) => l.status === 'WON' || l.status === 'CLOSED',
  },
  {
    key: 'lost',
    label: 'Perdidos',
    emoji: '💤',
    color: 'border-slate-300',
    matchFn: (l) =>
      l.status === 'LOST' || l.status === 'OPTOUT' || l.status === 'FAILED',
  },
]

/* ─── Stat card ─── */
function StatCard({
  label,
  value,
  icon: Icon,
  color,
  alert,
  sub,
}: {
  label: string
  value: number
  icon: React.ElementType
  color: string
  alert?: boolean
  sub?: string
}) {
  return (
    <div
      className={`relative flex flex-col rounded-2xl border bg-white p-4 shadow-sm dark:bg-slate-900 transition-colors ${
        alert && value > 0
          ? 'border-amber-300 bg-amber-50/40 dark:border-amber-700 dark:bg-amber-900/10'
          : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      {alert && value > 0 && (
        <span className="absolute right-3 top-3">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-500" />
          </span>
        </span>
      )}
      <div className={`mb-3 inline-flex w-fit rounded-xl p-2 ${color}`}>
        <Icon className="h-4 w-4" />
      </div>
      <span className="text-2xl font-black text-slate-900 dark:text-white">{value}</span>
      <span className="mt-0.5 text-xs font-medium text-slate-500">{label}</span>
      {sub && <span className="mt-0.5 text-[10px] text-slate-400">{sub}</span>}
    </div>
  )
}

/* ─── Skeleton ─── */
function Skeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-800"
        />
      ))}
    </div>
  )
}

/* ─── Channel + tier labels ─── */
const CHANNEL_LABELS: Record<Channel, { label: string; emoji: string }> = {
  ALL: { label: 'Todos', emoji: '📋' },
  INSTAGRAM: { label: 'Instagram', emoji: '📸' },
  WHATSAPP: { label: 'WhatsApp', emoji: '💬' },
  LANDING: { label: 'Landing', emoji: '🌐' },
}

const TIER_LABELS = {
  ALL: { label: 'Todos tiers', cls: '' },
  HOT: { label: '🔥 HOT', cls: 'text-rose-700' },
  WARM: { label: '⚡ WARM', cls: 'text-amber-700' },
  COLD: { label: 'COLD', cls: 'text-slate-500' },
} as const

/* ─── Filter pill ─── */
function Pill({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
        active
          ? 'bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900'
          : 'border border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
      }`}
    >
      {children}
    </button>
  )
}

/* ─── Section heading ─── */
function SectionHeading({
  count,
  label,
  urgent,
}: {
  count: number
  label: string
  urgent?: boolean
}) {
  return (
    <div className="flex items-center gap-2">
      <span
        className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-black text-white ${
          urgent ? 'bg-amber-500' : 'bg-slate-400 dark:bg-slate-600'
        }`}
      >
        {count}
      </span>
      <h2
        className={`text-sm font-bold uppercase tracking-wide ${
          urgent ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'
        }`}
      >
        {label}
      </h2>
    </div>
  )
}

/* ─── Empty state ─── */
function Empty() {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 px-6 py-16 text-center dark:border-slate-700">
      <MessageSquare className="mb-3 h-10 w-10 text-slate-300 dark:text-slate-600" />
      <p className="text-sm font-semibold text-slate-500">Nenhum lead encontrado para este filtro.</p>
      <p className="mt-1 text-xs text-slate-400">Ajuste os filtros ou aguarde novos leads chegarem.</p>
    </div>
  )
}

/* ═══ Main page ═══ */
export default function AdminCrmPage() {
  const [leads, setLeads] = useState<UnifiedLead[]>([])
  const [stats, setStats] = useState<Stats | null>(null)
  const [owners, setOwners] = useState<Owner[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [channel, setChannel] = useState<Channel>('ALL')
  const [search, setSearch] = useState('')
  const [view, setView] = useState<View>('priority')
  const [tierFilter, setTierFilter] = useState<'ALL' | 'HOT' | 'WARM' | 'COLD'>('ALL')
  const [showOnlyAction, setShowOnlyAction] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/crm/unified-leads', { cache: 'no-store' })
      if (!res.ok) throw new Error('Falha ao carregar leads')
      const data = await res.json()
      setLeads(data.leads || [])
      setStats(data.stats || null)
      setOwners(data.owners || [])
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const isUrgent = useCallback(
    (l: UnifiedLead) =>
      l.tier === 'HOT' ||
      l.handoff ||
      (l.channel === 'WHATSAPP' && l.status === 'REPLIED') ||
      (l.channel === 'INSTAGRAM' && l.conversationStatus === 'HUMAN_ASSIGNED') ||
      (l.nextFollowUpAt && new Date(l.nextFollowUpAt) <= new Date()),
    []
  )

  const filtered = useMemo(() => {
    let list = leads
    if (channel !== 'ALL') list = list.filter((l) => l.channel === channel)
    if (tierFilter !== 'ALL') list = list.filter((l) => l.tier === tierFilter)
    if (showOnlyAction) list = list.filter(isUrgent)
    if (search.trim()) {
      const q = search.toLowerCase()
      list = list.filter(
        (l) =>
          l.name?.toLowerCase().includes(q) ||
          l.storeName?.toLowerCase().includes(q) ||
          l.phone?.includes(q) ||
          l.tenantName?.toLowerCase().includes(q)
      )
    }
    return list
  }, [leads, channel, tierFilter, showOnlyAction, search, isUrgent])

  const urgentLeads = useMemo(() => filtered.filter(isUrgent), [filtered, isUrgent])
  const restLeads = useMemo(
    () => filtered.filter((l) => !isUrgent(l)),
    [filtered, isUrgent]
  )

  return (
    <div className="space-y-6">
      {/* ─── Header ─── */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">CRM Comercial</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Central de conversão — Instagram, WhatsApp e Landing em uma só tela
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
          <Link
            href="/admin/integrations/instagram"
            className="flex items-center gap-1.5 rounded-xl border border-pink-200 px-3 py-2 text-xs font-semibold text-pink-700 transition hover:bg-pink-50 dark:border-pink-800 dark:text-pink-300 dark:hover:bg-pink-950/30"
          >
            <Instagram className="h-3.5 w-3.5" />
            Instagram
          </Link>
          <Link
            href="/admin/marketing"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Marketing
          </Link>
          <CrmAutomationToolbar />
        </div>
      </div>

      {/* ─── Error ─── */}
      {error && (
        <div className="flex items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/20 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
          <button type="button" onClick={load} className="ml-auto font-bold underline">
            Tentar novamente
          </button>
        </div>
      )}

      {/* ─── Stats grid ─── */}
      {stats && (
        <section>
          {/* Primary stats — 4 big ones */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard
              label="Ação imediata"
              value={stats.needAction}
              icon={Zap}
              color="bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300"
              alert
              sub="Leads que precisam de você agora"
            />
            <StatCard
              label="Leads quentes"
              value={stats.hotLeads}
              icon={TrendingUp}
              color="bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"
              alert
              sub="Alta intenção de compra"
            />
            <StatCard
              label="Aguarda consultor"
              value={stats.awaitingConsultant}
              icon={Users}
              color="bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300"
              alert
              sub="Handoff solicitado pela IA"
            />
            <StatCard
              label="Follow-up vencido"
              value={stats.followUpOverdue}
              icon={AlertCircle}
              color="bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"
              alert
              sub="Retorno pendente"
            />
          </div>

          {/* Secondary stats — 4 small */}
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard
              label="Follow-up hoje"
              value={stats.followUpToday}
              icon={Clock}
              color="bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300"
            />
            <StatCard
              label="Instagram ativo"
              value={stats.instagramActive}
              icon={Instagram}
              color="bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-300"
              sub="IA respondendo no Direct"
            />
            <StatCard
              label="Fechados"
              value={stats.won}
              icon={CheckCircle2}
              color="bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
            />
            <StatCard
              label="Total (60 dias)"
              value={stats.total}
              icon={MessageSquare}
              color="bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
            />
          </div>
        </section>
      )}

      {/* ─── Filter bar ─── */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3">
          {/* Search */}
          <div className="relative flex-1" style={{ minWidth: 200 }}>
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nome, loja ou telefone..."
              className="h-8 w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          {/* Channel pills */}
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'INSTAGRAM', 'WHATSAPP', 'LANDING'] as Channel[]).map((ch) => (
              <Pill key={ch} active={channel === ch} onClick={() => setChannel(ch)}>
                {CHANNEL_LABELS[ch].emoji} {CHANNEL_LABELS[ch].label}
              </Pill>
            ))}
          </div>

          {/* Tier pills */}
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'HOT', 'WARM', 'COLD'] as const).map((t) => (
              <Pill key={t} active={tierFilter === t} onClick={() => setTierFilter(t)}>
                <span className={TIER_LABELS[t].cls}>{TIER_LABELS[t].label}</span>
              </Pill>
            ))}
          </div>

          {/* Only urgent toggle */}
          <label className="ml-auto flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800">
            <input
              type="checkbox"
              checked={showOnlyAction}
              onChange={(e) => setShowOnlyAction(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-amber-500"
            />
            Só urgentes
          </label>

          {/* View toggle */}
          <div className="flex overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setView('priority')}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-colors ${
                view === 'priority'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              <Zap className="h-3 w-3" />
              Prioridade
            </button>
            <button
              type="button"
              onClick={() => setView('pipeline')}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-colors ${
                view === 'pipeline'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              <LayoutList className="h-3 w-3" />
              Pipeline
            </button>
          </div>
        </div>

        {/* Active filters summary */}
        {(channel !== 'ALL' || tierFilter !== 'ALL' || showOnlyAction || search) && (
          <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-slate-100 pt-2 dark:border-slate-800">
            <span className="text-[10px] font-semibold text-slate-400">Filtros ativos:</span>
            {channel !== 'ALL' && (
              <ActiveFilter label={`Canal: ${CHANNEL_LABELS[channel].label}`} onRemove={() => setChannel('ALL')} />
            )}
            {tierFilter !== 'ALL' && (
              <ActiveFilter label={`Tier: ${tierFilter}`} onRemove={() => setTierFilter('ALL')} />
            )}
            {showOnlyAction && (
              <ActiveFilter label="Só urgentes" onRemove={() => setShowOnlyAction(false)} />
            )}
            {search && (
              <ActiveFilter label={`Busca: "${search}"`} onRemove={() => setSearch('')} />
            )}
            <button
              type="button"
              onClick={() => { setChannel('ALL'); setTierFilter('ALL'); setShowOnlyAction(false); setSearch('') }}
              className="ml-auto text-[10px] font-semibold text-rose-500 hover:text-rose-700"
            >
              Limpar todos
            </button>
          </div>
        )}
      </section>

      {/* ─── Content ─── */}
      {loading && <Skeleton />}

      {/* Priority view */}
      {!loading && view === 'priority' && (
        <div className="space-y-8">
          {/* Urgentes */}
          {urgentLeads.length > 0 && (
            <section className="space-y-4">
              <SectionHeading count={urgentLeads.length} label="Atender agora" urgent />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {urgentLeads.map((lead) => (
                  <CrmLeadCard key={`${lead.channel}-${lead.id}`} lead={lead} owners={owners} />
                ))}
              </div>
            </section>
          )}

          {/* Restantes */}
          {restLeads.length > 0 && (
            <section className="space-y-4">
              <SectionHeading count={restLeads.length} label="Outros leads" />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {restLeads.map((lead) => (
                  <CrmLeadCard key={`${lead.channel}-${lead.id}`} lead={lead} owners={owners} />
                ))}
              </div>
            </section>
          )}

          {filtered.length === 0 && <Empty />}
        </div>
      )}

      {/* Pipeline view */}
      {!loading && view === 'pipeline' && (
        <section className="space-y-4">
          {/* Progress bar por etapa */}
          <div className="flex gap-1 rounded-xl overflow-hidden h-2">
            {PIPELINE_COLS.map((col) => {
              const count = filtered.filter(col.matchFn).length
              const pct = filtered.length > 0 ? (count / filtered.length) * 100 : 0
              return (
                <div
                  key={col.key}
                  title={`${col.label}: ${count}`}
                  className={`h-full rounded-full transition-all border-l-2 ${col.color} bg-current opacity-40`}
                  style={{ width: `${Math.max(pct, 1)}%` }}
                />
              )
            })}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {PIPELINE_COLS.map((col) => {
              const colLeads = filtered.filter(col.matchFn)
              return (
                <div
                  key={col.key}
                  className={`flex flex-col rounded-2xl border border-t-4 bg-white dark:bg-slate-900 ${col.color} border-slate-200 dark:border-slate-800`}
                >
                  {/* Column header */}
                  <div className="flex items-center justify-between px-4 pt-4 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-base">{col.emoji}</span>
                      <h3 className="text-sm font-bold text-slate-800 dark:text-white">{col.label}</h3>
                    </div>
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-[10px] font-black text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {colLeads.length}
                    </span>
                  </div>

                  {/* Cards */}
                  <div className="flex flex-col gap-3 px-3 pb-4">
                    {colLeads.slice(0, 5).map((lead) => (
                      <CrmLeadCard key={`${lead.channel}-${lead.id}`} lead={lead} owners={owners} />
                    ))}
                    {colLeads.length === 0 && (
                      <div className="rounded-xl border border-dashed border-slate-200 px-3 py-8 text-center dark:border-slate-700">
                        <p className="text-xs text-slate-400">Nenhum lead aqui</p>
                      </div>
                    )}
                    {colLeads.length > 5 && (
                      <button
                        type="button"
                        onClick={() => setView('priority')}
                        className="w-full rounded-xl border border-slate-200 py-2 text-[11px] font-semibold text-slate-500 transition hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        +{colLeads.length - 5} leads — ver lista completa
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}

/* ─── Active filter chip ─── */
function ActiveFilter({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
      {label}
      <button type="button" onClick={onRemove} className="ml-0.5 text-slate-400 hover:text-rose-500">
        ×
      </button>
    </span>
  )
}
