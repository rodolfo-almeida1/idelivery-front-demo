'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { CheckCircle2, Clock, MessageSquare, UserCheck, XCircle } from 'lucide-react'

const STATUS_OPTIONS = [
  { value: 'NEW', label: 'Novo' },
  { value: 'CONTACTED', label: 'Contatado' },
  { value: 'QUALIFIED', label: 'Qualificado' },
  { value: 'HUMAN_ASSIGNED', label: 'Em negociação' },
  { value: 'CLOSED', label: 'Fechado' },
  { value: 'OPTOUT', label: 'Opt-out' },
]

export function CrmInstagramActions({
  leadId,
  currentStatus,
  initialNotes,
  nextFollowUpAt,
}: {
  leadId: string
  currentStatus: string
  initialNotes: string | null
  nextFollowUpAt: string | null
}) {
  const router = useRouter()
  const [status, setStatus] = useState(currentStatus)
  const [notes, setNotes] = useState(initialNotes || '')
  const [followUp, setFollowUp] = useState(nextFollowUpAt ? nextFollowUpAt.slice(0, 16) : '')
  const [saving, setSaving] = useState(false)
  const [showDetails, setShowDetails] = useState(false)

  async function save(payload: Record<string, unknown>) {
    setSaving(true)
    try {
      const res = await fetch(`/api/admin/crm/instagram-leads/${leadId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || 'Falha ao atualizar lead')
        return
      }
      toast.success('Lead atualizado')
      router.refresh()
    } catch {
      toast.error('Erro de rede')
    } finally {
      setSaving(false)
    }
  }

  const actionBtns = [
    {
      label: 'Assumir',
      status: 'HUMAN_ASSIGNED',
      icon: UserCheck,
      cls: 'border-indigo-200 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300 dark:hover:bg-indigo-950/40',
    },
    {
      label: 'Qualificado',
      status: 'QUALIFIED',
      icon: CheckCircle2,
      cls: 'border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/40',
    },
    {
      label: 'Fechado',
      status: 'CLOSED',
      icon: CheckCircle2,
      cls: 'border-sky-200 text-sky-700 hover:bg-sky-50 dark:border-sky-800 dark:text-sky-300 dark:hover:bg-sky-950/40',
    },
    {
      label: 'Opt-out',
      status: 'OPTOUT',
      icon: XCircle,
      cls: 'border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/30',
    },
  ] as const

  return (
    <div className="space-y-3">
      {/* Quick action buttons */}
      <div className="flex flex-wrap gap-1.5">
        {actionBtns.map(({ label, status: s, icon: Icon, cls }) => (
          <button
            key={s}
            type="button"
            disabled={saving || status === s}
            onClick={() => save({ status: s })}
            className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[10px] font-semibold transition-colors disabled:opacity-50 ${cls} ${status === s ? 'opacity-50 cursor-default' : ''}`}
          >
            <Icon className="h-3 w-3" />
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setShowDetails((v) => !v)}
          className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[10px] font-semibold text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <MessageSquare className="h-3 w-3" />
          {showDetails ? 'Fechar notas' : 'Notas / Follow-up'}
        </button>
      </div>

      {/* Expandable notes + follow-up */}
      {showDetails && (
        <div className="animate-in fade-in slide-in-from-top-1 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3 duration-150 dark:border-slate-700 dark:bg-slate-900/60">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                <Clock className="h-2.5 w-2.5" />
                Follow-up
              </label>
              <input
                type="datetime-local"
                value={followUp}
                onChange={(e) => setFollowUp(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">
              Notas internas
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Observações para a equipe..."
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              save({
                status,
                internalNotes: notes,
                nextFollowUpAt: followUp ? new Date(followUp).toISOString() : null,
              })
            }
            className="w-full rounded-lg bg-blue-600 py-1.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {saving ? 'Salvando...' : 'Salvar alterações'}
          </button>
        </div>
      )}
    </div>
  )
}
