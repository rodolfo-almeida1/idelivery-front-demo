'use client'

import { useState, useEffect } from 'react'
import { Store, Pause, Play } from 'lucide-react'
import { toast } from '@/hooks/useToast'
import { useRouter } from 'next/navigation'

interface StoreStatusToggleProps {
  compact?: boolean
}

export function StoreStatusToggle({ compact = false }: StoreStatusToggleProps) {
  const router = useRouter()
  const [isBlocked, setIsBlocked] = useState(false)
  const [loading, setLoading] = useState(true)
  const [toggling, setToggling] = useState(false)

  useEffect(() => {
    fetch('/api/tenant/status')
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (data?.tenant) setIsBlocked(data.tenant.isBlocked ?? false)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const handleToggle = async () => {
    setToggling(true)
    try {
      const res = await fetch('/api/tenant/status', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isBlocked: !isBlocked }),
      })
      if (!res.ok) throw new Error('Erro')
      setIsBlocked(!isBlocked)
      toast({ title: isBlocked ? 'Loja reativada' : 'Loja pausada', variant: 'success' })
      router.refresh()
    } catch {
      toast({ title: 'Erro ao alterar status', variant: 'destructive' })
    } finally {
      setToggling(false)
    }
  }

  if (loading) return null

  if (compact) {
    return (
      <button
        onClick={handleToggle}
        disabled={toggling}
        title={isBlocked ? 'Reativar loja' : 'Pausar loja'}
        className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors ${
          isBlocked
            ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300'
            : 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300'
        }`}
      >
        {isBlocked ? (
          <>
            <Pause className="h-3.5 w-3.5" />
            <span>Pausada</span>
          </>
        ) : (
          <>
            <Store className="h-3.5 w-3.5" />
            <span>Aberta</span>
          </>
        )}
      </button>
    )
  }

  return (
    <button
      onClick={handleToggle}
      disabled={toggling}
      className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
        isBlocked
          ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 hover:bg-amber-200 dark:hover:bg-amber-900/50'
          : 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300 hover:bg-green-200 dark:hover:bg-green-900/50'
      }`}
    >
      {isBlocked ? (
        <>
          <Pause className="h-4 w-4 flex-shrink-0" />
          <span className="truncate">Loja pausada</span>
          <Play className="h-3.5 w-3.5 ml-auto flex-shrink-0 opacity-70" />
        </>
      ) : (
        <>
          <Store className="h-4 w-4 flex-shrink-0" />
          <span className="truncate">Loja aberta</span>
          <Pause className="h-3.5 w-3.5 ml-auto flex-shrink-0 opacity-70" />
        </>
      )}
    </button>
  )
}
