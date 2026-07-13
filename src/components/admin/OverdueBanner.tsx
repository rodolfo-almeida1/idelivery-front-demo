'use client'

import { useState } from 'react'
import { AlertTriangle, Send, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { sendOverdueRemindersToAll } from '@/server/actions/admin'

export function OverdueBanner({ overdueCount }: { overdueCount: number }) {
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  if (overdueCount === 0) return null

  const handleSend = async () => {
    if (!confirm(`Enviar notificação de lembrete para todos os ${overdueCount} lojistas com assinatura vencida?`)) return
    setBusy(true)
    try {
      const r = await sendOverdueRemindersToAll()
      if (!r.success) {
        toast.error(r.error || 'Erro ao enviar lembretes.')
        return
      }
      toast.success(`Lembretes enviados para ${r.count} lojista(s) vencido(s).`)
      setSent(true)
    } catch {
      toast.error('Erro de conexão.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex items-center justify-between gap-4 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-2xl">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-amber-100 dark:bg-amber-900/40 rounded-lg">
          <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
        </div>
        <div>
          <p className="text-sm font-bold text-amber-800 dark:text-amber-300">
            {overdueCount} lojista{overdueCount !== 1 ? 's' : ''} com assinatura vencida
          </p>
          <p className="text-xs text-amber-600 dark:text-amber-400">
            Envie um lembrete automático para todos agora.
          </p>
        </div>
      </div>

      {!sent ? (
        <button
          onClick={handleSend}
          disabled={busy}
          className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-50 transition-colors"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          {busy ? 'Enviando...' : 'Enviar lembrete'}
        </button>
      ) : (
        <span className="shrink-0 text-xs font-semibold text-green-700 dark:text-green-400 bg-green-100 dark:bg-green-900/30 px-3 py-1.5 rounded-xl">
          Lembretes enviados ✓
        </span>
      )}
    </div>
  )
}
