'use client'

import Link from 'next/link'
import { LogOut, LayoutDashboard } from 'lucide-react'
import { DarkModeToggle } from '@/components/shared/DarkModeToggle'
import { Logo } from '@/components/shared/Logo'
import { URLS } from '@/lib/constants/domains'

export function EntregasPlatformShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="sticky top-0 z-50 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95 md:px-6">
        <Link href="/" className="flex items-center gap-3 min-w-0">
          <Logo variant="full" size="sm" className="max-h-8 w-auto hidden sm:block" />
          <Logo variant="icon" size="sm" className="h-8 w-8 sm:hidden" />
          <div className="hidden sm:block border-l border-slate-200 pl-3 dark:border-slate-700">
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100 leading-tight">
              Plataforma Entregadores
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
              Rede multi-loja · iDelivery
            </p>
          </div>
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          <DarkModeToggle />
          <Link
            href={`${URLS.APP}/admin/dashboard`}
            className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            Painel Master
          </Link>
          <Link
            href="/api/auth/signout"
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-600 dark:text-slate-300 dark:hover:bg-red-950/30 dark:hover:text-red-400"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sair</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 min-h-0 overflow-hidden">{children}</main>
    </div>
  )
}
