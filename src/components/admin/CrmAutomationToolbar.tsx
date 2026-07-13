'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'

export function CrmAutomationToolbar() {
  const router = useRouter()
  const [running, setRunning] = useState(false)

  async function runAutomation(dryRun: boolean) {
    setRunning(true)
    try {
      const res = await fetch('/api/admin/crm/automation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ limit: 120, dryRun }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || 'Falha ao rodar automação')
        return
      }
      if (dryRun) {
        toast.success(
          `Dry-run: ${data.processed || 0} analisados, ${data.skipped || 0} prontos para ação.`
        )
      } else {
        toast.success(
          `Automação executada: ${data.sent || 0} enviados, ${data.failed || 0} falhas, ${data.skipped || 0} ignorados.`
        )
      }
      router.refresh()
    } catch {
      toast.error('Erro de rede ao rodar automação')
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={running}
        onClick={() => void runAutomation(true)}
        className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        {running ? 'Processando...' : 'Simular automação'}
      </button>
      <button
        type="button"
        disabled={running}
        onClick={() => void runAutomation(false)}
        className="rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
      >
        Rodar automação agora
      </button>
    </div>
  )
}
