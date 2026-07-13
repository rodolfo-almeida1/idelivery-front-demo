'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CreditCard, Instagram, Mail, MessageCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

const tabs = [
  {
    href: '/admin/integrations/mercado-pago',
    label: 'Recebimentos',
    hint: 'Mercado Pago · tenants e assinaturas',
    icon: CreditCard,
  },
  {
    href: '/admin/integrations/whatsapp',
    label: 'WhatsApp',
    hint: 'Canal central e automações',
    icon: MessageCircle,
  },
  {
    href: '/admin/integrations/instagram',
    label: 'Instagram IA',
    hint: 'Direct, leads e agente comercial',
    icon: Instagram,
  },
  {
    href: '/admin/integrations/email',
    label: 'E-mail',
    hint: 'Brevo transacional',
    icon: Mail,
  },
] as const

export function IntegrationsSubNav() {
  const pathname = usePathname()

  return (
    <nav
      className="flex flex-col sm:flex-row gap-2 sm:gap-3"
      aria-label="Secções de integrações"
    >
      {tabs.map((t) => {
        const Icon = t.icon
        const active = pathname === t.href
        return (
          <Link
            key={t.href}
            href={t.href}
            scroll={false}
            prefetch
            className={cn(
              'flex items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors',
              active
                ? 'border-blue-500 bg-blue-50 text-blue-900 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-100'
                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800/80'
            )}
          >
            <Icon
              className={cn(
                'h-5 w-5 shrink-0 mt-0.5',
                active ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
              )}
            />
            <span className="min-w-0">
              <span className="block font-semibold text-sm">{t.label}</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.hint}</span>
            </span>
          </Link>
        )
      })}
    </nav>
  )
}
