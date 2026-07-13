import { prisma } from '@/lib/prisma/client'
import { PLATFORM_PLAN_MONTHLY_BRL } from '@/lib/constants/platform-plan-mrr'
import { SubscriptionPlan } from '@prisma/client'
import { Zap, Crown, Rocket, Building2 } from 'lucide-react'
import { PlanConfigEditor } from '@/components/admin/PlanConfigEditor'

const PLAN_META: Record<SubscriptionPlan, { name: string; icon: typeof Zap; color: string; bgColor: string }> = {
  FREE: { name: 'Gratuito', icon: Zap, color: 'text-slate-500', bgColor: 'bg-slate-100 dark:bg-slate-800' },
  BASIC: { name: 'Básico', icon: Rocket, color: 'text-blue-500', bgColor: 'bg-blue-50 dark:bg-blue-900/20' },
  PREMIUM: { name: 'Premium', icon: Crown, color: 'text-amber-500', bgColor: 'bg-amber-50 dark:bg-amber-900/20' },
  ENTERPRISE: { name: 'Empresarial', icon: Building2, color: 'text-purple-500', bgColor: 'bg-purple-50 dark:bg-purple-900/20' },
}

const DEFAULT_FEATURES: Record<SubscriptionPlan, string[]> = {
  FREE: ['Cardápio Digital', 'Até 50 pedidos/mês'],
  BASIC: ['Cardápio Digital', 'Até 200 pedidos/mês', 'Notificações WhatsApp', 'Suporte por Chat'],
  PREMIUM: ['Cardápio Digital', 'Pedidos Ilimitados', 'Integração PDV', 'Suporte Prioritário 24/7'],
  ENTERPRISE: ['Cardápio Digital', 'Pedidos Ilimitados', 'Integração PDV', 'Suporte Prioritário 24/7', 'Manager Dedicado'],
}

export default async function AdminPlansPage() {
  const settings = await prisma.globalSettings.findUnique({ where: { key: 'global' }, select: { integrations: true } })
  const planConfig = ((settings?.integrations as Record<string, unknown> | null)?.planConfig ?? {}) as Record<string, Record<string, unknown>>

  const [tenantsByPlan] = await Promise.all([
    prisma.tenant.groupBy({
      by: ['subscriptionPlan'],
      _count: { _all: true },
    }),
  ])

  const countByPlan = Object.fromEntries(tenantsByPlan.map((r) => [r.subscriptionPlan, r._count._all]))

  const plans = Object.keys(PLAN_META) as SubscriptionPlan[]

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">Planos e Limites</h1>
        <p className="text-slate-500 dark:text-slate-400 mt-1">
          Configure preços, limites e benefícios de cada nível de assinatura. As alterações refletem no cálculo de MRR do dashboard.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        {plans.map((plan) => {
          const meta = PLAN_META[plan]
          const config = planConfig[plan] ?? {}
          const priceBrl = typeof config.priceBrl === 'number' ? config.priceBrl : PLATFORM_PLAN_MONTHLY_BRL[plan]
          const features = Array.isArray(config.features) ? (config.features as string[]) : DEFAULT_FEATURES[plan]
          const maxOrders = typeof config.maxOrders === 'number' ? config.maxOrders : null
          const tenantCount = countByPlan[plan] ?? 0
          const Icon = meta.icon

          return (
            <div key={plan} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
              <div className="p-6 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between mb-4">
                  <div className={`p-2 rounded-lg ${meta.bgColor}`}>
                    <Icon size={24} className={meta.color} />
                  </div>
                  <span className="text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-500 px-2 py-1 rounded-full">
                    {tenantCount} lojistas
                  </span>
                </div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">{meta.name}</h3>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-2xl font-bold text-slate-900 dark:text-white">
                    R$ {priceBrl.toFixed(2).replace('.', ',')}
                  </span>
                  <span className="text-sm text-slate-500">/mês</span>
                </div>
                {maxOrders && (
                  <p className="text-xs text-slate-500 mt-1">Máx. {maxOrders} pedidos/mês</p>
                )}
              </div>

              <div className="p-6 flex-1">
                <ul className="space-y-2 mb-4">
                  {features.map((f, i) => (
                    <li key={i} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-green-500 shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-6 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800">
                <PlanConfigEditor
                  plan={plan}
                  initialPrice={priceBrl}
                  initialFeatures={features}
                  initialMaxOrders={maxOrders}
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
