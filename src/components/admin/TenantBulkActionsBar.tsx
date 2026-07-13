'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { bulkManageTenantsByFilter } from '@/server/actions/admin'
import { TenantStatus, SubscriptionPlan } from '@prisma/client'

type BulkAction = 'ACTIVATE' | 'SUSPEND' | 'SET_COMMISSION'

export function TenantBulkActionsBar({
  search,
  status,
  plan,
  currentResultCount,
}: {
  search?: string
  status?: TenantStatus
  plan?: SubscriptionPlan
  currentResultCount: number
}) {
  const [loading, setLoading] = useState(false)
  const [action, setAction] = useState<BulkAction>('SUSPEND')
  const [commission, setCommission] = useState('5')

  const onApply = async () => {
    if (currentResultCount === 0) {
      toast.error('Nenhum lojista para aplicar a ação.')
      return
    }

    const actionLabel =
      action === 'ACTIVATE'
        ? 'ativar'
        : action === 'SUSPEND'
        ? 'suspender'
        : `definir comissão em ${commission}%`

    if (!confirm(`Confirmar ação em lote para ${currentResultCount} lojista(s): ${actionLabel}?`)) return

    setLoading(true)
    try {
      const payload =
        action === 'SET_COMMISSION'
          ? {
              action,
              search,
              status,
              plan,
              commissionPercent: Number(commission.replace(',', '.')),
            }
          : { action, search, status, plan }

      const result = await bulkManageTenantsByFilter(payload as any)
      if (!result.success) {
        toast.error(result.error || 'Erro ao aplicar ação em massa.')
        return
      }

      toast.success(`Ação aplicada com sucesso em ${result.affectedCount || 0} lojista(s).`)
    } catch {
      toast.error('Erro de conexão ao executar ação em massa.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 md:p-5">
      <div className="flex flex-col lg:flex-row lg:items-end gap-3 lg:gap-4">
        <div className="flex-1">
          <p className="text-sm font-bold text-slate-900 dark:text-white">Ações em Massa (resultados filtrados)</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Aplica a ação para os {currentResultCount} lojistas listados no filtro atual.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
          <select
            value={action}
            onChange={(e) => setAction(e.target.value as BulkAction)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="SUSPEND">Suspender lojas</option>
            <option value="ACTIVATE">Ativar lojas</option>
            <option value="SET_COMMISSION">Definir comissão (%)</option>
          </select>

          {action === 'SET_COMMISSION' ? (
            <input
              type="number"
              min={0}
              max={100}
              step="0.01"
              value={commission}
              onChange={(e) => setCommission(e.target.value)}
              className="w-36 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Comissão %"
            />
          ) : null}

          <button
            type="button"
            onClick={onApply}
            disabled={loading || currentResultCount === 0}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50"
          >
            {loading ? 'Aplicando...' : 'Aplicar'}
          </button>
        </div>
      </div>
    </div>
  )
}
