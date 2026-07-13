'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import {
  menuEditorCardList,
  menuEditorContent,
  menuEditorSearchInput,
} from '@/lib/menu/menu-editor-styles'
import { cn } from '@/lib/utils'
import { CheckCircle2, AlertCircle, Loader2, Minus, Package, Plus, Search, TrendingUp } from 'lucide-react'
import { toast as sonnerToast } from 'sonner'
import { toast } from '@/hooks/useToast'
import Image from 'next/image'

type StockItem = {
  id: string
  name: string
  image: string | null
  isActive: boolean
  trackStock: boolean
  stockQty: number | null
  categoryName: string
  typeLabel: string
}

type StockStats = {
  total: number
  tracked: number
  activeTracked: number
  inactiveTracked: number
  totalQty: number
}

type Filter = 'all' | 'active' | 'inactive'

export function MenuEditorProductStockPane() {
  const [items, setItems] = useState<StockItem[]>([])
  const [stats, setStats] = useState<StockStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [savingId, setSavingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/menu-editor/stock')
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

  const patchStock = async (
    productId: string,
    patch: { trackStock?: boolean; stockQty?: number },
    options?: { notifyQtyUpdated?: boolean }
  ) => {
    setSavingId(productId)
    try {
      const res = await fetch('/api/menu-editor/stock', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, ...patch }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro')
      setItems((prev) =>
        prev.map((p) =>
          p.id === productId
            ? {
                ...p,
                trackStock: data.product?.trackStock ?? p.trackStock,
                stockQty: data.product?.stockQty ?? p.stockQty,
              }
            : p
        )
      )
      if (options?.notifyQtyUpdated) {
        sonnerToast.success('Quantidade atualizada com sucesso', {
          position: 'bottom-center',
          duration: 5000,
          closeButton: true,
        })
      }
      void load()
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    } finally {
      setSavingId(null)
    }
  }

  const updateQuantity = (productId: string, stockQty: number) => {
    void patchStock(productId, { stockQty }, { notifyQtyUpdated: true })
  }

  const filtered = items.filter((p) => {
    if (filter === 'active' && !p.trackStock) return false
    if (filter === 'inactive' && p.trackStock) return false
    if (search.trim()) {
      const q = search.toLowerCase()
      return p.name.toLowerCase().includes(q) || p.categoryName.toLowerCase().includes(q)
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
            placeholder="Buscar produtos…"
            className={cn(menuEditorSearchInput, 'dark:!bg-gray-800')}
          />
        </div>
      </div>

      <div className={cn(menuEditorContent, 'flex-1 overflow-y-auto')}>
        <div className="mb-4 rounded-xl border border-blue-100 bg-blue-50/80 px-4 py-3 text-sm text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
          Ative o controle de estoque em cada produto. A venda baixa automaticamente a quantidade
          disponível.
        </div>

        {stats ? (
          <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total de itens"
              value={String(stats.total)}
              sub="Produtos no cardápio"
              icon={<Package className="h-5 w-5 text-gray-500" />}
            />
            <StatCard
              label="Com estoque"
              value={String(stats.tracked)}
              sub="Em controle"
              icon={<CheckCircle2 className="h-5 w-5 text-emerald-600" />}
            />
            <StatCard
              label="Sem controle"
              value={String(stats.total - stats.tracked)}
              sub="Estoque desativado"
              icon={<AlertCircle className="h-5 w-5 text-red-500" />}
            />
            <StatCard
              label="Qtd. total"
              value={String(stats.totalQty)}
              sub="Unidades em estoque"
              icon={<TrendingUp className="h-5 w-5 text-blue-600" />}
            />
          </div>
        ) : null}

        <div className="mb-4 flex flex-wrap gap-2">
          {(
            [
              { id: 'all' as Filter, label: 'Todos' },
              { id: 'active' as Filter, label: 'Com estoque' },
              { id: 'inactive' as Filter, label: 'Sem controle' },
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
          <p className="py-12 text-center text-sm text-gray-500">Nenhum item encontrado.</p>
        ) : (
          <ul className={menuEditorCardList}>
            {filtered.map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center gap-3 rounded-lg border border-gray-200 bg-white px-3 py-3 dark:border-gray-600 dark:bg-gray-800/80"
              >
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-gray-100 bg-gray-50">
                  {p.image ? (
                    <Image src={p.image} alt="" fill className="object-cover" sizes="48px" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-gray-300">
                      <Package className="h-5 w-5" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">{p.name}</p>
                  <p className="text-xs text-gray-500">
                    {p.trackStock ? 'Ativo' : 'Inativo'} · {p.categoryName} · {p.typeLabel}
                  </p>
                </div>
                {p.trackStock ? (
                  <StockQuantityControl
                    value={p.stockQty ?? 0}
                    disabled={savingId === p.id}
                    onChange={(qty) => updateQuantity(p.id, qty)}
                  />
                ) : (
                  <button
                    type="button"
                    disabled={savingId === p.id}
                    onClick={() => void patchStock(p.id, { trackStock: true, stockQty: 0 })}
                    className="flex flex-col items-center gap-1"
                    aria-label="Ativar controle de estoque"
                  >
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                      Estoque
                    </span>
                    <span className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 text-gray-400 dark:border-gray-600 dark:text-gray-500">
                      <Plus className="h-4 w-4" strokeWidth={1.75} />
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  role="switch"
                  aria-checked={p.trackStock}
                  disabled={savingId === p.id}
                  onClick={() => void patchStock(p.id, { trackStock: !p.trackStock, stockQty: 0 })}
                  className={cn(
                    'relative h-6 w-11 shrink-0 rounded-full transition-colors',
                    p.trackStock ? 'bg-blue-600' : 'bg-gray-300'
                  )}
                >
                  <span
                    className={cn(
                      'absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform',
                      p.trackStock ? 'translate-x-5' : ''
                    )}
                  />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function StockQuantityControl({
  value,
  disabled,
  onChange,
}: {
  value: number
  disabled?: boolean
  onChange: (next: number) => void
}) {
  const [draft, setDraft] = useState(String(value))

  useEffect(() => {
    setDraft(String(value))
  }, [value])

  const commitDraft = () => {
    const parsed = draft.trim() === '' ? 0 : Number.parseInt(draft, 10)
    const next = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
    setDraft(String(next))
    if (next !== value) onChange(next)
  }

  const step = (delta: number) => {
    const next = Math.max(0, value + delta)
    setDraft(String(next))
    if (next !== value) onChange(next)
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">
        Estoque
      </span>
      <div
        className={cn(
          'flex h-9 min-w-[108px] items-center rounded-full border border-gray-200 bg-white px-1 dark:border-gray-600 dark:bg-gray-800',
          disabled && 'pointer-events-none opacity-60'
        )}
      >
        <button type="button" disabled={disabled} onClick={() => step(-1)} className="flex h-7 w-8 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100">
          <Minus className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          disabled={disabled}
          value={draft}
          onChange={(e) => setDraft(e.target.value.replace(/\D/g, ''))}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commitDraft()
              e.currentTarget.blur()
            }
          }}
          className="h-7 w-10 shrink-0 bg-transparent text-center text-sm font-semibold text-gray-900 focus:outline-none dark:text-white"
        />
        <button type="button" disabled={disabled} onClick={() => step(1)} className="flex h-7 w-8 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100">
          <Plus className="h-3.5 w-3.5" strokeWidth={2} />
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
