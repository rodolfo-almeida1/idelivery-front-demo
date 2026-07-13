'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Loader2, Minus, Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { isWaiterNativeSurface, useSalaoSurface } from '@/contexts/SalaoSurfaceContext'
import {
  waiterNativeModalHeaderClass,
  waiterNativeOverlayClass,
  waiterNativePanelClass,
} from '@/lib/presencial/waiter-native-chrome'
import { SalaoCatalogProductImage } from '@/components/salao/SalaoCatalogProductImage'
import { cn } from '@/lib/utils'
import { formatCurrency } from '@/lib/utils/format'
import {
  buildSalaoComandaLine,
  type SalaoComandaProduct,
} from '@/lib/presencial/salao-comanda-item-build'
import { mesaQrHasComplexGroupPricing } from '@/lib/presencial/mesa-qr-item-build'

export type SalaoProductCustomizeResult = {
  productId: string
  quantity: number
  variantIds: string[]
  extraIds: string[]
  notes: string | null
  unitPrice: number
  displayName: string
}

type LoadedProduct = SalaoComandaProduct & {
  description?: string | null
  image?: string | null
  buildYourOwnRecheiosLabel?: string | null
  category: { id: string; name: string; pizzaMultiFlavorEnabled?: boolean }
}

type Props = {
  productId: string
  categoryName?: string
  onClose: () => void
  onConfirm: (result: SalaoProductCustomizeResult) => void | Promise<void>
  busy?: boolean
}

function parseBuildGroups(raw: unknown): Array<{
  key: string
  name: string
  minRequired?: number | null
  maxIncluded?: number | null
}> {
  if (!Array.isArray(raw)) return []
  return raw
    .map((g: unknown) => {
      const row = g as Record<string, unknown>
      return {
        key: String(row?.key || ''),
        name: String(row?.name || 'Grupo'),
        minRequired: row?.minRequired != null ? Number(row.minRequired) : null,
        maxIncluded: row?.maxIncluded != null ? Number(row.maxIncluded) : null,
      }
    })
    .filter((g) => g.key)
}

export function SalaoProductCustomizeModal({
  productId,
  categoryName,
  onClose,
  onConfirm,
  busy,
}: Props) {
  const surface = useSalaoSurface()
  const native = isWaiterNativeSurface(surface)
  const [product, setProduct] = useState<LoadedProduct | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [selectedVariants, setSelectedVariants] = useState<string[]>([])
  const [selectedExtras, setSelectedExtras] = useState<Record<string, number>>({})
  const [notes, setNotes] = useState('')
  const [qty, setQty] = useState(1)
  const [submitError, setSubmitError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setLoadError(null)
    void (async () => {
      try {
        const res = await fetch(`/api/presencial/products/${productId}`, { cache: 'no-store' })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || 'Erro ao carregar produto')
        if (cancelled) return
        const p = data.product as LoadedProduct
        setProduct(p)
        setSelectedVariants([])
        setSelectedExtras({})
        setNotes('')
        setQty(1)
        setSubmitError(null)
      } catch (e) {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : 'Erro ao carregar')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [productId])

  const recheiosLabel = product?.buildYourOwnRecheiosLabel?.trim() || 'Recheios'
  const buildGroups = useMemo(
    () => (product ? parseBuildGroups(product.buildYourOwnCustomGroups) : []),
    [product]
  )

  const variantGroups = useMemo(() => {
    if (!product) return []
    const map = new Map<string, typeof product.variants>()
    for (const v of product.variants) {
      const key = v.variantGroup?.trim() || 'Opção'
      const list = map.get(key) ?? []
      list.push(v)
      map.set(key, list)
    }
    return [...map.entries()]
  }, [product])

  const simpleExtras = useMemo(
    () => product?.extras.filter((e) => e.kind !== 'GROUP' && e.kind !== 'RECHEIO' && e.kind !== 'EXTRA') ?? [],
    [product]
  )

  const groupExtras = useMemo(() => {
    if (!product) return []
    const map = new Map<string, typeof product.extras>()
    for (const e of product.extras) {
      if (e.kind !== 'GROUP') continue
      const key = e.groupKey?.trim() || e.name
      const list = map.get(key) ?? []
      list.push(e)
      map.set(key, list)
    }
    return [...map.entries()]
  }, [product])

  const buildRecheios = useMemo(
    () => product?.extras.filter((e) => e.kind === 'RECHEIO' || (!e.kind && product.isBuildYourOwn)) ?? [],
    [product]
  )

  const buildAdicionais = useMemo(
    () => product?.extras.filter((e) => e.kind === 'EXTRA') ?? [],
    [product]
  )

  const extraIdsFlat = useMemo(() => {
    const ids: string[] = []
    for (const [id, count] of Object.entries(selectedExtras)) {
      for (let i = 0; i < count; i++) ids.push(id)
    }
    return ids
  }, [selectedExtras])

  const preview = useMemo(() => {
    if (!product) return null
    try {
      return buildSalaoComandaLine(product, {
        quantity: qty,
        variantIds: selectedVariants,
        extraIds: extraIdsFlat,
        notes,
      })
    } catch {
      return null
    }
  }, [product, qty, selectedVariants, extraIdsFlat, notes])

  const toggleVariant = (groupName: string, variantId: string) => {
    if (!product) return
    const group = variantGroups.find(([k]) => k === groupName)?.[1] ?? []
    const groupIds = new Set(group.map((v) => v.id))
    setSelectedVariants((prev) => [
      ...prev.filter((id) => !groupIds.has(id)),
      variantId,
    ])
  }

  const setExtraQty = (id: string, next: number, groupKey?: string) => {
    setSelectedExtras((prev) => {
      const copy = { ...prev }
      if (next <= 0) {
        delete copy[id]
      } else {
        copy[id] = Math.min(99, next)
      }
      if (groupKey) {
        const group = groupExtras.find(([k]) => k === groupKey)?.[1] ?? []
        for (const e of group) {
          if (e.id !== id) delete copy[e.id]
        }
        copy[id] = 1
      }
      return copy
    })
  }

  const handleConfirm = useCallback(async () => {
    if (!product || busy) return
    setSubmitError(null)
    try {
      const built = buildSalaoComandaLine(product, {
        quantity: qty,
        variantIds: selectedVariants,
        extraIds: extraIdsFlat,
        notes,
      })
      await onConfirm({
        productId: product.id,
        quantity: qty,
        variantIds: selectedVariants,
        extraIds: extraIdsFlat,
        notes: built.notes,
        unitPrice: built.unitPrice,
        displayName: product.name,
      })
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Seleção inválida')
    }
  }, [product, busy, qty, selectedVariants, extraIdsFlat, notes, onConfirm])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  const complexGroup = product
    ? mesaQrHasComplexGroupPricing({
        id: product.id,
        name: product.name,
        price: product.price,
        variants: product.variants,
        extras: product.extras,
      })
    : false

  return (
    <div
      className={
        native
          ? waiterNativeOverlayClass('z-[75]')
          : 'fixed inset-0 z-[75] flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4 max-w-[100vw] overflow-hidden'
      }
      role="dialog"
      aria-modal
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose()
      }}
    >
      <div
        className={
          native
            ? waiterNativePanelClass('sm:max-w-lg')
            : 'bg-white dark:bg-gray-900 w-full sm:max-w-lg max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-gray-200 dark:border-gray-700 shadow-2xl overflow-hidden min-w-0'
        }
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={
            native
              ? cn(waiterNativeModalHeaderClass(), 'flex items-start justify-between gap-2 border-b-0')
              : 'shrink-0 flex items-start justify-between gap-2 px-4 py-3 border-b border-gray-200 dark:border-gray-700 bg-blue-600 text-white'
          }
        >
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-white/80">
              {categoryName || product?.category.name || 'Personalizar'}
            </p>
            <h3 className="font-bold text-lg truncate">
              {loading ? 'Carregando…' : product?.name ?? 'Produto'}
            </h3>
            {preview ? (
              <p className="text-sm font-semibold text-white/95 mt-0.5 tabular-nums">
                {formatCurrency(preview.unitPrice)}
                {qty > 1 ? ` · total ${formatCurrency(preview.totalPrice)}` : ''}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="p-2 rounded-lg bg-white/15 hover:bg-white/25 shrink-0"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto min-h-0 p-4 space-y-4">
          {loading ? (
            <div className="flex justify-center py-12 text-gray-500">
              <Loader2 className="h-8 w-8 animate-spin" />
            </div>
          ) : loadError ? (
            <p className="text-sm text-red-600 text-center py-8">{loadError}</p>
          ) : product ? (
            <>
              {product.image ? (
                <div className="relative aspect-video w-full min-h-[140px] rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800">
                  <SalaoCatalogProductImage src={product.image} alt={product.name} eager />
                </div>
              ) : null}

              {product.category.pizzaMultiFlavorEnabled ? (
                <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
                  Pizza multi-sabor — escolha tamanho e sabores abaixo.
                </p>
              ) : null}

              {complexGroup ? (
                <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
                  Grupos com quantidade: escolha uma opção por grupo.
                </p>
              ) : null}

              {variantGroups.map(([groupName, variants]) => (
                <section key={groupName}>
                  <h4 className="text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2">
                    {groupName}
                  </h4>
                  <div className="space-y-2">
                    {variants.map((v) => {
                      const active = selectedVariants.includes(v.id)
                      return (
                        <button
                          key={v.id}
                          type="button"
                          disabled={busy}
                          onClick={() => toggleVariant(groupName, v.id)}
                          className={cn(
                            'w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors',
                            active
                              ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 ring-1 ring-blue-500'
                              : 'border-gray-200 dark:border-gray-600 hover:border-blue-300'
                          )}
                        >
                          <span className="font-medium text-gray-900 dark:text-white">{v.name}</span>
                          <span className="text-xs tabular-nums text-gray-600 dark:text-gray-400 shrink-0">
                            {v.price > 0 ? `+ ${formatCurrency(v.price)}` : 'Incluso'}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </section>
              ))}

              {product.isBuildYourOwn && buildRecheios.length > 0 ? (
                <section>
                  <h4 className="text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2">
                    {recheiosLabel}
                  </h4>
                  <div className="space-y-2">
                    {buildRecheios.map((e) => (
                      <label
                        key={e.id}
                        className={cn(
                          'flex items-center gap-3 rounded-xl border px-3 py-2.5 cursor-pointer',
                          (selectedExtras[e.id] ?? 0) > 0
                            ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/30'
                            : 'border-gray-200 dark:border-gray-600',
                          e.isOutOfStock && 'opacity-50 pointer-events-none'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={(selectedExtras[e.id] ?? 0) > 0}
                          disabled={busy || e.isOutOfStock}
                          onChange={(ev) => setExtraQty(e.id, ev.target.checked ? 1 : 0)}
                          className="h-4 w-4"
                        />
                        <span className="flex-1 text-sm font-medium text-gray-900 dark:text-white">
                          {e.name}
                          {e.isOutOfStock ? (
                            <span className="ml-2 text-xs text-red-500">Em falta</span>
                          ) : null}
                        </span>
                        {e.price > 0 ? (
                          <span className="text-xs tabular-nums">+{formatCurrency(e.price)}</span>
                        ) : null}
                      </label>
                    ))}
                  </div>
                </section>
              ) : null}

              {product.isBuildYourOwn && buildAdicionais.length > 0 ? (
                <section>
                  <h4 className="text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2">
                    Adicionais
                  </h4>
                  <div className="space-y-2">
                    {buildAdicionais.map((e) => (
                      <label
                        key={e.id}
                        className={cn(
                          'flex items-center gap-3 rounded-xl border px-3 py-2.5 cursor-pointer',
                          (selectedExtras[e.id] ?? 0) > 0
                            ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/30'
                            : 'border-gray-200 dark:border-gray-600'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={(selectedExtras[e.id] ?? 0) > 0}
                          disabled={busy}
                          onChange={(ev) => setExtraQty(e.id, ev.target.checked ? 1 : 0)}
                          className="h-4 w-4"
                        />
                        <span className="flex-1 text-sm font-medium">{e.name}</span>
                        <span className="text-xs tabular-nums">+{formatCurrency(e.price)}</span>
                      </label>
                    ))}
                  </div>
                </section>
              ) : null}

              {product.isBuildYourOwn
                ? buildGroups.map((group) => {
                    const items = product.extras.filter(
                      (e) => e.kind === 'GROUP' && e.groupKey === group.key
                    )
                    if (items.length === 0) return null
                    return (
                      <section key={group.key}>
                        <h4 className="text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1">
                          {group.name}
                        </h4>
                        {group.minRequired ? (
                          <p className="text-[10px] text-gray-500 mb-2">
                            Mínimo {group.minRequired} opção(ões)
                          </p>
                        ) : null}
                        <div className="space-y-2">
                          {items.map((e) => (
                            <label
                              key={e.id}
                              className={cn(
                                'flex items-center gap-3 rounded-xl border px-3 py-2.5 cursor-pointer',
                                (selectedExtras[e.id] ?? 0) > 0
                                  ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/30'
                                  : 'border-gray-200 dark:border-gray-600'
                              )}
                            >
                              <input
                                type="checkbox"
                                checked={(selectedExtras[e.id] ?? 0) > 0}
                                disabled={busy || e.isOutOfStock}
                                onChange={(ev) => setExtraQty(e.id, ev.target.checked ? 1 : 0)}
                                className="h-4 w-4"
                              />
                              <span className="flex-1 text-sm font-medium">{e.name}</span>
                              <span className="text-xs tabular-nums">+{formatCurrency(e.price)}</span>
                            </label>
                          ))}
                        </div>
                      </section>
                    )
                  })
                : null}

              {!product.isBuildYourOwn && simpleExtras.length > 0 ? (
                <section>
                  <h4 className="text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2">
                    Adicionais
                  </h4>
                  <div className="space-y-2">
                    {simpleExtras.map((e) => (
                      <label
                        key={e.id}
                        className={cn(
                          'flex items-center gap-3 rounded-xl border px-3 py-2.5 cursor-pointer',
                          (selectedExtras[e.id] ?? 0) > 0
                            ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/30'
                            : 'border-gray-200 dark:border-gray-600'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={(selectedExtras[e.id] ?? 0) > 0}
                          disabled={busy || e.isOutOfStock}
                          onChange={(ev) => setExtraQty(e.id, ev.target.checked ? 1 : 0)}
                          className="h-4 w-4"
                        />
                        <span className="flex-1 text-sm font-medium">{e.name}</span>
                        <span className="text-xs tabular-nums">+{formatCurrency(e.price)}</span>
                      </label>
                    ))}
                  </div>
                </section>
              ) : null}

              {groupExtras.map(([groupName, items]) => (
                <section key={groupName}>
                  <h4 className="text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2">
                    {groupName}
                  </h4>
                  <div className="space-y-2">
                    {items.map((e) => (
                      <button
                        key={e.id}
                        type="button"
                        disabled={busy || e.isOutOfStock}
                        onClick={() =>
                          setExtraQty(
                            e.id,
                            (selectedExtras[e.id] ?? 0) > 0 ? 0 : 1,
                            groupName
                          )
                        }
                        className={cn(
                          'w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-sm',
                          (selectedExtras[e.id] ?? 0) > 0
                            ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40'
                            : 'border-gray-200 dark:border-gray-600'
                        )}
                      >
                        <span className="font-medium">{e.name}</span>
                        <span className="text-xs tabular-nums">+{formatCurrency(e.price)}</span>
                      </button>
                    ))}
                  </div>
                </section>
              ))}

              <section>
                <label className="text-xs font-medium text-gray-600 dark:text-gray-400 block mb-1.5">
                  Observação (opcional)
                </label>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value.slice(0, 200))}
                  placeholder="Ex.: sem cebola, bem passado…"
                  disabled={busy}
                  className="rounded-xl"
                />
              </section>

              <div className="flex items-center justify-center gap-4">
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="h-10 w-10"
                  disabled={busy || qty <= 1}
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <span className="text-xl font-bold tabular-nums w-10 text-center">{qty}</span>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="h-10 w-10"
                  disabled={busy || qty >= 99}
                  onClick={() => setQty((q) => Math.min(99, q + 1))}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>

              {submitError ? (
                <p className="text-sm text-red-600 dark:text-red-400 text-center">{submitError}</p>
              ) : null}
            </>
          ) : null}
        </div>

        <div className="shrink-0 p-4 border-t border-gray-200 dark:border-gray-700 flex gap-2 bg-gray-50/90 dark:bg-gray-900/90">
          <Button type="button" variant="outline" className="flex-1" disabled={busy} onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            className="flex-1 bg-blue-600 hover:bg-blue-700"
            disabled={busy || loading || !product || !preview}
            onClick={() => void handleConfirm()}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
            Confirmar na comanda
          </Button>
        </div>
      </div>
    </div>
  )
}
