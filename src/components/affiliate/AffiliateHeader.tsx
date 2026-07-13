'use client'

import Link from 'next/link'
import { signOut } from 'next-auth/react'
import { Logo } from '@/components/shared/Logo'
import { LogOut } from 'lucide-react'

export function AffiliateHeader() {
  return (
    <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
      <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between gap-4">
        <Link href="/afiliado" className="flex items-center gap-3 min-w-0">
          <Logo variant="full" size="sm" className="max-h-8 w-auto" />
          <span className="text-sm font-semibold text-slate-500 dark:text-slate-400 hidden sm:inline">
            Área do parceiro
          </span>
        </Link>
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: '/login' })}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900"
        >
          <LogOut className="h-4 w-4" />
          Sair
        </button>
      </div>
    </header>
  )
}
