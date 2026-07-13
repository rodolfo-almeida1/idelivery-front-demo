'use client'

import { usePathname } from 'next/navigation'
import { MarketingDisparosShell } from '@/components/tenant/marketing/MarketingDisparosShell'
import { PlanGate } from '@/components/tenant/PlanGate'
import { ErrorBoundary } from '@/components/shared/ErrorBoundary'

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const isTrafegoPago = pathname?.startsWith('/marketing/trafego-pago')

  if (isTrafegoPago) {
    return <div className="w-full">{children}</div>
  }

  return (
    <PlanGate
      feature="marketing"
      title="Disparos e fidelização"
      description="Campanhas inteligentes, cashback e cartão fidelidade estão no plano Crescimento ou superior."
    >
      <ErrorBoundary
        fallback={
          <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-6 text-center dark:border-amber-800 dark:bg-amber-950/30">
            <p className="text-sm font-medium text-amber-900 dark:text-amber-100">
              Não foi possível carregar esta página agora.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Recarregar
            </button>
          </div>
        }
      >
        <MarketingDisparosShell>{children}</MarketingDisparosShell>
      </ErrorBoundary>
    </PlanGate>
  )
}
