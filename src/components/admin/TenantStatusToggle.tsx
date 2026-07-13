'use client'

import { useState } from 'react'
import { Power, PowerOff, Loader2 } from 'lucide-react'
import { updateTenantStatus } from '@/server/actions/admin'
import { TenantStatus } from '@prisma/client'
import { toast } from 'sonner'

interface TenantStatusToggleProps {
  tenantId: string
  currentStatus: TenantStatus
  variant?: 'default' | 'menuItem'
  onAction?: () => void
}

export function TenantStatusToggle({ tenantId, currentStatus, variant = 'default', onAction }: TenantStatusToggleProps) {
  const [loading, setLoading] = useState(false)
  const isActive = currentStatus === 'ACTIVE'

  const handleToggle = async () => {
    if (!confirm(`Tem certeza que deseja ${isActive ? 'suspender' : 'ativar'} esta loja?`)) {
      return
    }

    setLoading(true)
    try {
      const newStatus = isActive ? TenantStatus.INACTIVE : TenantStatus.ACTIVE
      const result = await updateTenantStatus(tenantId, newStatus)
      
      if (result.success) {
        toast.success(`Loja ${isActive ? 'suspensa' : 'ativada'} com sucesso!`)
        onAction?.()
      } else {
        toast.error(result.error || 'Erro ao atualizar status')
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
        onClick={handleToggle}
        disabled={loading}
        className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors font-medium disabled:opacity-50 ${
          isActive 
            ? 'text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-900/20' 
            : 'text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20'
        }`}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : isActive ? (
          <PowerOff size={16} />
        ) : (
          <Power size={16} />
        )}
        {isActive ? 'Suspender Loja' : 'Ativar Loja'}
      </button>
    )
  }

  return (
    <button 
      onClick={handleToggle}
      disabled={loading}
      title={isActive ? 'Suspender Loja' : 'Ativar Loja'}
      className={`p-2 rounded-lg transition-colors disabled:opacity-50 ${
        isActive 
          ? 'text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-900/20' 
          : 'text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20'
      }`}
    >
      {loading ? (
        <Loader2 className="h-4.5 w-4.5 animate-spin" />
      ) : isActive ? (
        <PowerOff size={18} />
      ) : (
        <Power size={18} />
      )}
    </button>
  )
}
