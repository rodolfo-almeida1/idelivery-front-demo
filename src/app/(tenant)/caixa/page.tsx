import { getEffectiveTenantIdForLayout } from '@/lib/auth/impersonation'
import { redirect } from 'next/navigation'
import { CashRegisterPanel } from '@/components/cash-register/CashRegisterPanel'
import { Banknote } from 'lucide-react'

export default async function CaixaPage() {
  const tenantId = await getEffectiveTenantIdForLayout()
  if (!tenantId) redirect('/login')

  return (
    <div className="w-full min-h-[calc(100vh-4rem)] bg-gradient-to-b from-gray-50 to-white dark:from-gray-950 dark:to-gray-900">
      <div className="max-w-3xl mx-auto px-4 md:px-6 py-6 md:py-8">
        <header className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
            Operação
          </p>
          <div className="flex items-center gap-4 mt-2">
            <div className="p-3 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 shadow-lg shadow-emerald-500/25">
              <Banknote className="h-8 w-8 text-white" />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-white tracking-tight">
                Caixa
              </h1>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-0.5">
                Abertura, sangria, suprimento e fechamento do turno
              </p>
            </div>
          </div>
        </header>
        <CashRegisterPanel />
      </div>
    </div>
  )
}
