'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, X, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { approveAffiliatePayout, rejectAffiliatePayout } from '@/server/actions/admin'

export function AffiliatePayoutActions({ payoutId, status }: { payoutId: string; status: string }) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  if (status !== 'PENDING') return null

  const handleApprove = async () => {
    if (!confirm('Marcar este pagamento ao afiliado como concluído?')) return
    setLoading(true)
    try {
      const result = await approveAffiliatePayout(payoutId)
      if (result.success) {
        toast.success('Saque de afiliado aprovado.')
        router.refresh()
      } else toast.error(result.error || 'Erro')
    } catch {
      toast.error('Erro de conexão')
    } finally {
      setLoading(false)
    }
  }

  const handleReject = async () => {
    const reason = prompt('Motivo da rejeição:')
    if (!reason) return
    setLoading(true)
    try {
      const result = await rejectAffiliatePayout(payoutId, reason)
      if (result.success) {
        toast.success('Pedido rejeitado.')
        router.refresh()
      } else toast.error(result.error || 'Erro')
    } catch {
      toast.error('Erro de conexão')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex items-center justify-end gap-2">
      <button
        type="button"
        onClick={handleApprove}
        disabled={loading}
        className="p-2 bg-green-50 text-green-600 hover:bg-green-100 rounded-lg transition-colors disabled:opacity-50"
        title="Aprovar"
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check size={18} />}
      </button>
      <button
        type="button"
        onClick={handleReject}
        disabled={loading}
        className="p-2 bg-red-50 text-red-600 hover:bg-red-100 rounded-lg transition-colors disabled:opacity-50"
        title="Rejeitar"
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <X size={18} />}
      </button>
    </div>
  )
}
