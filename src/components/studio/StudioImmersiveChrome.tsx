'use client'

import { createContext, useContext, useLayoutEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'

const SPLASH_HOLD_MS = 2600
const SPLASH_FADE_MS = 380

const StudioImmersiveCtx = createContext(false)

export function useStudioImmersiveLayout() {
  return useContext(StudioImmersiveCtx)
}

export function StudioImmersiveChrome({ children }: { children: React.ReactNode }) {
  const [showSplash, setShowSplash] = useState(true)
  const [fadeOut, setFadeOut] = useState(false)

  useLayoutEffect(() => {
    let cancelled = false
    const t1 = window.setTimeout(() => {
      if (cancelled) return
      setFadeOut(true)
    }, SPLASH_HOLD_MS)
    const t2 = window.setTimeout(() => {
      if (cancelled) return
      setShowSplash(false)
    }, SPLASH_HOLD_MS + SPLASH_FADE_MS)
    return () => {
      cancelled = true
      window.clearTimeout(t1)
      window.clearTimeout(t2)
    }
  }, [])

  return (
    <StudioImmersiveCtx.Provider value={true}>
      <div className="relative h-full min-h-0 min-w-0 w-full bg-[#050508]">
        {/* ── Splash ── */}
        {showSplash && (
          <div
            className={cn(
              'fixed inset-0 z-[200] flex flex-col items-center justify-center bg-[#050508]',
              'transition-opacity duration-[380ms] ease-out',
              fadeOut ? 'opacity-0 pointer-events-none' : 'opacity-100',
            )}
            aria-busy="true"
            aria-live="polite"
          >
            {/* grade de pontos azul */}
            <div
              className="pointer-events-none absolute inset-0 opacity-30"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 1px 1px, rgb(59 130 246 / 0.18) 1px, transparent 0)',
                backgroundSize: '28px 28px',
              }}
            />
            {/* gradiente de fundo */}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-blue-600/8 via-transparent to-blue-900/6" />

            <div className="relative flex flex-col items-center gap-6 px-6">
              {/* ícone */}
              <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-blue-500/30 bg-blue-600/15 shadow-[0_0_48px_-10px_rgba(37,99,235,0.55)]">
                <Sparkles className="h-8 w-8 text-blue-400" aria-hidden />
                {/* anel de brilho */}
                <div className="absolute inset-0 rounded-2xl ring-1 ring-inset ring-blue-400/15" />
              </div>

              {/* textos */}
              <div className="text-center">
                <p className="text-xs font-bold uppercase tracking-[0.25em] text-blue-400/80">
                  iDelivery
                </p>
                <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-50">
                  Studio <span className="text-blue-400">AI</span>
                </h1>
                <p className="mt-2 text-sm text-zinc-500">Preparando seu espaço criativo…</p>
              </div>

              {/* barra de progresso */}
              <div className="h-[3px] w-44 overflow-hidden rounded-full bg-zinc-800/80">
                <div className="studio-splash-bar h-full w-1/3 rounded-full bg-gradient-to-r from-blue-700 via-blue-400 to-blue-500" />
              </div>
            </div>
          </div>
        )}

        {/* ── Botão voltar ── */}
        <Link
          href="/tenant-dashboard"
          className={cn(
            'fixed bottom-4 left-4 z-[160] flex items-center gap-1.5',
            'rounded-full border border-zinc-700/80 bg-zinc-950/90 px-3 py-1.5',
            'text-[11px] font-medium text-zinc-400 shadow-lg backdrop-blur-md',
            'transition-colors hover:border-blue-500/40 hover:text-blue-300',
          )}
          style={{ marginBottom: 'max(0px, env(safe-area-inset-bottom))' }}
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden />
          iDelivery
        </Link>

        {children}
      </div>
    </StudioImmersiveCtx.Provider>
  )
}
