'use client'

import { useState, useRef, useEffect } from 'react'
import { 
  MoreVertical, 
  Eye, 
  Trash2,
  Loader2
} from 'lucide-react'
import Link from 'next/link'
import { TenantStatus } from '@prisma/client'
import { ImpersonateButton } from './ImpersonateButton'
import { TenantStatusToggle } from './TenantStatusToggle'
import { deleteTenantPermanently } from '@/server/actions/admin'
import { toast } from 'sonner'

interface TenantActionsProps {
  tenantId: string
  tenantName: string
  tenantSlug: string
  currentStatus: TenantStatus
}

export function TenantActions({ tenantId, tenantName, tenantSlug, currentStatus }: TenantActionsProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  const handleDeleteTenant = async () => {
    const firstConfirm = confirm(
      `Tem certeza que deseja excluir permanentemente a loja "${tenantName}"?\n\nEsta ação apaga todos os dados vinculados e não pode ser desfeita.`
    )
    if (!firstConfirm) return

    const secondConfirm = confirm(
      'Confirma novamente a exclusão permanente?\n\nTodos os pedidos, produtos, clientes e demais dados da loja serão removidos.'
    )
    if (!secondConfirm) return

    const typedSlug = window.prompt(
      `Para confirmar, digite o slug da loja exatamente como está abaixo:\n\n${tenantSlug}`
    )
    if (typedSlug === null) return
    if (typedSlug.trim() !== tenantSlug) {
      toast.error('Slug incorreto. Exclusão cancelada.')
      return
    }

    setDeleting(true)
    try {
      const result = await deleteTenantPermanently(tenantId)
      if (!result.success) {
        toast.error(result.error || 'Não foi possível excluir o lojista.')
        return
      }
      toast.success('Lojista excluído com sucesso.')
      setIsOpen(false)
    } catch {
      toast.error('Erro de conexão ao excluir lojista.')
    } finally {
      setDeleting(false)
    }
  }

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  return (
    <div className="relative" ref={menuRef}>
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className={`p-2 rounded-lg transition-colors ${
          isOpen 
            ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white' 
            : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50'
        }`}
      >
        <MoreVertical size={18} />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 z-50 py-2 animate-in fade-in zoom-in duration-150 origin-top-right">
          <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 mb-1">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Ações da Loja</p>
            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{tenantName}</p>
          </div>

          <Link 
            href={`/admin/tenants/${tenantId}`}
            className="flex items-center gap-2.5 px-3 py-2 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
            onClick={() => setIsOpen(false)}
          >
            <Eye size={16} />
            Ver detalhes completos
          </Link>

          <div className="px-1 py-1">
            <ImpersonateButton 
              tenantId={tenantId} 
              tenantName={tenantName} 
              variant="menuItem" 
              onAction={() => setIsOpen(false)}
            />
          </div>

          <div className="px-1 py-1 border-t border-slate-100 dark:border-slate-800 mt-1">
            <TenantStatusToggle 
              tenantId={tenantId} 
              currentStatus={currentStatus} 
              variant="menuItem"
              onAction={() => setIsOpen(false)}
            />
          </div>

          <div className="px-1 py-1 border-t border-slate-100 dark:border-slate-800 mt-1">
            <button 
              disabled={deleting}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors font-medium"
              onClick={handleDeleteTenant}
            >
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 size={16} />}
              {deleting ? 'Excluindo...' : 'Excluir Lojista'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
