'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'

type Status = 'PENDING' | 'APPROVED' | 'REJECTED'

export function AffiliateApplicationStatusActions({
  applicationId,
  currentStatus,
}: {
  applicationId: string
  currentStatus: Status
}) {
  const router = useRouter()
  const [loading, setLoading] = useState<Status | null>(null)

  async function updateStatus(status: Status) {
    setLoading(status)
    try {
      const res = await fetch(`/api/admin/affiliate-applications/${applicationId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || 'Não foi possível atualizar status')
        return
      }
      toast.success(`Solicitação marcada como ${status}.`)
      router.refresh()
    } catch {
      toast.error('Erro de rede ao atualizar status.')
    } finally {
      setLoading(null)
    }
  }

  return (
    <div className="flex gap-2">
      <button
        type="button"
        disabled={!!loading || currentStatus === 'APPROVED'}
        className="rounded-lg border border-emerald-300 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
        onClick={() => updateStatus('APPROVED')}
      >
        {loading === 'APPROVED' ? 'Salvando…' : 'Aprovar'}
      </button>
      <button
        type="button"
        disabled={!!loading || currentStatus === 'REJECTED'}
        className="rounded-lg border border-red-300 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
        onClick={() => updateStatus('REJECTED')}
      >
        {loading === 'REJECTED' ? 'Salvando…' : 'Rejeitar'}
      </button>
    </div>
  )
}
