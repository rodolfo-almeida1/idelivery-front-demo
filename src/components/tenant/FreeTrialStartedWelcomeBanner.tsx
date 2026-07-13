'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { PartyPopper, X } from 'lucide-react'

const AUTO_DISMISS_MS = 10_000

type Props = {
  /** Quando true, o banner é exibido (primeiro acesso após iniciar o trial pelo convite). */
  show: boolean
}

export function FreeTrialStartedWelcomeBanner({ show }: Props) {
  const router = useRouter()
  const [visible, setVisible] = useState(show)
  const dismissedRef = useRef(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    setVisible(show)
  }, [show])

  const dismiss = useCallback(async () => {
    if (dismissedRef.current) return
    dismissedRef.current = true
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    setVisible(false)
    try {
      await fetch('/api/tenant/trial-welcome-banner/dismiss', { method: 'POST' })
      router.refresh()
    } catch {
      // Mantém oculto localmente mesmo se a API falhar
    }
  }, [router])

  useEffect(() => {
    if (!show || !visible) return
    timerRef.current = setTimeout(() => {
      void dismiss()
    }, AUTO_DISMISS_MS)
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [show, visible, dismiss])

  if (!visible) return null

  return (
    <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 shadow-sm dark:border-emerald-900/50 dark:bg-emerald-950/40 sm:px-4 sm:py-3">
      <div className="flex items-start gap-2.5">
        <div className="mt-0.5 shrink-0 rounded-lg bg-emerald-100 p-1.5 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200">
          <PartyPopper className="h-4 w-4 sm:h-[18px] sm:w-[18px]" aria-hidden />
        </div>
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="text-sm font-bold text-emerald-900 dark:text-emerald-100">Teste grátis iniciado</p>
          <p className="mt-0.5 text-xs leading-snug text-emerald-800/95 dark:text-emerald-200/90">
            Seus 7 dias de teste começaram agora. Aproveite para configurar cardápio, pedidos e WhatsApp — este aviso
            some sozinho em alguns segundos ou você pode fechar.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void dismiss()}
          className="shrink-0 rounded-md p-1 text-emerald-700 transition hover:bg-emerald-200/70 hover:text-emerald-900 dark:text-emerald-300 dark:hover:bg-emerald-900/60 dark:hover:text-emerald-50"
          aria-label="Fechar aviso de teste grátis"
          title="Fechar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
