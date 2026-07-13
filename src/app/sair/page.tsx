'use client'

import { Suspense } from 'react'
import { signOut } from 'next-auth/react'
import { useSearchParams } from 'next/navigation'
import { Logo } from '@/components/shared/Logo'
import { DarkModeToggle } from '@/components/shared/DarkModeToggle'

function SairContent() {
  const searchParams = useSearchParams()
  const callbackUrl = searchParams.get('callbackUrl') || '/login'

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#050508] px-4">
      <div
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgb(59 130 246 / 0.22) 1px, transparent 0)',
          backgroundSize: '28px 28px',
        }}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-blue-600/10 via-transparent to-blue-900/8" />

      <div className="absolute top-4 right-4 z-10">
        <DarkModeToggle />
      </div>

      <div className="relative w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-950/90 p-8 shadow-xl text-center">
        <div className="flex justify-center mb-6">
          <Logo variant="full" size="md" onDarkBackground />
        </div>

        <h1 className="text-xl font-semibold text-zinc-100">Sair da conta</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Tem certeza que deseja encerrar sua sessão no painel?
        </p>

        <div className="mt-8 flex flex-col gap-3">
          <button
            type="button"
            onClick={() => signOut({ callbackUrl })}
            className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-500 transition-colors"
          >
            Sair
          </button>
          <a
            href="/tenant-dashboard"
            className="w-full rounded-xl border border-zinc-700 py-3 text-sm font-medium text-zinc-300 hover:bg-zinc-900 transition-colors inline-block"
          >
            Cancelar
          </a>
        </div>
      </div>
    </div>
  )
}

export default function SairPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#050508] text-zinc-400 text-sm">
          Carregando…
        </div>
      }
    >
      <SairContent />
    </Suspense>
  )
}
