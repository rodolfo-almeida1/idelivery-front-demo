'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { SquareStack, Receipt, ShoppingBag, Banknote, CalendarDays, BarChart3 } from 'lucide-react'
import { cn } from '@/lib/utils/index'

const LINKS = [
  { href: '/presencial/mesas', label: 'Mesas', icon: SquareStack },
  { href: '/presencial/mesas?tab=reservas', label: 'Reservas', icon: CalendarDays },
  { href: '/presencial/comandas', label: 'Comandas', icon: Receipt },
  { href: '/presencial/relatorio', label: 'Relatório', icon: BarChart3 },
  { href: '/pdv?tab=mesas', label: 'PDV Mesas', icon: ShoppingBag },
  { href: '/caixa', label: 'Caixa', icon: Banknote },
] as const

export function SalaoSubnav() {
  const pathname = usePathname()

  return (
    <nav
      className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-none"
      aria-label="Atalhos do salão"
    >
      {LINKS.map(({ href, label, icon: Icon }) => {
        const active =
          pathname === href ||
          (href === '/presencial/comandas' && pathname?.startsWith('/presencial/comandas')) ||
          (href === '/presencial/relatorio' && pathname?.startsWith('/presencial/relatorio')) ||
          (href === '/presencial/mesas' && pathname?.startsWith('/presencial/mesas') && !href.includes('tab=')) ||
          (href.includes('tab=reservas') && pathname?.includes('/presencial/mesas'))
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              'inline-flex items-center gap-1.5 shrink-0 px-3.5 py-2 rounded-xl text-sm font-semibold border-2 transition-all',
              active
                ? 'border-violet-500 bg-violet-50 text-violet-800 dark:bg-violet-900/30 dark:text-violet-200 dark:border-violet-600'
                : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:border-gray-300'
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
