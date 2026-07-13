'use client'

import { useEffect, useState } from 'react'
import { LogOut, ShieldAlert, Clock, AlertTriangle } from 'lucide-react'
import { stopImpersonation } from '@/server/actions/admin'
import { toast } from 'sonner'

interface ImpersonationBannerProps {
  isImpersonating?: boolean
  tenantName?: string | null
}

function useElapsedTime() {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(id)
  }, [])
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
}

export function ImpersonationBanner({ isImpersonating = false, tenantName }: ImpersonationBannerProps) {
  const elapsed = useElapsedTime()
  const [busy, setBusy] = useState(false)

  if (!isImpersonating) return null

  const handleStop = async () => {
    setBusy(true)
    try {
      const result = await stopImpersonation()
      if (result.success && result.redirect) {
        toast.success('Voltando ao painel master...')
        window.location.href = result.redirect
      }
    } catch {
      toast.error('Erro ao sair do modo suporte')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="sticky top-0 z-[200] bg-red-600 text-white shadow-lg animate-in slide-in-from-top duration-300">
      <div className="flex items-center justify-between px-4 py-2.5 gap-2 flex-wrap">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 bg-red-700/60 rounded-lg px-2.5 py-1">
            <AlertTriangle className="h-4 w-4 animate-pulse text-yellow-300" />
            <span className="text-xs font-black uppercase tracking-wider text-yellow-300">
              Modo Suporte Ativo
            </span>
          </div>
          <span className="text-sm font-semibold">
            Visualizando: <strong>{tenantName || 'loja'}</strong>
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs font-mono bg-red-700/40 px-2 py-1 rounded-lg">
            <Clock className="h-3.5 w-3.5 text-red-200" />
            <span className="text-red-100 font-bold">{elapsed}</span>
          </div>
          <button
            onClick={handleStop}
            disabled={busy}
            className="flex items-center gap-1.5 bg-white text-red-700 hover:bg-red-50 px-3 py-1.5 rounded-lg text-xs font-black transition-all border border-white/80 disabled:opacity-70 shadow"
          >
            <LogOut size={13} />
            {busy ? 'Saindo...' : 'Sair do Modo Suporte'}
          </button>
        </div>
      </div>
      <div className="h-0.5 bg-gradient-to-r from-yellow-400 via-white to-yellow-400 animate-pulse" />
    </div>
  )
}
