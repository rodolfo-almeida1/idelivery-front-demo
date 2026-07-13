'use client'

import { useState } from 'react'
import { Loader2, Settings2, X, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { upsertPlanConfig } from '@/server/actions/admin'

interface Props {
  plan: string
  initialPrice: number
  initialFeatures: string[]
  initialMaxOrders: number | null
}

export function PlanConfigEditor({ plan, initialPrice, initialFeatures, initialMaxOrders }: Props) {
  const [open, setOpen] = useState(false)
  const [price, setPrice] = useState(String(initialPrice))
  const [maxOrders, setMaxOrders] = useState(initialMaxOrders != null ? String(initialMaxOrders) : '')
  const [features, setFeatures] = useState<string[]>(initialFeatures)
  const [newFeature, setNewFeature] = useState('')
  const [busy, setBusy] = useState(false)

  const handleSave = async () => {
    const priceBrl = parseFloat(price.replace(',', '.'))
    if (!Number.isFinite(priceBrl) || priceBrl < 0) {
      toast.error('Preço inválido.')
      return
    }
    const maxOrd = maxOrders ? parseInt(maxOrders) : undefined

    setBusy(true)
    try {
      const r = await upsertPlanConfig(plan, {
        priceBrl,
        features: features.filter(Boolean),
        maxOrders: maxOrd,
      })
      if (!r.success) {
        toast.error(r.error || 'Erro ao salvar.')
        return
      }
      toast.success(`Plano ${plan} atualizado.`)
      setOpen(false)
    } catch {
      toast.error('Erro de conexão.')
    } finally {
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full py-2 text-sm font-bold text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-white dark:hover:bg-slate-800 transition-all inline-flex items-center justify-center gap-1.5"
      >
        <Settings2 className="h-3.5 w-3.5" />
        Editar plano
      </button>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Editando {plan}</p>
        <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-600">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div>
        <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">Preço (R$/mês)</label>
        <input
          type="text"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className="w-full px-3 py-1.5 text-sm rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none"
          placeholder="129.99"
        />
      </div>

      <div>
        <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">Máx. pedidos/mês (vazio = ilimitado)</label>
        <input
          type="number"
          value={maxOrders}
          onChange={(e) => setMaxOrders(e.target.value)}
          className="w-full px-3 py-1.5 text-sm rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none"
          placeholder="200"
        />
      </div>

      <div>
        <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">Benefícios</label>
        <ul className="space-y-1 mb-2">
          {features.map((f, i) => (
            <li key={i} className="flex items-center gap-2">
              <input
                value={f}
                onChange={(e) => {
                  const next = [...features]
                  next[i] = e.target.value
                  setFeatures(next)
                }}
                className="flex-1 px-2 py-1 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:ring-1 focus:ring-blue-500 outline-none"
              />
              <button onClick={() => setFeatures(features.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-500">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-1">
          <input
            value={newFeature}
            onChange={(e) => setNewFeature(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newFeature.trim()) {
                setFeatures([...features, newFeature.trim()])
                setNewFeature('')
              }
            }}
            className="flex-1 px-2 py-1 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:ring-1 focus:ring-blue-500 outline-none"
            placeholder="Novo benefício..."
          />
          <button
            onClick={() => { if (newFeature.trim()) { setFeatures([...features, newFeature.trim()]); setNewFeature('') } }}
            className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            <Plus className="h-3.5 w-3.5 text-slate-600" />
          </button>
        </div>
      </div>

      <button
        onClick={handleSave}
        disabled={busy}
        className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
      >
        {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        Salvar alterações
      </button>
    </div>
  )
}
