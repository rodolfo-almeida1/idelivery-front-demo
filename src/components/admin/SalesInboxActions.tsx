'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import {
  describeStructuredOnboardingNotes,
  mergeSalesContactInternalNotes,
  splitSalesContactInternalNotes,
} from '@/lib/marketing/sales-contact-internal-notes'

export function SalesInboxActions({
  contactId,
  currentStatus,
  initialNotes,
}: {
  contactId: string
  currentStatus: string
  initialNotes: string | null
}) {
  const router = useRouter()
  const [status, setStatus] = useState(currentStatus)
  const [structuredState, setStructuredState] = useState<Record<string, unknown>>({})
  const [freeform, setFreeform] = useState('')
  const [saving, setSaving] = useState(false)
  const [manualMessage, setManualMessage] = useState('')
  const [sendingManual, setSendingManual] = useState(false)

  useEffect(() => {
    const { structured, freeformTail } = splitSalesContactInternalNotes(initialNotes)
    setStructuredState(structured)
    setFreeform(freeformTail)
  }, [initialNotes])

  const contextLines = useMemo(() => describeStructuredOnboardingNotes(structuredState), [structuredState])
  const showContext = contextLines.length > 0

  async function save(payload: { status?: string; internalNotes?: string | null }) {
    setSaving(true)
    try {
      const res = await fetch(`/api/admin/marketing/sales-inbox/${contactId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || 'Falha ao atualizar lead')
        return
      }
      if (payload.status) setStatus(payload.status)
      toast.success('Lead atualizado')
      router.refresh()
    } catch {
      toast.error('Erro de rede ao atualizar lead')
    } finally {
      setSaving(false)
    }
  }

  async function sendManualMessage() {
    const text = manualMessage.trim()
    if (!text) {
      toast.error('Escreva uma mensagem antes de enviar.')
      return
    }
    setSendingManual(true)
    try {
      const res = await fetch(`/api/admin/crm/leads/${contactId}/message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || 'Falha ao enviar mensagem manual')
        return
      }
      toast.success('Mensagem manual enviada ao lead')
      setManualMessage('')
      router.refresh()
    } catch {
      toast.error('Erro de rede ao enviar mensagem manual')
    } finally {
      setSendingManual(false)
    }
  }

  function saveNotes() {
    const merged = mergeSalesContactInternalNotes(structuredState, freeform)
    void save({ internalNotes: merged })
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          disabled={saving}
          onClick={() => save({ status: 'HUMAN_ASSIGNED' })}
          className="rounded-md border border-indigo-300 px-2 py-1 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-60 dark:border-indigo-700 dark:text-indigo-200 dark:hover:bg-indigo-950/40"
        >
          Assumir
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => save({ status: 'REPLIED' })}
          className="rounded-md border border-emerald-300 px-2 py-1 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-60 dark:border-emerald-700 dark:text-emerald-200 dark:hover:bg-emerald-950/40"
        >
          Respondeu
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => save({ status: 'PENDING' })}
          className="rounded-md border border-slate-300 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          Reabrir
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => save({ status: 'OPTOUT' })}
          className="rounded-md border border-rose-300 px-2 py-1 text-[10px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60 dark:border-rose-800 dark:text-rose-200 dark:hover:bg-rose-950/30"
        >
          Opt-out
        </button>
      </div>
      {showContext ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-600 dark:bg-slate-800/70">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Dados do onboarding (automático)
          </p>
          <ul className="mt-1.5 space-y-1 text-[11px] leading-snug text-slate-700 dark:text-slate-200">
            {contextLines.map((line, i) => (
              <li key={i} className="flex gap-1.5">
                <span className="text-slate-400 dark:text-slate-500" aria-hidden>
                  ·
                </span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <textarea
        value={freeform}
        onChange={(e) => setFreeform(e.target.value)}
        rows={2}
        className="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
        placeholder="Notas livres do comercial (ficam abaixo dos dados automáticos ao salvar)"
      />
      <button
        type="button"
        disabled={saving}
        onClick={saveNotes}
        className="rounded-md bg-blue-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
      >
        {saving ? 'Salvando...' : `Salvar notas (${status})`}
      </button>
      <div className="space-y-1 border-t border-slate-200 pt-2 dark:border-slate-700">
        <textarea
          value={manualMessage}
          onChange={(e) => setManualMessage(e.target.value)}
          rows={2}
          className="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
          placeholder="Mensagem manual para o WhatsApp do lead..."
        />
        <button
          type="button"
          disabled={sendingManual}
          onClick={sendManualMessage}
          className="rounded-md bg-emerald-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {sendingManual ? 'Enviando...' : 'Enviar WhatsApp manual'}
        </button>
      </div>
    </div>
  )
}
