'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Loader2, Search, SlidersHorizontal } from 'lucide-react'
import { SalaoCatalogProductImage } from '@/components/salao/SalaoCatalogProductImage'
import { isWaiterNativeSurface, useSalaoSurface } from '@/contexts/SalaoSurfaceContext'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { formatCurrency } from '@/lib/utils/format'
import type { SalaoCatalogCategory, SalaoCatalogProduct } from '@/lib/presencial/types'
import { SalaoCatalogAddSheet } from '@/components/salao/SalaoCatalogAddSheet'
import type { SalaoStagedCatalogItem } from '@/components/salao/SalaoCatalogConfirmBar'
import {
  SalaoProductCustomizeModal,
  type SalaoProductCustomizeResult,
} from '@/components/salao/SalaoProductCustomizeModal'

export type SalaoCatalogAddPayload = {
  productId: string
  quantity: number
  notes?: string | null
  variantIds?: string[]
  extraIds?: string[]
}

type CatalogProductRow = SalaoCatalogProduct & {
  categoryId: string
  categoryName: string
  pizzaMultiFlavorEnabled: boolean
}

type Props = {
  catalog: SalaoCatalogCategory[] | null
  loading?: boolean
  disabled?: boolean
  /** `staging`: seleciona na barra; `immediate`: grava direto (legado). */
  launchMode?: 'staging' | 'immediate'
  stagedProductId?: string | null
  onStage?: (item: SalaoStagedCatalogItem) => void
  onAdd?: (payload: SalaoCatalogAddPayload) => void | Promise<void>
  /** Foco automático na busca ao abrir o modal. */
  autoFocusSearch?: boolean
  /** IDs de produtos já no rascunho (destaque no grid). */
  draftProductIds?: string[]
}

export function SalaoCatalogLaunchPanel({
  catalog,
  loading,
  disabled,
  launchMode = 'staging',
  stagedProductId = null,
  draftProductIds = [],
  onStage,
  onAdd,
  autoFocusSearch = true,
}: Props) {
  const surface = useSalaoSurface()
  const native = isWaiterNativeSurface(surface)
  const [query, setQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState<string | null>(null)
  const [focusedIndex, setFocusedIndex] = useState(0)
  const [sheetProduct, setSheetProduct] = useState<CatalogProductRow | null>(null)
  const [customizeProduct, setCustomizeProduct] = useState<CatalogProductRow | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const cardRefs = useRef<(HTMLDivElement | null)[]>([])

  const useStaging = launchMode === 'staging' && Boolean(onStage)

  useEffect(() => {
    if (!catalog?.length) {
      setActiveCategory(null)
      return
    }
    if (!activeCategory || !catalog.some((c) => c.id === activeCategory)) {
      setActiveCategory(catalog[0].id)
    }
  }, [catalog, activeCategory])

  useEffect(() => {
    if (!autoFocusSearch || !catalog?.length) return
    const t = setTimeout(() => searchRef.current?.focus(), 120)
    return () => clearTimeout(t)
  }, [autoFocusSearch, catalog?.length])

  const searchNorm = query.trim().toLowerCase()

  const products = useMemo((): CatalogProductRow[] => {
    if (!catalog?.length) return []
    if (searchNorm) {
      return catalog.flatMap((cat) =>
        cat.products
          .filter((p) => p.name.toLowerCase().includes(searchNorm))
          .map((p) => ({
            ...p,
            categoryId: cat.id,
            categoryName: cat.name,
            pizzaMultiFlavorEnabled: Boolean(cat.pizzaMultiFlavorEnabled),
          }))
      )
    }
    const cat = catalog.find((c) => c.id === activeCategory) ?? catalog[0]
    return cat.products.map((p) => ({
      ...p,
      categoryId: cat.id,
      categoryName: cat.name,
      pizzaMultiFlavorEnabled: Boolean(cat.pizzaMultiFlavorEnabled),
    }))
  }, [catalog, searchNorm, activeCategory])

  useEffect(() => {
    setFocusedIndex(0)
  }, [searchNorm, activeCategory, products.length])

  useEffect(() => {
    const el = cardRefs.current[focusedIndex]
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [focusedIndex])

  const stageRow = useCallback(
    (row: CatalogProductRow, quantity: number, notes: string | null = null) => {
      if (disabled || !onStage) return
      onStage({
        productId: row.id,
        name: row.name,
        unitPrice: row.price,
        quantity,
        notes: notes?.trim() ?? '',
        categoryName: row.categoryName,
        image: row.image,
      })
    },
    [disabled, onStage]
  )

  const runAddImmediate = useCallback(
    async (payload: SalaoCatalogAddPayload) => {
      if (disabled || !onAdd) return
      await onAdd(payload)
    },
    [disabled, onAdd]
  )

  const openCustomize = (row: CatalogProductRow) => {
    setCustomizeProduct(row)
  }

  const selectRow = useCallback(
    (row: CatalogProductRow) => {
      if (row.quickAdd) {
        if (useStaging) stageRow(row, 1)
        else void runAddImmediate({ productId: row.id, quantity: 1 })
      } else {
        openCustomize(row)
      }
    },
    [useStaging, stageRow, runAddImmediate]
  )

  const openSheet = (row: CatalogProductRow) => {
    if (!row.quickAdd) {
      openCustomize(row)
      return
    }
    setSheetProduct(row)
  }

  const onCustomizeConfirm = async (result: SalaoProductCustomizeResult) => {
    if (disabled) return
    const payload: SalaoCatalogAddPayload = {
      productId: result.productId,
      quantity: result.quantity,
      notes: result.notes,
      variantIds: result.variantIds.length ? result.variantIds : undefined,
      extraIds: result.extraIds.length ? result.extraIds : undefined,
    }
    if (useStaging && onStage) {
      onStage({
        productId: result.productId,
        name: result.displayName,
        unitPrice: result.unitPrice,
        quantity: result.quantity,
        notes: result.notes ?? '',
        categoryName: customizeProduct?.categoryName,
        variantIds: result.variantIds,
        extraIds: result.extraIds,
        image: customizeProduct?.image,
      })
      setCustomizeProduct(null)
      return
    }
    await runAddImmediate(payload)
    setCustomizeProduct(null)
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (sheetProduct || customizeProduct) {
        if (e.key === 'Escape' && !disabled) {
          e.preventDefault()
          setSheetProduct(null)
          setCustomizeProduct(null)
        }
        return
      }

      const tag = (e.target as HTMLElement)?.tagName
      const inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'

      if (products.length > 0 && !inField && e.key >= '1' && e.key <= '9' && !e.metaKey && !e.ctrlKey) {
        const idx = parseInt(e.key, 10) - 1
        if (idx < products.length) {
          e.preventDefault()
          setFocusedIndex(idx)
          selectRow(products[idx])
        }
        return
      }

      if (products.length === 0) return

      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setFocusedIndex((i) => Math.min(i + 1, products.length - 1))
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setFocusedIndex((i) => Math.max(i - 1, 0))
        return
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
        if (inField && (e.target as HTMLElement) !== searchRef.current) return
        e.preventDefault()
        const row = products[focusedIndex]
        if (row) selectRow(row)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [sheetProduct, customizeProduct, products, focusedIndex, disabled, selectRow])

  if (loading && !catalog) {
    return (
      <p className="text-sm text-gray-500 flex items-center gap-2 py-8">
        <Loader2 className="h-4 w-4 animate-spin" />
        Cardápio…
      </p>
    )
  }

  if (!catalog?.length) {
    return <p className="text-sm text-gray-500 py-4">Nenhum produto disponível.</p>
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 gap-3">
      <div className="relative shrink-0">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 pointer-events-none" />
        <Input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar item pelo nome…"
          className="pl-9 h-11 rounded-xl bg-gray-50 dark:bg-gray-900/60 border-gray-200 dark:border-gray-600 text-base"
          disabled={disabled}
          autoComplete="off"
        />
      </div>
      <p className="text-[10px] text-gray-500 dark:text-gray-400 shrink-0">
        {useStaging
          ? native
          ? 'Toque adiciona ao rascunho · 1–9 atalho · Abra o rascunho embaixo para lançar'
          : 'Toque no item · 1–9 atalho · Enter seleciona · Confirme na barra abaixo'
          : '↑↓ destaca · Enter adiciona'}
      </p>

      {!searchNorm ? (
        <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none shrink-0 sticky top-0 z-[1] bg-white/90 dark:bg-gray-900/90 backdrop-blur-sm py-0.5">
          {catalog.map((cat) => (
            <button
              key={cat.id}
              type="button"
              disabled={disabled}
              onClick={() => setActiveCategory(cat.id)}
              className={cn(
                'shrink-0 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors',
                activeCategory === cat.id
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:border-blue-300'
              )}
            >
              {cat.name}
            </button>
          ))}
        </div>
      ) : (
        <p className="text-xs text-gray-500 dark:text-gray-400 shrink-0">
          {products.length === 0
            ? `Nenhum item para "${query.trim()}"`
            : `${products.length} item(ns) em todo o cardápio`}
        </p>
      )}

      <div
        className={cn(
          'grid gap-2 flex-1 min-h-[180px] overflow-y-auto overscroll-y-contain pr-0.5 pb-2',
          native ? 'grid-cols-2' : searchNorm ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4'
        )}
      >
        {products.map((p, index) => {
          const hotkey = index < 9 ? index + 1 : null
          const isStaged =
            stagedProductId === p.id || draftProductIds.includes(p.id)
          const isFocused = focusedIndex === index
          return (
            <div
              key={`${p.categoryId}-${p.id}`}
              ref={(el) => {
                cardRefs.current[index] = el
              }}
              className={cn(
                'flex flex-col rounded-xl overflow-hidden transition-all',
                native
                  ? 'border border-gray-700/80 bg-gray-900/40'
                  : 'border border-gray-200 dark:border-gray-600',
                isStaged && 'ring-2 ring-blue-500 border-blue-500',
                isFocused && !isStaged && (native ? 'ring-2 ring-blue-400' : 'ring-2 ring-blue-400 ring-offset-1'),
                disabled && 'opacity-50'
              )}
            >
              <button
                type="button"
                disabled={disabled}
                onClick={() => (p.quickAdd ? selectRow(p) : openSheet(p))}
                onDoubleClick={() => openSheet(p)}
                className="group flex flex-col flex-1 text-left"
              >
                <div
                  className={cn(
                    'relative w-full overflow-hidden bg-gray-200 dark:bg-gray-800',
                    native ? 'aspect-[4/5] min-h-[140px]' : 'aspect-square'
                  )}
                >
                  {hotkey != null ? (
                    <span className="absolute top-1.5 left-1.5 z-[2] flex h-6 w-6 items-center justify-center rounded-md bg-black/75 text-[11px] font-black text-white">
                      {hotkey}
                    </span>
                  ) : null}
                  <SalaoCatalogProductImage
                    src={p.image}
                    alt={p.name}
                    eager={native && index < 8}
                    className="transition group-hover:scale-[1.02]"
                  />
                  {!p.quickAdd ? (
                    <span className="absolute top-1.5 right-1.5 z-[2] flex items-center gap-0.5 rounded-md bg-amber-500/95 px-1.5 py-0.5 text-[9px] font-bold text-white">
                      <SlidersHorizontal className="h-3 w-3" />
                      Opções
                    </span>
                  ) : null}
                  <div className="absolute inset-x-0 bottom-0 z-[2] bg-gradient-to-t from-black/85 via-black/50 to-transparent pt-8 pb-1.5 px-2 pointer-events-none">
                    {searchNorm && !native ? (
                      <p className="text-[10px] font-medium text-blue-200 truncate mb-0.5">
                        {p.categoryName}
                      </p>
                    ) : null}
                    <p
                      className={cn(
                        'font-semibold leading-snug line-clamp-2',
                        native ? 'text-[11px] text-white' : 'text-sm text-white'
                      )}
                    >
                      {p.name}
                    </p>
                    <p className="text-[11px] font-bold tabular-nums text-blue-200 mt-0.5">
                      {formatCurrency(p.price)}
                    </p>
                  </div>
                </div>
                {!native ? (
                  <div className="p-2.5 min-h-[3rem]">
                    {searchNorm ? (
                      <p className="text-[10px] font-medium text-blue-600 dark:text-blue-400 truncate mb-0.5">
                        {p.categoryName}
                      </p>
                    ) : null}
                    <p className="font-semibold text-sm text-gray-900 dark:text-white line-clamp-2 leading-snug">
                      {p.name}
                    </p>
                  </div>
                ) : null}
              </button>
              {!useStaging && p.quickAdd ? (
                <div className="flex gap-1 p-1.5 pt-0 border-t border-gray-100 dark:border-gray-800">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="flex-1 h-8 text-xs font-bold"
                    disabled={disabled}
                    onClick={() => void runAddImmediate({ productId: p.id, quantity: 1 })}
                  >
                    +1
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="flex-1 h-8 text-xs font-bold"
                    disabled={disabled}
                    onClick={() => void runAddImmediate({ productId: p.id, quantity: 2 })}
                  >
                    +2
                  </Button>
                </div>
              ) : null}
            </div>
          )
        })}
      </div>

      {!searchNorm && products.length === 0 ? (
        <p className="text-sm text-gray-500">Nenhum produto nesta categoria.</p>
      ) : null}

      {sheetProduct ? (
        <SalaoCatalogAddSheet
          product={sheetProduct}
          categoryName={sheetProduct.categoryName}
          busy={disabled}
          onClose={() => setSheetProduct(null)}
          onConfirm={async (quantity, notes) => {
            if (useStaging) stageRow(sheetProduct, quantity, notes)
            else
              await runAddImmediate({
                productId: sheetProduct.id,
                quantity,
                notes,
              })
            setSheetProduct(null)
          }}
        />
      ) : null}

      {customizeProduct ? (
        <SalaoProductCustomizeModal
          productId={customizeProduct.id}
          categoryName={customizeProduct.categoryName}
          busy={disabled}
          onClose={() => setCustomizeProduct(null)}
          onConfirm={onCustomizeConfirm}
        />
      ) : null}
    </div>
  )
}
