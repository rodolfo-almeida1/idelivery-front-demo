'use client'

/**
 * Gerencia Tamanhos, Bordas e Massas da categoria pizza inline.
 * Salva direto em category.defaultOptionGroups via PUT /api/categories/[id].
 * Tamanhos ficam em category.suggestedSizeVariants — por ora exibimos como referência
 * derivada dos produtos já cadastrados (não editável aqui, apenas visível).
 */

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MenuEditorMoneyInput } from './MenuEditorMoneyInput'
import { toast } from '@/hooks/useToast'
import { parseMoneyMaskDisplay } from '@/lib/utils/currency-input-mask'
import {
  parsePizzaOptionItemsFromGroup,
  pizzaOptionRowToDisplay,
} from '@/lib/menu/pizza-option-config'
import {
  GripVertical,
  Loader2,
  Plus,
  Save,
  Trash2,
} from 'lucide-react'
import type { MenuEditorCategoryMeta } from '@/lib/menu/menu-editor-tabs'
import type { StoredOptionGroup } from '@/lib/menu/menu-templates'

type Props = {
  category: MenuEditorCategoryMeta
  pane: 'bordas' | 'massas' | 'complementos'
  onSaved?: () => void
}

type OptionItem = {
  id: string
  name: string
  price: string
  status: 'ACTIVE' | 'INACTIVE'
}

function uid() {
  return Math.random().toString(36).slice(2, 10)
}

const PANE_META = {
  bordas: {
    groupKey: 'borda',
    title: 'Bordas',
    columnLabel: 'Borda',
    addLabel: 'Adicionar nova borda',
    namePlaceholder: 'Ex.: Catupiry',
  },
  massas: {
    groupKey: 'massa',
    title: 'Massas',
    columnLabel: 'Massa',
    addLabel: 'Adicionar nova massa',
    namePlaceholder: 'Ex.: Tradicional',
  },
  complementos: {
    groupKey: 'adicionais',
    title: 'Complementos',
    columnLabel: 'Complemento',
    addLabel: 'Adicionar novo complemento',
    namePlaceholder: 'Ex.: Bacon',
  },
}

export function MenuEditorPizzaOptionsPane({ category, pane, onSaved }: Props) {
  const meta = PANE_META[pane]
  const [items, setItems] = useState<OptionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [legacyHint, setLegacyHint] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(
        `/api/menu-editor/pizza-options?categoryId=${encodeURIComponent(category.id)}&groupKey=${encodeURIComponent(meta.groupKey)}`,
        { cache: 'no-store' }
      )
      const data = await res.json().catch(() => ({}))
      if (res.ok && Array.isArray(data.items)) {
        setItems(data.items)
        const legacy = Boolean(data.legacyOnly)
        setLegacyHint(legacy)
        setDirty(legacy)
        return
      }

      const groups = Array.isArray(category.defaultOptionGroups)
        ? (category.defaultOptionGroups as StoredOptionGroup[])
        : []
      const group = groups.find((g) => g.key === meta.groupKey)
      const existing = parsePizzaOptionItemsFromGroup(group).map(pizzaOptionRowToDisplay)
      setItems(existing.length > 0 ? existing : [])
      setLegacyHint(false)
      setDirty(false)
    } catch {
      const groups = Array.isArray(category.defaultOptionGroups)
        ? (category.defaultOptionGroups as StoredOptionGroup[])
        : []
      const group = groups.find((g) => g.key === meta.groupKey)
      setItems(parsePizzaOptionItemsFromGroup(group).map(pizzaOptionRowToDisplay))
      setLegacyHint(false)
      setDirty(false)
    } finally {
      setLoading(false)
    }
  }, [category, meta.groupKey])

  useEffect(() => {
    void load()
  }, [load])

  const saveGroups = async (nextItems: OptionItem[]) => {
    setSaving(true)
    try {
      const payloadItems = nextItems
        .filter((i) => i.name.trim())
        .map((i, index) => ({
          id: i.id,
          name: i.name.trim(),
          price: parseMoneyMaskDisplay(i.price),
          status: i.status,
          order: index,
        }))

      const res = await fetch('/api/menu-editor/pizza-options', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categoryId: category.id,
          groupKey: meta.groupKey,
          groupTitle: meta.title,
          items: payloadItems,
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Erro ao salvar')
      }
      toast({ title: `${meta.title} salvas!` })
      setDirty(false)
      onSaved?.()
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  const updateItem = (idx: number, patch: Partial<OptionItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)))
    setDirty(true)
  }

  const addItem = () => {
    setItems((prev) => [...prev, { id: uid(), name: '', price: '0,00', status: 'ACTIVE' }])
    setDirty(true)
  }

  const removeItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx))
    setDirty(true)
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {legacyHint ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
          Estas opções vêm do cardápio antigo (cadastradas nos sabores). Clique em{' '}
          <strong>Salvar {meta.title.toLowerCase()}</strong> para fixá-las nesta aba e editar com tranquilidade.
        </p>
      ) : null}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
        {/* Header */}
        <div className="grid grid-cols-[1fr_auto_auto_auto] gap-2 border-b border-gray-100 bg-gray-50 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:bg-gray-800/60">
          <span>{meta.columnLabel}</span>
          <span className="w-28 text-center">Preço</span>
          <span className="w-20 text-center">Status</span>
          <span className="w-8" />
        </div>

        {items.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-gray-500">
            Nenhum item. Adicione abaixo.
          </p>
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {items.map((item, idx) => (
              <li
                key={item.id}
                className="grid grid-cols-[auto_1fr_auto_auto_auto] items-center gap-1.5 px-2 py-2.5 sm:gap-2 sm:px-3"
              >
                <GripVertical className="h-4 w-4 shrink-0 text-gray-300" />
                <Input
                  value={item.name}
                  onChange={(e) => updateItem(idx, { name: e.target.value })}
                  placeholder={meta.namePlaceholder}
                  className="h-8 text-sm"
                />
                <div className="flex w-28 items-center rounded-md border border-gray-300 dark:border-gray-600">
                  <MenuEditorMoneyInput
                    value={item.price}
                    onChange={(next) => updateItem(idx, { price: next })}
                    prefixClassName="px-1.5 py-1 text-xs"
                    inputClassName="h-8 text-sm"
                  />
                </div>
                <select
                  value={item.status}
                  onChange={(e) => updateItem(idx, { status: e.target.value as 'ACTIVE' | 'INACTIVE' })}
                  className="h-8 rounded-md border border-gray-300 bg-white px-2 text-xs dark:border-gray-600 dark:bg-gray-900"
                >
                  <option value="ACTIVE">Ativo</option>
                  <option value="INACTIVE">Inativo</option>
                </select>
                <button
                  type="button"
                  onClick={() => removeItem(idx)}
                  className="text-red-400 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={addItem}
          className="w-full border-dashed border-blue-300 text-blue-700 hover:border-blue-500 hover:bg-blue-50"
        >
          <Plus className="mr-1 h-4 w-4" />
          {meta.addLabel}
        </Button>
        {dirty ? (
          <Button
            type="button"
            onClick={() => void saveGroups(items)}
            disabled={saving}
            className="bg-green-600 text-white hover:bg-green-700"
          >
            {saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Save className="mr-1 h-4 w-4" />}
            Salvar {meta.title.toLowerCase()}
          </Button>
        ) : null}
      </div>
    </div>
  )
}
