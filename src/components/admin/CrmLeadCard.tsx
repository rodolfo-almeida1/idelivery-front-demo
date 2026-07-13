'use client'

import { useState } from 'react'
import { Clock, ExternalLink, MessageCircle, Phone, Store } from 'lucide-react'
import type { UnifiedLead } from '@/app/api/admin/crm/unified-leads/route'
import { SalesInboxActions } from '@/components/admin/SalesInboxActions'
import { MarketingLeadActions } from '@/components/admin/MarketingLeadActions'
import { CrmInstagramActions } from '@/components/admin/CrmInstagramActions'

type OwnerOption = { id: string; name: string; email: string }

/* ─── Channel config ─── */
const CHANNEL_CONFIG: Record<
  UnifiedLead['channel'],
  { label: string; icon: string; badgeCls: string; iconBg: string }
> = {
  INSTAGRAM: {
    label: 'Instagram',
    icon: '📸',
    badgeCls: 'bg-pink-100 text-pink-700 dark:bg-pink-900/40 dark:text-pink-300',
    iconBg: 'bg-gradient-to-br from-pink-500 to-purple-600',
  },
  WHATSAPP: {
    label: 'WhatsApp',
    icon: '💬',
    badgeCls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
    iconBg: 'bg-emerald-500',
  },
  LANDING: {
    label: 'Landing',
    icon: '🌐',
    badgeCls: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300',
    iconBg: 'bg-indigo-500',
  },
}

const TIER_CONFIG: Record<string, { label: string; badgeCls: string; borderCls: string; dotCls: string }> = {
  HOT: {
    label: '🔥 HOT',
    badgeCls: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
    borderCls: 'border-l-rose-500',
    dotCls: 'bg-rose-500',
  },
  WARM: {
    label: '⚡ WARM',
    badgeCls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
    borderCls: 'border-l-amber-400',
    dotCls: 'bg-amber-400',
  },
  COLD: {
    label: 'COLD',
    badgeCls: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
    borderCls: 'border-l-slate-300 dark:border-l-slate-600',
    dotCls: 'bg-slate-400',
  },
}

function relativeTime(iso: string | null): string {
  if (!iso) return '—'
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.round(diff / 60000)
  if (mins < 2) return 'agora'
  if (mins < 60) return `${mins}min`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs}h`
  const days = Math.round(hrs / 24)
  return `${days}d`
}

function initials(name: string | null): string {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function ScoreBar({ score }: { score: number }) {
  const pct = Math.min(100, score)
  const color =
    pct >= 70 ? 'bg-rose-500' : pct >= 40 ? 'bg-amber-400' : 'bg-slate-300 dark:bg-slate-600'
  return (
    <div className="flex items-center gap-1.5">
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-[10px] font-semibold text-slate-400">{score}</span>
    </div>
  )
}

export function CrmLeadCard({ lead, owners }: { lead: UnifiedLead; owners: OwnerOption[] }) {
  const [expanded, setExpanded] = useState(false)

  const ch = CHANNEL_CONFIG[lead.channel]
  const tier = TIER_CONFIG[lead.tier] ?? TIER_CONFIG.COLD
  const displayName = lead.storeName || lead.name || 'Lead sem nome'
  const needsHuman =
    lead.handoff && lead.status !== 'WON' && lead.status !== 'OPTOUT' && lead.status !== 'CLOSED'

  const followUpOverdue =
    lead.nextFollowUpAt && new Date(lead.nextFollowUpAt) < new Date() && lead.status !== 'WON'

  return (
    <article
      className={`flex flex-col rounded-2xl border border-l-4 bg-white shadow-sm transition-shadow hover:shadow-md dark:bg-slate-900 ${
        tier.borderCls
      } ${lead.tier === 'HOT' ? 'border-rose-200 dark:border-rose-900/40' : lead.tier === 'WARM' ? 'border-amber-200 dark:border-amber-900/40' : 'border-slate-200 dark:border-slate-800'}`}
    >
      {/* Top strip — urgent alert */}
      {needsHuman && (
        <div className="flex items-center gap-1.5 rounded-t-2xl bg-amber-50 px-4 py-1.5 dark:bg-amber-900/20">
          <span className="h-1.5 w-1.5 animate-ping rounded-full bg-amber-500" />
          <span className="text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">
            Aguarda atendimento humano
          </span>
        </div>
      )}

      <div className="flex flex-col gap-3 p-4">
        {/* Header row */}
        <div className="flex items-start justify-between gap-3">
          {/* Avatar + name */}
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-black text-white ${ch.iconBg}`}
              title={ch.label}
            >
              {initials(displayName)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{displayName}</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1">
                <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${ch.badgeCls}`}>
                  {ch.label}
                </span>
                <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${tier.badgeCls}`}>
                  {tier.label}
                </span>
              </div>
            </div>
          </div>

          {/* Time + score */}
          <div className="flex shrink-0 flex-col items-end gap-1">
            <span className="text-[10px] text-slate-400">
              <Clock className="mr-0.5 inline h-2.5 w-2.5" />
              {relativeTime(lead.lastContactAt)}
            </span>
            <ScoreBar score={lead.score} />
          </div>
        </div>

        {/* Info pills */}
        <div className="flex flex-wrap gap-1.5">
          {lead.phone && (
            <a
              href={`https://wa.me/55${lead.phone.replace(/\D/g, '')}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-900/20 dark:text-emerald-400"
            >
              <Phone className="h-2.5 w-2.5" />
              {lead.phone}
              <ExternalLink className="h-2 w-2 opacity-60" />
            </a>
          )}
          {lead.tenantPlan && (
            <span className="flex items-center gap-1 rounded-lg bg-indigo-50 px-2 py-1 text-[10px] font-semibold text-indigo-600 dark:bg-indigo-900/20 dark:text-indigo-300">
              <Store className="h-2.5 w-2.5" />
              {lead.tenantPlan}
            </span>
          )}
          {lead.hasOrder && (
            <span className="rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-600 dark:bg-emerald-900/20 dark:text-emerald-400">
              ✓ 1º pedido
            </span>
          )}
          {lead.isPaidTraffic && (
            <span className="rounded-lg bg-purple-50 px-2 py-1 text-[10px] font-semibold text-purple-600 dark:bg-purple-900/20 dark:text-purple-400">
              Pago
            </span>
          )}
          {lead.assignedToUserName && (
            <span className="rounded-lg bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              👤 {lead.assignedToUserName}
            </span>
          )}
        </div>

        {/* Last message / summary bubble */}
        {(lead.lastMessage || lead.summary) && (
          <div className="relative rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-slate-800/60">
            <MessageCircle className="absolute right-2 top-2 h-3 w-3 text-slate-300 dark:text-slate-600" />
            <p className="pr-4 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300 line-clamp-3">
              {lead.lastMessage || lead.summary}
            </p>
            {lead.lastMessage && lead.summary && lead.summary !== lead.lastMessage && (
              <p className="mt-1.5 border-t border-slate-200 pt-1.5 text-[10px] italic text-slate-400 dark:border-slate-700 line-clamp-2">
                {lead.summary}
              </p>
            )}
          </div>
        )}

        {/* Next action */}
        <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 dark:border-blue-900/30 dark:bg-blue-900/10">
          <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
          <p className="text-[11px] text-blue-800 dark:text-blue-300">
            <span className="font-bold">Próximo passo:</span> {lead.nextAction}
          </p>
        </div>

        {/* Follow-up */}
        {lead.nextFollowUpAt && (
          <div
            className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-[11px] font-semibold ${
              followUpOverdue
                ? 'bg-rose-50 text-rose-700 dark:bg-rose-900/20 dark:text-rose-300'
                : 'bg-amber-50 text-amber-700 dark:bg-amber-900/20 dark:text-amber-300'
            }`}
          >
            <Clock className="h-3 w-3 shrink-0" />
            {followUpOverdue ? 'Follow-up vencido: ' : 'Follow-up: '}
            {new Date(lead.nextFollowUpAt).toLocaleDateString('pt-BR', {
              day: '2-digit',
              month: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </div>
        )}
      </div>

      {/* Actions zone */}
      <div className="border-t border-slate-100 px-4 pb-4 pt-3 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mb-2 flex w-full items-center justify-between text-[10px] font-bold uppercase tracking-wide text-slate-400 hover:text-slate-600 dark:text-slate-600 dark:hover:text-slate-300"
        >
          <span>Ações rápidas</span>
          <span>{expanded ? '▲' : '▼'}</span>
        </button>

        {expanded && (
          <div className="animate-in fade-in slide-in-from-top-1 duration-150">
            {lead.channel === 'INSTAGRAM' && (
              <CrmInstagramActions
                leadId={lead.sourceId}
                currentStatus={lead.status}
                initialNotes={lead.internalNotes}
                nextFollowUpAt={lead.nextFollowUpAt}
              />
            )}
            {lead.channel === 'WHATSAPP' && (
              <SalesInboxActions
                contactId={lead.sourceId}
                currentStatus={lead.status}
                initialNotes={lead.internalNotes}
              />
            )}
            {lead.channel === 'LANDING' && (
              <MarketingLeadActions
                leadId={lead.sourceId}
                currentStatus={lead.status}
                initialNotes={lead.internalNotes}
                assignedToUserId={lead.assignedToUserId}
                nextFollowUpAt={lead.nextFollowUpAt}
                owners={owners}
              />
            )}
          </div>
        )}

        {!expanded && (
          <div className="flex flex-wrap gap-1">
            {lead.channel === 'INSTAGRAM' && (
              <>
                <QuickBtn
                  label="Assumir"
                  color="indigo"
                  onClick={() =>
                    fetch(`/api/admin/crm/instagram-leads/${lead.sourceId}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ status: 'HUMAN_ASSIGNED' }),
                    })
                  }
                />
                <QuickBtn
                  label="Fechado"
                  color="emerald"
                  onClick={() =>
                    fetch(`/api/admin/crm/instagram-leads/${lead.sourceId}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ status: 'CLOSED' }),
                    })
                  }
                />
              </>
            )}
            {lead.channel === 'WHATSAPP' && (
              <QuickBtn
                label="Assumir"
                color="indigo"
                onClick={() =>
                  fetch(`/api/admin/marketing/sales-inbox/${lead.sourceId}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ status: 'HUMAN_ASSIGNED' }),
                  })
                }
              />
            )}
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-[10px] font-semibold text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              Ver mais
            </button>
          </div>
        )}
      </div>
    </article>
  )
}

function QuickBtn({
  label,
  color,
  onClick,
}: {
  label: string
  color: 'indigo' | 'emerald' | 'rose'
  onClick: () => void | Promise<unknown>
}) {
  const [busy, setBusy] = useState(false)
  const cls = {
    indigo:
      'border-indigo-300 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-700 dark:text-indigo-300',
    emerald:
      'border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-300',
    rose: 'border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-700 dark:text-rose-300',
  }[color]

  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        try {
          await onClick()
        } finally {
          setBusy(false)
        }
      }}
      className={`rounded-lg border px-2.5 py-1 text-[10px] font-semibold transition-colors disabled:opacity-60 ${cls}`}
    >
      {busy ? '...' : label}
    </button>
  )
}
