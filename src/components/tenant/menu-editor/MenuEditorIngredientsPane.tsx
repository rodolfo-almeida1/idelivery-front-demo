'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import {
  menuEditorCardList,
  menuEditorContent,
  menuEditorSearchInput,
} from '@/lib/menu/menu-editor-styles'
import { cn } from '@/lib/utils'
import {
  AlertCircle,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Minus,
  Plus,
  Search,
  Trash2,
  TrendingUp,
} from 'lucide-react'
import { toast as sonnerToast } from 'sonner'
import { toast } from '@/hooks/useToast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { INGREDIENT_UNITS, formatIngredientQty } from '@/lib/inventory/ingredient-units'

type IngredientItem = {
  id: string
  name: string
  unit: string
  trackStock: boolean
  stockQty: number
  lowStockThreshold: number | null
  isActive: boolean
  recipeCount: number
  isLowStock: boolean
}

type IngredientStats = {
  total: number
  active: number
  tracked: number
  lowStock: number
  totalQty: number
}

type Filter = 'all' | 'active' | 'low'

export function MenuEditorIngredientsPane() {
  const [items, setItems] = useState<IngredientItem[]>([])
  const [stats, setStats] = useState<IngredientStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [savingId, setSavingId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newUnit, setNewUnit] = useState('UN')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/menu-editor/ingredients')
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro')
      setItems(Array.isArray(data.items) ? data.items : [])
      setStats(data.stats ?? null)
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const patchIngredient = async (
    id: string,
    patch: Record<string, unknown>,
    options?: { notifyQtyUpdated?: boolean }
  ) => {
    setSavingId(id)
    try {
      const res = await fetch(`/api/menu-editor/ingredients/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro')
      setItems((prev) =>
        prev.map((p) => (p.id === id ? { ...p, ...data.ingredient, isLowStock: p.isLowStock } : p))
      )
      if (options?.notifyQtyUpdated) {
        sonnerToast.success('Quantidade atualizada', { position: 'bottom-center' })
      }
      void load()
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    } finally {
      setSavingId(null)
    }
  }

  const createIngredient = async () => {
    const name = newName.trim()
    if (!name) {
      toast({ title: 'Informe o nome do insumo', variant: 'destructive' })
      return
    }
    setCreating(true)
    try {
      const res = await fetch('/api/menu-editor/ingredients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, unit: newUnit, trackStock: true, stockQty: 0 }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro')
      setNewName('')
      sonnerToast.success('Insumo criado', { position: 'bottom-center' })
      void load()
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    } finally {
      setCreating(false)
    }
  }

  const deleteIngredient = async (id: string, name: string) => {
    if (!window.confirm(`Excluir o insumo "${name}"? Produtos com ficha técnica perderão essa referência.`)) {
      return
    }
    setSavingId(id)
    try {
      const res = await fetch(`/api/menu-editor/ingredients/${id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro')
      void load()
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    } finally {
      setSavingId(null)
    }
  }

  const filtered = items.filter((p) => {
    if (filter === 'active' && !p.isActive) return false
    if (filter === 'low' && !p.isLowStock) return false
    if (search.trim()) {
      const q = search.toLowerCase()
      return p.name.toLowerCase().includes(q)
    }
    return true
  })

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="shrink-0 border-b border-gray-100 bg-white px-5 py-3 dark:border-gray-700 dark:bg-gray-800">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar insumos…"
            className={cn(menuEditorSearchInput, 'dark:!bg-gray-800')}
          />
        </div>
      </div>

      <div className={cn(menuEditorContent, 'flex-1 overflow-y-auto')}>
        <div className="mb-4 rounded-xl border border-amber-100 bg-amber-50/80 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          Cadastre matérias-primas e vincule na ficha técnica de cada produto. A venda baixa
          automaticamente produto e insumos.
        </div>

        <div className="mb-4 flex flex-wrap items-end gap-2 rounded-xl border border-gray-200 bg-white p-3 dark:border-gray-600 dark:bg-gray-800">
          <div className="min-w-[180px] flex-1">
            <label className="text-xs font-medium text-gray-500">Novo insumo</label>
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ex.: Farinha de trigo"
              className="mt-1"
              onKeyDown={(e) => {
                if (e.key === 'Enter') void createIngredient()
              }}
            />
          </div>
          <div className="w-36">
            <label className="text-xs font-medium text-gray-500">Unidade</label>
            <select
              value={newUnit}
              onChange={(e) => setNewUnit(e.target.value)}
              className="mt-1 h-10 w-full rounded-md border border-gray-300 bg-white px-2 text-sm dark:border-gray-600 dark:bg-gray-800"
            >
              {INGREDIENT_UNITS.map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </select>
          </div>
          <Button type="button" disabled={creating} onClick={() => void createIngredient()}>
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Adicionar'}
          </Button>
        </div>

        {stats ? (
          <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total de insumos"
              value={String(stats.total)}
              sub="Cadastrados"
              icon={<FlaskConical className="h-5 w-5 text-gray-500" />}
            />
            <StatCard
              label="Ativos"
              value={String(stats.active)}
              sub="Em uso"
              icon={<CheckCircle2 className="h-5 w-5 text-emerald-600" />}
            />
            <StatCard
              label="Estoque baixo"
              value={String(stats.lowStock)}
              sub="Atenção"
              icon={<AlertCircle className="h-5 w-5 text-amber-500" />}
            />
            <StatCard
              label="Qtd. total"
              value={String(Math.round(stats.totalQty * 100) / 100)}
              sub="Soma dos estoques"
              icon={<TrendingUp className="h-5 w-5 text-blue-600" />}
            />
          </div>
        ) : null}

        <div className="mb-4 flex flex-wrap gap-2">
          {(
            [
              { id: 'all' as Filter, label: 'Todos' },
              { id: 'active' as Filter, label: 'Ativos' },
              { id: 'low' as Filter, label: 'Estoque baixo' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={cn(
                'rounded-full px-4 py-1.5 text-sm font-medium',
                filter === f.id
                  ? 'bg-blue-600 text-white'
                  : 'border border-gray-200 text-gray-600 dark:border-gray-600 dark:text-gray-300'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
          </div>
        ) : filtered.length === 0 ? (
          <p className="py-12 text-center text-sm text-gray-500">Nenhum insumo encontrado.</p>
        ) : (
          <ul className={menuEditorCardList}>
            {filtered.map((ing) => (
              <li
                key={ing.id}
                className="flex flex-wrap items-center gap-3 rounded-lg border border-gray-200 bg-white px-3 py-3 dark:border-gray-600 dark:bg-gray-800/80"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-gray-100 bg-amber-50 text-amber-600 dark:border-gray-600 dark:bg-amber-950/30">
                  <FlaskConical className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                    {ing.name}
                  </p>
                  <p className="text-xs text-gray-500">
                    {ing.isActive ? 'Ativo' : 'Inativo'} · {ing.recipeCount} produto(s) ·{' '}
                    {INGREDIENT_UNITS.find((u) => u.value === ing.unit)?.label ?? ing.unit}
                    {ing.isLowStock ? ' · estoque baixo' : ''}
                  </p>
                </div>
                {ing.trackStock ? (
                  <IngredientQtyControl
                    value={ing.stockQty}
                    unit={ing.unit}
                    disabled={savingId === ing.id}
                    onChange={(qty) => void patchIngredient(ing.id, { stockQty: qty }, { notifyQtyUpdated: true })}
                  />
                ) : (
                  <span className="text-xs text-gray-400">Sem controle</span>
                )}
                <button
                  type="button"
                  role="switch"
                  aria-checked={ing.trackStock}
                  disabled={savingId === ing.id}
                  onClick={() => void patchIngredient(ing.id, { trackStock: !ing.trackStock })}
                  className={cn(
                    'relative h-6 w-11 shrink-0 rounded-full transition-colors',
                    ing.trackStock ? 'bg-blue-600' : 'bg-gray-300'
                  )}
                  title="Controle de estoque"
                >
                  <span
                    className={cn(
                      'absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform',
                      ing.trackStock ? 'translate-x-5' : ''
                    )}
                  />
                </button>
                <button
                  type="button"
                  disabled={savingId === ing.id}
                  onClick={() => void deleteIngredient(ing.id, ing.name)}
                  className="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                  aria-label="Excluir insumo"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function IngredientQtyControl({
  value,
  unit,
  disabled,
  onChange,
}: {
  value: number
  unit: string
  disabled?: boolean
  onChange: (next: number) => void
}) {
  const [draft, setDraft] = useState(String(value))

  useEffect(() => {
    setDraft(String(value))
  }, [value])

  const commitDraft = () => {
    const parsed = draft.trim() === '' ? 0 : Number.parseFloat(draft.replace(',', '.'))
    const next = Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 1000) / 1000 : 0
    setDraft(String(next))
    if (next !== value) onChange(next)
  }

  const step = (delta: number) => {
    const next = Math.max(0, Math.round((value + delta) * 1000) / 1000)
    setDraft(String(next))
    if (next !== value) onChange(next)
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
        {formatIngredientQty(value, unit)}
      </span>
      <div
        className={cn(
          'flex h-9 min-w-[120px] items-center rounded-full border border-gray-200 bg-white px-1 dark:border-gray-600 dark:bg-gray-800',
          disabled && 'pointer-events-none opacity-60'
        )}
      >
        <button type="button" disabled={disabled} onClick={() => step(-1)} className="flex h-7 w-8 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100">
          <Minus className="h-3.5 w-3.5" />
        </button>
        <input
          type="text"
          inputMode="decimal"
          disabled={disabled}
          value={draft}
          onChange={(e) => setDraft(e.target.value.replace(/[^\d.,]/g, ''))}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commitDraft()
              e.currentTarget.blur()
            }
          }}
          className="h-7 w-14 shrink-0 bg-transparent text-center text-sm font-semibold text-gray-900 focus:outline-none dark:text-white"
        />
        <button type="button" disabled={disabled} onClick={() => step(1)} className="flex h-7 w-8 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100">
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}

function StatCard({
  label,
  value,
  sub,
  icon,
}: {
  label: string
  value: string
  sub: string
  icon: ReactNode
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-600 dark:bg-gray-800">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs text-gray-500">{label}</p>
          <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">{value}</p>
          <p className="text-xs text-gray-500">{sub}</p>
        </div>
        {icon}
      </div>
    </div>
  )
}
