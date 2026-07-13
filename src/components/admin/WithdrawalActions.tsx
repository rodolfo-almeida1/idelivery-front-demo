'use client'

import { useState } from 'react'
import { Check, X, Loader2 } from 'lucide-react'
import { approveWithdrawal, rejectWithdrawal } from '@/server/actions/admin'
import { toast } from 'sonner'

interface WithdrawalActionsProps {
  withdrawalId: string
  status: string
}

export function WithdrawalActions({ withdrawalId, status }: WithdrawalActionsProps) {
  const [loading, setLoading] = useState(false)

  if (status !== 'PENDING') return null

  const handleApprove = async () => {
    if (
      !confirm(
        'Deseja aprovar este saque? Se o envio PIX automático (Money Out) estiver ativo nas integrações, o Mercado Pago será acionado agora; caso contrário, marque como concluído para controle interno e pague manualmente se necessário.'
      )
    )
      return
    
    setLoading(true)
    try {
      const result = await approveWithdrawal(withdrawalId)
      if (result.success) {
        if (result.warning) {
          toast.warning(result.warning, { duration: 10000 })
        } else {
          toast.success('Saque aprovado com sucesso!')
        }
      } else {
        toast.error(result.error || 'Erro ao aprovar saque')
      }
    } catch (error) {
      toast.error('Erro de conexão')
    } finally {
      setLoading(false)
    }
  }

  const handleReject = async () => {
    const reason = prompt('Informe o motivo da rejeição:')
    if (!reason) return

    setLoading(true)
    try {
      const result = await rejectWithdrawal(withdrawalId, reason)
      if (result.success) {
        toast.success('Saque rejeitado.')
      } else {
        toast.error(result.error || 'Erro ao rejeitar saque')
      }
    } catch (error) {
      toast.error('Erro de conexão')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex items-center justify-end gap-2">
      <button
        onClick={handleApprove}
        disabled={loading}
        className="p-2 bg-green-50 text-green-600 hover:bg-green-100 rounded-lg transition-colors disabled:opacity-50"
        title="Aprovar Saque"
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check size={18} />}
      </button>
      <button
        onClick={handleReject}
        disabled={loading}
        className="p-2 bg-red-50 text-red-600 hover:bg-red-100 rounded-lg transition-colors disabled:opacity-50"
        title="Rejeitar Saque"
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <X size={18} />}
      </button>
    </div>
  )
}
