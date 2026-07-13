'use client'

import { useEffect, useState } from 'react'
import { X, CheckSquare, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/hooks/useToast'
import type { StarterCatalogItem } from '@/lib/catalog/starter-catalogs'
import { createProductsFromStarterCatalog } from '@/server/actions/product'
import { useTenantId } from '@/contexts/TenantContext'

type RowState = { selected: boolean; price: string }

type CategoryStarterModalProps = {
  open: boolean
  onClose: () => void
  categoryId: string
  categoryName: string
  title: string
  subtitle?: string
  items: StarterCatalogItem[]
  onSuccess?: () => void
}

function parseMoneyInput(raw: string): number | null {
  const s = raw.trim().replace(',', '.')
  if (!s) return null
  const n = Number(s)
  if (!Number.isFinite(n) || n < 0) return null
  return Math.round(n * 100) / 100
}

export function CategoryStarterModal({
  open,
  onClose,
  categoryId,
  categoryName,
  title,
  subtitle,
  items,
  onSuccess,
}: CategoryStarterModalProps) {
  const tenantId = useTenantId()
  const [saving, setSaving] = useState(false)
  const [rows, setRows] = useState<Record<string, RowState>>({})
  const [bulkPrice, setBulkPrice] = useState('')

  useEffect(() => {
    if (!open) return
    const m: Record<string, RowState> = {}
    for (const it of items) {
      m[it.id] = { selected: true, price: '' }
    }
    setRows(m)
    setBulkPrice('')
  }, [open, items])

  const setRow = (id: string, patch: Partial<RowState>) => {
    setRows((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }))
  }

  const allSelected = items.length > 0 && items.every((it) => rows[it.id]?.selected)
  const toggleAll = () => {
    const next = !allSelected
    setRows((prev) => {
      const out = { ...prev }
      for (const it of items) {
        out[it.id] = { ...out[it.id], selected: next }
      }
      return out
    })
  }

  const applyBulkPrice = () => {
    const p = parseMoneyInput(bulkPrice)
    if (p == null) {
      toast({ title: 'Digite um preço válido para aplicar', variant: 'destructive' })
      return
    }
    const formatted = String(p)
    setRows((prev) => {
      const out = { ...prev }
      for (const it of items) {
        if (out[it.id]?.selected) {
          out[it.id] = { ...out[it.id], price: formatted }
        }
      }
      return out
    })
    toast({ title: 'Preço aplicado aos itens selecionados', variant: 'success' })
  }

  const handleSubmit = async () => {
    const payload: { name: string; description?: string | null; image?: string | null; price: number }[] = []
    for (const it of items) {
      const st = rows[it.id]
      if (!st?.selected) continue
      const price = parseMoneyInput(st.price)
      if (price == null) {
        toast({
          title: 'Preço obrigatório',
          description: `Informe o preço de "${it.name}" ou desmarque o item.`,
          variant: 'destructive',
        })
        return
      }
      payload.push({
        name: it.name,
        description: it.description ?? null,
        image: it.image,
        price,
      })
    }
    if (payload.length === 0) {
      toast({ title: 'Selecione ao menos um item com preço', variant: 'destructive' })
      return
    }

    setSaving(true)
    try {
      const result = await createProductsFromStarterCatalog(categoryId, payload, tenantId || undefined)
      if (result.error) {
        toast({ title: result.error, variant: 'destructive' })
        return
      }
      toast({
        title: `${result.created} produto(s) adicionados`,
        description: `Categoria: ${categoryName}`,
        variant: 'success',
      })
      onSuccess?.()
      onClose()
    } finally {
      setSaving(false)
    }
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50">
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 w-full max-w-lg max-h-[90vh] flex flex-col">
        <div className="flex items-start justify-between gap-3 p-4 border-b border-gray-200 dark:border-gray-700 shrink-0">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">{title}</h2>
            {subtitle ? (
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => !saving && onClose()}
            className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 border-b border-gray-100 dark:border-gray-700 space-y-2 shrink-0">
          <button
            type="button"
            onClick={toggleAll}
            className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-2"
          >
            {allSelected ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4" />}
            {allSelected ? 'Desmarcar todos' : 'Selecionar todos'}
          </button>
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-[140px]">
              <Label htmlFor="bulk-price" className="text-xs">
                Preço padrão (opcional)
              </Label>
              <Input
                id="bulk-price"
                inputMode="decimal"
                placeholder="Ex: 9.90"
                value={bulkPrice}
                onChange={(e) => setBulkPrice(e.target.value)}
                className="mt-1 dark:bg-gray-700 dark:border-gray-600"
              />
            </div>
            <Button type="button" variant="outline" size="sm" className="mb-0.5" onClick={applyBulkPrice}>
              Aplicar aos selecionados
            </Button>
          </div>
        </div>

        <div className="overflow-y-auto flex-1 p-4 space-y-2">
          {items.map((it) => {
            const st = rows[it.id] ?? { selected: false, price: '' }
            return (
              <div
                key={it.id}
                className={`flex gap-3 rounded-lg border p-2.5 transition-colors ${
                  st.selected
                    ? 'border-blue-200 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/20'
                    : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setRow(it.id, { selected: !st.selected })}
                  className="shrink-0 mt-1 text-blue-600 dark:text-blue-400"
                  aria-pressed={st.selected}
                >
                  {st.selected ? <CheckSquare className="h-5 w-5" /> : <Square className="h-5 w-5" />}
                </button>
                <div className="shrink-0 w-12 h-12 rounded-md bg-gray-100 dark:bg-gray-700 overflow-hidden flex items-center justify-center">
                  {it.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={it.image} alt="" className="w-full h-full object-contain p-1" />
                  ) : (
                    <span className="text-[10px] text-gray-400 text-center px-1">Sem foto</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 dark:text-white leading-tight">{it.name}</p>
                  {it.description ? (
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{it.description}</p>
                  ) : null}
                  <div className="mt-2">
                    <Label htmlFor={`price-${it.id}`} className="text-xs text-gray-600 dark:text-gray-400">
                      Seu preço (R$)
                    </Label>
                    <Input
                      id={`price-${it.id}`}
                      inputMode="decimal"
                      placeholder="0,00"
                      value={st.price}
                      onChange={(e) => setRow(it.id, { price: e.target.value })}
                      disabled={!st.selected}
                      className="mt-0.5 h-8 text-sm dark:bg-gray-700 dark:border-gray-600"
                    />
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        <div className="p-4 border-t border-gray-200 dark:border-gray-700 flex flex-wrap gap-2 shrink-0">
          <Button type="button" variant="outline" className="flex-1" onClick={() => !saving && onClose()} disabled={saving}>
            Agora não
          </Button>
          <Button type="button" className="flex-1 bg-blue-500 hover:bg-blue-600" onClick={() => void handleSubmit()} disabled={saving}>
            {saving ? 'Salvando...' : 'Adicionar à categoria'}
          </Button>
        </div>
      </div>
    </div>
  )
}
