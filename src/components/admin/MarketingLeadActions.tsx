'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import {
  describeStructuredOnboardingNotes,
  mergeSalesContactInternalNotes,
  splitSalesContactInternalNotes,
} from '@/lib/marketing/sales-contact-internal-notes'

type OwnerOption = { id: string; name: string; email: string }

const STATUS_OPTIONS = [
  { value: 'NEW', label: 'Novo' },
  { value: 'CONTACTED', label: 'Contatado' },
  { value: 'QUALIFIED', label: 'Qualificado' },
  { value: 'MEETING', label: 'Reunião' },
  { value: 'PROPOSAL', label: 'Proposta' },
  { value: 'WON', label: 'Fechado' },
  { value: 'LOST', label: 'Perdido' },
] as const

export function MarketingLeadActions({
  leadId,
  currentStatus,
  initialNotes,
  assignedToUserId,
  nextFollowUpAt,
  owners,
}: {
  leadId: string
  currentStatus: string
  initialNotes: string | null
  assignedToUserId: string | null
  nextFollowUpAt: string | null
  owners: OwnerOption[]
}) {
  const router = useRouter()
  const [status, setStatus] = useState(currentStatus)
  const [structuredState, setStructuredState] = useState<Record<string, unknown>>({})
  const [freeform, setFreeform] = useState('')
  const [ownerId, setOwnerId] = useState(assignedToUserId || '')
  const [followUpAt, setFollowUpAt] = useState(nextFollowUpAt ? nextFollowUpAt.slice(0, 16) : '')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const { structured, freeformTail } = splitSalesContactInternalNotes(initialNotes)
    setStructuredState(structured)
    setFreeform(freeformTail)
  }, [initialNotes])

  const contextLines = useMemo(() => describeStructuredOnboardingNotes(structuredState), [structuredState])
  const showContext = contextLines.length > 0

  async function save() {
    setSaving(true)
    try {
      const mergedNotes = mergeSalesContactInternalNotes(structuredState, freeform)
      const res = await fetch(`/api/admin/crm/leads/${leadId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          internalNotes: mergedNotes ?? '',
          assignedToUserId: ownerId || null,
          nextFollowUpAt: followUpAt ? new Date(followUpAt).toISOString() : null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || 'Falha ao salvar lead')
        return
      }
      toast.success('Lead atualizado')
      router.refresh()
    } catch {
      toast.error('Erro de rede ao salvar lead')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-2">
      <select
        value={status}
        onChange={(e) => setStatus(e.target.value)}
        className="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
      >
        {STATUS_OPTIONS.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
      <select
        value={ownerId}
        onChange={(e) => setOwnerId(e.target.value)}
        className="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
      >
        <option value="">Sem responsável</option>
        {owners.map((owner) => (
          <option key={owner.id} value={owner.id}>
            {owner.name} ({owner.email})
          </option>
        ))}
      </select>
      <input
        type="datetime-local"
        value={followUpAt}
        onChange={(e) => setFollowUpAt(e.target.value)}
        className="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
      />
      {showContext ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-[11px] dark:border-slate-600 dark:bg-slate-800/70">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Contexto (automático)
          </p>
          <ul className="mt-1 space-y-0.5 text-slate-700 dark:text-slate-200">
            {contextLines.map((line, i) => (
              <li key={i} className="flex gap-1">
                <span className="text-slate-400">·</span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <textarea
        rows={2}
        value={freeform}
        onChange={(e) => setFreeform(e.target.value)}
        className="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
        placeholder="Notas internas (texto livre)"
      />
      <button
        type="button"
        disabled={saving}
        onClick={save}
        className="rounded-md bg-blue-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
      >
        {saving ? 'Salvando...' : 'Salvar lead'}
      </button>
    </div>
  )
}
