'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { updateTenantCommission } from '@/server/actions/admin'

export function TenantCommissionEditor({
  tenantId,
  defaultCommissionPercent,
}: {
  tenantId: string
  defaultCommissionPercent: number
}) {
  const [loading, setLoading] = useState(false)
  const [commission, setCommission] = useState(defaultCommissionPercent.toFixed(2))

  const handleSave = async () => {
    const parsed = Number(commission.replace(',', '.'))
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      toast.error('Informe uma comissão válida entre 0 e 100.')
      return
    }

    setLoading(true)
    try {
      const result = await updateTenantCommission(tenantId, parsed)
      if (result.success) {
        toast.success('Comissão atualizada com sucesso.')
      } else {
        toast.error(result.error || 'Erro ao atualizar comissão.')
      }
    } catch {
      toast.error('Erro de conexão ao atualizar comissão.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex gap-2">
      <input
        type="number"
        step="0.01"
        min={0}
        max={100}
        value={commission}
        onChange={(e) => setCommission(e.target.value)}
        className="flex-1 px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500"
      />
      <button
        type="button"
        disabled={loading}
        onClick={handleSave}
        className="px-4 py-2 bg-slate-900 dark:bg-slate-700 text-white text-sm font-bold rounded-xl disabled:opacity-50"
      >
        {loading ? 'Salvando...' : 'Salvar'}
      </button>
    </div>
  )
}
