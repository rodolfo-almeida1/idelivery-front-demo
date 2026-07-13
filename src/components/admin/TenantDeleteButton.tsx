'use client'

import { useState } from 'react'
import { Loader2, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { deleteTenantPermanently } from '@/server/actions/admin'
import { useRouter } from 'next/navigation'

export function TenantDeleteButton({
  tenantId,
  tenantSlug,
  tenantName,
}: {
  tenantId: string
  tenantSlug: string
  tenantName: string
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [typedSlug, setTypedSlug] = useState('')
  const [busy, setBusy] = useState(false)

  const handleDelete = async () => {
    if (typedSlug.trim() !== tenantSlug) {
      toast.error('Slug digitado não confere. Operação cancelada.')
      return
    }
    setBusy(true)
    try {
      const r = await deleteTenantPermanently(tenantId)
      if (!r.success) {
        toast.error(r.error || 'Erro ao excluir loja.')
        return
      }
      toast.success('Loja excluída permanentemente.')
      router.push('/admin/tenants')
    } catch {
      toast.error('Erro de conexão.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl transition-colors text-sm inline-flex items-center justify-center gap-2"
      >
        <Trash2 className="h-4 w-4" />
        Excluir Loja Permanentemente
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => !busy && setOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-red-200 dark:border-red-900/50 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-red-600">Excluir loja permanentemente</h3>
              <button onClick={() => setOpen(false)} disabled={busy}>
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl">
                <p className="text-sm font-semibold text-red-700 dark:text-red-400">
                  ⚠️ Esta ação é irreversível.
                </p>
                <p className="text-xs text-red-600 dark:text-red-400 mt-1">
                  Todos os dados da loja <strong>{tenantName}</strong> serão apagados permanentemente,
                  incluindo pedidos, produtos, clientes e configurações.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-2">
                  Para confirmar, digite o slug da loja:{' '}
                  <span className="font-mono text-slate-900 dark:text-white">{tenantSlug}</span>
                </label>
                <input
                  value={typedSlug}
                  onChange={(e) => setTypedSlug(e.target.value)}
                  placeholder={tenantSlug}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-red-500 outline-none"
                  disabled={busy}
                />
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                onClick={() => setOpen(false)}
                disabled={busy}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                onClick={handleDelete}
                disabled={busy || typedSlug.trim() !== tenantSlug}
                className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Excluir definitivamente
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
