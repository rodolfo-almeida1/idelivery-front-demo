'use client'

import { useState } from 'react'
import { Loader2, Save, Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { updateTenantBasicInfo } from '@/server/actions/admin'

interface Props {
  tenantId: string
  initialName: string
  initialEmail: string
  initialPhone: string | null
  initialDocument: string | null
  initialSlug: string
}

export function TenantEditForm({
  tenantId,
  initialName,
  initialEmail,
  initialPhone,
  initialDocument,
  initialSlug,
}: Props) {
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)

  const [name, setName] = useState(initialName)
  const [email, setEmail] = useState(initialEmail)
  const [phone, setPhone] = useState(initialPhone ?? '')
  const [document, setDocument] = useState(initialDocument ?? '')
  const [slug, setSlug] = useState(initialSlug)

  const handleSave = async () => {
    if (!name.trim()) { toast.error('Nome não pode ficar vazio.'); return }
    if (!email.trim()) { toast.error('E-mail não pode ficar vazio.'); return }

    setBusy(true)
    try {
      const r = await updateTenantBasicInfo(tenantId, { name, email, phone, document, slug })
      if (!r.success) {
        toast.error(r.error || 'Erro ao salvar.')
        return
      }
      toast.success('Dados atualizados com sucesso.')
      setEditing(false)
    } catch {
      toast.error('Erro de conexão.')
    } finally {
      setBusy(false)
    }
  }

  if (!editing) {
    return (
      <button
        onClick={() => setEditing(true)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
      >
        <Pencil className="h-3.5 w-3.5" />
        Editar dados
      </button>
    )
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-4">
      <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
        <Pencil className="h-4 w-4 text-blue-500" />
        Editar dados da loja
      </h3>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1">Nome da loja</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1">Slug (URL)</label>
          <input
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none font-mono"
            placeholder="minha-loja"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1">E-mail</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1">Telefone</label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none"
            placeholder="(99) 99999-9999"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-500 mb-1">CPF / CNPJ</label>
          <input
            value={document}
            onChange={(e) => setDocument(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none"
            placeholder="000.000.000-00"
          />
        </div>
      </div>

      <div className="flex items-center gap-2 pt-2">
        <button
          onClick={handleSave}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Salvar
        </button>
        <button
          onClick={() => {
            setEditing(false)
            setName(initialName)
            setEmail(initialEmail)
            setPhone(initialPhone ?? '')
            setDocument(initialDocument ?? '')
            setSlug(initialSlug)
          }}
          disabled={busy}
          className="px-3 py-2 rounded-lg text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
        >
          Cancelar
        </button>
      </div>
    </div>
  )
}
