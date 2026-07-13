import Link from 'next/link'
import { Lock, Sparkles } from 'lucide-react'
import type { SubscriptionTier } from '@prisma/client'
import { TIER_LABELS } from '@/lib/subscriptions/plan-capabilities'

type Props = {
  requiredTier: SubscriptionTier
  title: string
  description: string
}

export function PlanUpgradePrompt({ requiredTier, title, description }: Props) {
  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-amber-200 bg-gradient-to-b from-amber-50/80 to-white p-8 text-center shadow-sm dark:border-amber-900/40 dark:from-amber-950/30 dark:to-slate-900">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/40">
        <Lock className="h-7 w-7 text-amber-700 dark:text-amber-300" />
      </div>
      <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
        Plano {TIER_LABELS[requiredTier]}
      </p>
      <h2 className="text-xl font-bold text-slate-900 dark:text-white">{title}</h2>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{description}</p>
      <Link
        href="/meu-plano"
        className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
      >
        <Sparkles className="h-4 w-4" />
        Fazer upgrade
      </Link>
    </div>
  )
}
