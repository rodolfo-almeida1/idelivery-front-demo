'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { setSubscriptionAutomationEnabled } from '@/server/actions/admin'

export function SubscriptionsAutomationToolbar({
  initialAutoEnabled = false,
}: {
  initialAutoEnabled?: boolean
}) {
  const router = useRouter()
  const [running, setRunning] = useState(false)
  const [autoEnabled, setAutoEnabled] = useState(initialAutoEnabled)
  const [savingAuto, setSavingAuto] = useState(false)

  async function run(dryRun: boolean) {
    setRunning(true)
    try {
      const res = await fetch('/api/admin/subscriptions/automation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dryRun, graceDays: 3, limit: 300 }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || 'Falha ao rodar automação de assinaturas')
        return
      }
      if (dryRun) {
        toast.success(
          `Dry-run: ${data.scanned || 0} lojas, ${data.suspended || 0} suspensões e ${data.reactivated || 0} reativações.`
        )
      } else {
        toast.success(
          `Automação aplicada: ${data.suspended || 0} suspensas, ${data.reactivated || 0} reativadas, ${data.graceActive || 0} em grace period.`
        )
      }
      router.refresh()
    } catch {
      toast.error('Erro de rede ao executar automação de assinaturas')
    } finally {
      setRunning(false)
    }
  }

  async function toggleAuto(next: boolean) {
    setSavingAuto(true)
    try {
      const res = await setSubscriptionAutomationEnabled(next)
      if (!res.success) {
        toast.error(res.error || 'Falha ao atualizar cron automático')
        return
      }
      setAutoEnabled(next)
      toast.success(next ? 'Cron automático ativado' : 'Cron automático desativado')
      router.refresh()
    } finally {
      setSavingAuto(false)
    }
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={savingAuto}
        onClick={() => void toggleAuto(!autoEnabled)}
        className={`rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-60 ${
          autoEnabled
            ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-300'
            : 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300'
        }`}
        title="Controla somente execução automática por cron"
      >
        {savingAuto ? 'Salvando...' : autoEnabled ? 'Cron automático: ON' : 'Cron automático: OFF'}
      </button>
      <button
        type="button"
        disabled={running}
        onClick={() => void run(true)}
        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        {running ? 'Processando...' : 'Simular ciclo'}
      </button>
      <button
        type="button"
        disabled={running}
        onClick={() => void run(false)}
        className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
      >
        Rodar ciclo agora
      </button>
    </div>
  )
}
