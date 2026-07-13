'use client'

import { useState } from 'react'
import { UserCircle, Loader2 } from 'lucide-react'
import { toast } from 'sonner'

interface ImpersonateButtonProps {
  tenantId: string
  tenantName: string
  variant?: 'default' | 'menuItem'
  onAction?: () => void
}

export function ImpersonateButton({ tenantId, tenantName, variant = 'default', onAction }: ImpersonateButtonProps) {
  const [loading, setLoading] = useState(false)

  const handleImpersonate = async () => {
    if (!confirm(`Deseja entrar no painel da loja '${tenantName}'? Você terá acesso total como se fosse o lojista.`)) {
      return
    }

    setLoading(true)
    try {
      const res = await fetch('/api/admin/impersonate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantId }),
        credentials: 'include',
      })
      const result = await res.json()

      if (result.success && result.redirect) {
        toast.success(`Acessando painel de ${tenantName}...`)
        onAction?.()
        window.location.href = result.redirect
      } else {
        toast.error(result.error || 'Erro ao tentar acessar loja')
      }
    } catch (error) {
      toast.error('Erro de conexão')
    } finally {
      setLoading(false)
    }
  }

  if (variant === 'menuItem') {
    return (
      <button 
        onClick={handleImpersonate}
        disabled={loading}
        className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-white rounded-lg transition-colors font-medium disabled:opacity-50"
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <UserCircle size={16} />
        )}
        Logar como Lojista
      </button>
    )
  }

  return (
    <button 
      onClick={handleImpersonate}
      disabled={loading}
      title="Logar como Lojista"
      className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl transition-all disabled:opacity-50"
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <UserCircle size={18} />
      )}
      Entrar na Loja
    </button>
  )
}
