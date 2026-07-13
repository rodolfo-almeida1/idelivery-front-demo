'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { masterChangeOrderStatus } from '@/server/actions/admin'
import { OrderStatus } from '@prisma/client'

const STATUS_OPTIONS: { value: OrderStatus; label: string }[] = [
  { value: 'PENDING', label: 'Pendente' },
  { value: 'CONFIRMED', label: 'Confirmado' },
  { value: 'PREPARING', label: 'Em preparo' },
  { value: 'READY', label: 'Pronto' },
  { value: 'OUT_FOR_DELIVERY', label: 'Saiu para entrega' },
  { value: 'DELIVERED', label: 'Entregue' },
  { value: 'CANCELLED', label: 'Cancelado' },
]

export function AdminOrderStatusChanger({
  orderId,
  currentStatus,
  tenantId: _tenantId,
}: {
  orderId: string
  currentStatus: OrderStatus
  tenantId: string
}) {
  const [value, setValue] = useState<OrderStatus>(currentStatus)
  const [busy, setBusy] = useState(false)

  const handleChange = async (newStatus: OrderStatus) => {
    if (newStatus === value) return
    if (!confirm(`Alterar status do pedido para "${STATUS_OPTIONS.find((s) => s.value === newStatus)?.label}"?`)) return

    setBusy(true)
    try {
      const r = await masterChangeOrderStatus(orderId, newStatus)
      if (!r.success) {
        toast.error(r.error || 'Erro ao alterar status.')
        return
      }
      setValue(newStatus)
      toast.success('Status atualizado.')
    } catch {
      toast.error('Erro de conexão.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative inline-flex items-center gap-1">
      {busy && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
      <select
        value={value}
        onChange={(e) => handleChange(e.target.value as OrderStatus)}
        disabled={busy}
        className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer disabled:opacity-50"
      >
        {STATUS_OPTIONS.map((s) => (
          <option key={s.value} value={s.value}>{s.label}</option>
        ))}
      </select>
    </div>
  )
}
