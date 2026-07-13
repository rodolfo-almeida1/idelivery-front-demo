'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'

export function AffiliateActiveToggle({
  profileId,
  initialActive,
}: {
  profileId: string
  initialActive: boolean
}) {
  const router = useRouter()
  const [active, setActive] = useState(initialActive)
  const [loading, setLoading] = useState(false)

  async function toggle() {
    setLoading(true)
    const next = !active
    try {
      const res = await fetch(`/api/admin/affiliates/${profileId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: next }),
      })
      if (!res.ok) {
        const data = await res.json()
        toast.error(data.error || 'Erro ao atualizar')
        return
      }
      setActive(next)
      toast.success(next ? 'Afiliado ativado' : 'Afiliado desativado')
      router.refresh()
    } catch {
      toast.error('Erro de rede')
    } finally {
      setLoading(false)
    }
  }

  return (
    <button
      type="button"
      disabled={loading}
      onClick={toggle}
      className={`relative inline-flex h-7 w-12 shrink-0 rounded-full border transition-colors ${
        active
          ? 'bg-emerald-600 border-emerald-600'
          : 'bg-slate-200 dark:bg-slate-700 border-slate-300 dark:border-slate-600'
      } ${loading ? 'opacity-60' : ''}`}
      aria-pressed={active}
    >
      <span
        className={`inline-block h-5 w-5 mt-0.5 rounded-full bg-white shadow transition-transform ${
          active ? 'translate-x-6 ml-0.5' : 'translate-x-1'
        }`}
      />
    </button>
  )
}
