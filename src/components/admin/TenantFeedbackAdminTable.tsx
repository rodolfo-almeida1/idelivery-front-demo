'use client'

import React, { useState, useTransition } from 'react'
import { formatDateTime } from '@/lib/utils/format'
import { updateTenantAppFeedback } from '@/server/actions/admin'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ChevronDown, ChevronRight, Mail } from 'lucide-react'

const kindPt: Record<string, string> = {
  BUG: 'Bug',
  SUGGESTION: 'Sugestão',
}

const statusPt: Record<string, string> = {
  OPEN: 'Recebido',
  ACKNOWLEDGED: 'Em análise',
  CLOSED: 'Encerrado',
}

export type TenantFeedbackAdminRow = {
  id: string
  kind: string
  title: string | null
  body: string
  pageUrl: string | null
  status: string
  internalNotes: string | null
  tenantReply: string | null
  lastTenantNotifiedAt: string | null
  createdAt: string
  tenant: { name: string; slug: string }
  user: { name: string; email: string } | null
}

function TenantFeedbackEditPanel({
  row,
  onClose,
  onSaved,
}: {
  row: TenantFeedbackAdminRow
  onClose: () => void
  onSaved: (patch: Partial<TenantFeedbackAdminRow>) => void
}) {
  const [status, setStatus] = useState<'OPEN' | 'ACKNOWLEDGED' | 'CLOSED'>(row.status as 'OPEN' | 'ACKNOWLEDGED' | 'CLOSED')
  const [internalNotes, setInternalNotes] = useState(row.internalNotes || '')
  const [tenantReply, setTenantReply] = useState(row.tenantReply || '')
  const [sendEmail, setSendEmail] = useState(false)
  const [pending, startTransition] = useTransition()

  return (
    <div className="bg-slate-50 dark:bg-slate-800/40 p-4 space-y-4 border-t border-slate-200 dark:border-slate-700">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label>Estado</Label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as 'OPEN' | 'ACKNOWLEDGED' | 'CLOSED')}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          >
            <option value="OPEN">Recebido</option>
            <option value="ACKNOWLEDGED">Em análise</option>
            <option value="CLOSED">Encerrado</option>
          </select>
        </div>
        {row.lastTenantNotifiedAt ? (
          <p className="text-xs text-slate-500 self-end md:text-right">
            Último e-mail ao lojista: {formatDateTime(row.lastTenantNotifiedAt)}
          </p>
        ) : (
          <p className="text-xs text-slate-500 self-end md:text-right">Ainda sem notificação por e-mail.</p>
        )}
      </div>
      <div className="space-y-1.5">
        <Label>Notas internas (só equipa master)</Label>
        <Textarea
          value={internalNotes}
          onChange={(e) => setInternalNotes(e.target.value)}
          rows={4}
          className="rounded-xl text-sm"
          placeholder="Triagem, links internos, decisões…"
        />
      </div>
      <div className="space-y-1.5">
        <Label>Resposta ao lojista (visível no painel da loja)</Label>
        <Textarea
          value={tenantReply}
          onChange={(e) => setTenantReply(e.target.value)}
          rows={4}
          className="rounded-xl text-sm"
          placeholder="Texto que o lojista vê em Ajuda → Bugs e sugestões."
        />
      </div>
      <label className="flex items-start gap-2 text-sm cursor-pointer">
        <input
          type="checkbox"
          checked={sendEmail}
          onChange={(e) => setSendEmail(e.target.checked)}
          className="mt-1 rounded border-slate-300"
        />
        <span>
          <span className="font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1">
            <Mail className="h-4 w-4 shrink-0" />
            Notificar lojista por e-mail
          </span>
          <span className="block text-xs text-slate-500 mt-0.5">
            Envia para o e-mail da loja (e para quem enviou o formulário, se for diferente). Requer{' '}
            <code className="text-[10px]">RESEND_API_KEY</code> e <code className="text-[10px]">EMAIL_FROM</code> no
            servidor.
          </span>
        </span>
      </label>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={pending}
          className="rounded-xl"
          onClick={() => {
            startTransition(async () => {
              const res = await updateTenantAppFeedback({
                feedbackId: row.id,
                status,
                internalNotes: internalNotes.trim() || null,
                tenantReply: tenantReply.trim() || null,
                sendEmailToTenant: sendEmail,
              })
              if (!res.success) {
                toast.error(res.error || 'Erro ao guardar')
                return
              }
              if (sendEmail && tenantReply.trim()) {
                if (res.emailSent) {
                  toast.success('Guardado e e-mail enviado.')
                } else {
                  toast.success('Guardado. E-mail não enviado: ' + (res.emailMessage || 'verifique a configuração.'))
                }
              } else {
                toast.success('Guardado.')
              }
              onSaved({
                status,
                internalNotes: internalNotes.trim() || null,
                tenantReply: tenantReply.trim() || null,
                lastTenantNotifiedAt: res.emailSent ? new Date().toISOString() : row.lastTenantNotifiedAt,
              })
              setSendEmail(false)
              onClose()
            })
          }}
        >
          {pending ? 'A guardar…' : 'Guardar'}
        </Button>
        <Button type="button" variant="outline" className="rounded-xl" onClick={onClose}>
          Fechar painel
        </Button>
      </div>
    </div>
  )
}

export function TenantFeedbackAdminTable({ rows: initialRows }: { rows: TenantFeedbackAdminRow[] }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [rows, setRows] = useState(initialRows)

  const openRow = (id: string) => setOpenId((prev) => (prev === id ? null : id))

  function updateLocalRow(id: string, patch: Partial<TenantFeedbackAdminRow>) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-900/80 text-left text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <th className="px-3 py-3 w-10" aria-hidden />
              <th className="px-4 py-3 font-semibold">Data</th>
              <th className="px-4 py-3 font-semibold">Loja</th>
              <th className="px-4 py-3 font-semibold">Tipo</th>
              <th className="px-4 py-3 font-semibold">Assunto</th>
              <th className="px-4 py-3 font-semibold">Quem enviou</th>
              <th className="px-4 py-3 font-semibold">Estado</th>
              <th className="px-4 py-3 font-semibold min-w-[200px]">Mensagem</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                  Nenhum envio ainda.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <React.Fragment key={r.id}>
                  <tr className="border-t border-slate-100 dark:border-slate-800 align-top">
                    <td className="px-2 py-3">
                      <button
                        type="button"
                        onClick={() => openRow(r.id)}
                        className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                        aria-expanded={openId === r.id}
                        aria-label={openId === r.id ? 'Fechar painel' : 'Gerir envio'}
                      >
                        {openId === r.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{formatDateTime(r.createdAt)}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{r.tenant.name}</div>
                      <div className="text-xs text-slate-500 font-mono">{r.tenant.slug}</div>
                    </td>
                    <td className="px-4 py-3">{kindPt[r.kind] ?? r.kind}</td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{r.title || '—'}</td>
                    <td className="px-4 py-3">
                      {r.user ? (
                        <>
                          <div className="text-slate-900 dark:text-white">{r.user.name}</div>
                          <div className="text-xs text-slate-500">{r.user.email}</div>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3">{statusPt[r.status] ?? r.status}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      <p className="whitespace-pre-wrap line-clamp-3">{r.body}</p>
                      {r.pageUrl ? (
                        <p className="text-xs text-blue-600 dark:text-blue-400 mt-1 truncate max-w-xs" title={r.pageUrl}>
                          {r.pageUrl}
                        </p>
                      ) : null}
                    </td>
                  </tr>
                  {openId === r.id ? (
                    <tr>
                      <td colSpan={8} className="p-0">
                        <TenantFeedbackEditPanel
                          key={r.id}
                          row={r}
                          onClose={() => setOpenId(null)}
                          onSaved={(patch) => updateLocalRow(r.id, patch)}
                        />
                      </td>
                    </tr>
                  ) : null}
                </React.Fragment>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
