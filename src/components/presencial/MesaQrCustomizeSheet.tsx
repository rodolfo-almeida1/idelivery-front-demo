'use client'

import { useEffect, useMemo, useState } from 'react'
import { Minus, Plus, X } from 'lucide-react'
import { formatCurrency } from '@/lib/utils/format'
import { cn } from '@/lib/utils'
import {
  buildMesaQrComandaItem,
  mesaQrHasComplexGroupPricing,
  type MesaQrProductForBuild,
} from '@/lib/presencial/mesa-qr-item-build'
import type { PublicMenuCatalogCategory } from '@/lib/menu/load-public-menu-catalog'

type CatalogProduct = PublicMenuCatalogCategory['products'][number]

type ThemeSlice = {
  cardBg: string
  cardBorder: string
  textPrimary: string
  textSecondary: string
  textMuted: string
  accentColor: string
  inputBg: string
  inputBorder: string
}

export type MesaQrCustomizeResult = {
  productId: string
  name: string
  quantity: number
  unitPrice: number
  variantIds: string[]
  extraIds: string[]
  notes: string
}

type Props = {
  product: CatalogProduct
  category: PublicMenuCatalogCategory
  theme: ThemeSlice
  onClose: () => void
  onConfirm: (result: MesaQrCustomizeResult) => void
}

function toBuildProduct(product: CatalogProduct): MesaQrProductForBuild {
  return {
    id: product.id,
    name: product.name,
    price: product.price,
    variants: (product.variants ?? []).map((v) => ({
      id: v.id,
      name: v.name,
      price: v.price,
      variantGroup: v.variantGroup,
    })),
    extras: (product.extras ?? []).map((e) => ({
      id: e.id,
      name: e.name,
      price: e.price,
      kind: e.kind,
      groupKey: e.groupKey,
      maxQuantity: e.maxQuantity,
    })),
  }
}

export function MesaQrCustomizeSheet({ product, category, theme, onClose, onConfirm }: Props) {
  const buildProduct = useMemo(() => toBuildProduct(product), [product])
  const complexGroup = mesaQrHasComplexGroupPricing(buildProduct)

  const variantGroups = useMemo(() => {
    const map = new Map<string, typeof buildProduct.variants>()
    for (const v of buildProduct.variants) {
      const key = v.variantGroup?.trim() || 'Opção'
      const list = map.get(key) ?? []
      list.push(v)
      map.set(key, list)
    }
    return [...map.entries()]
  }, [buildProduct.variants])

  const simpleExtras = useMemo(
    () => buildProduct.extras.filter((e) => e.kind !== 'GROUP'),
    [buildProduct.extras]
  )

  const groupExtras = useMemo(() => {
    const map = new Map<string, typeof buildProduct.extras>()
    for (const e of buildProduct.extras) {
      if (e.kind !== 'GROUP') continue
      const key = e.groupKey?.trim() || e.name
      const list = map.get(key) ?? []
      list.push(e)
      map.set(key, list)
    }
    return [...map.entries()]
  }, [buildProduct.extras])

  const [variantIds, setVariantIds] = useState<string[]>([])
  const [extraIds, setExtraIds] = useState<string[]>([])
  const [notes, setNotes] = useState('')
  const [qty, setQty] = useState(1)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setVariantIds([])
    setExtraIds([])
    setNotes('')
    setQty(1)
    setError(null)
  }, [product.id])

  const preview = useMemo(() => {
    try {
      return buildMesaQrComandaItem(buildProduct, {
        productId: product.id,
        quantity: qty,
        variantIds,
        extraIds,
        notes,
      })
    } catch {
      return null
    }
  }, [buildProduct, product.id, qty, variantIds, extraIds, notes])

  const toggleVariant = (groupKey: string, variantId: string) => {
    const group = variantGroups.find(([k]) => k === groupKey)?.[1] ?? []
    const ids = group.map((v) => v.id)
    setVariantIds((prev) => [...prev.filter((id) => !ids.includes(id)), variantId])
  }

  const toggleExtra = (id: string, groupKey?: string) => {
    setExtraIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id)
      if (groupKey) {
        const group = groupExtras.find(([k]) => k === groupKey)?.[1] ?? []
        const groupIds = new Set(group.map((e) => e.id))
        return [...prev.filter((x) => !groupIds.has(x)), id]
      }
      return [...prev, id]
    })
  }

  const handleConfirm = () => {
    if (complexGroup) {
      setError('Este item tem personalização avançada. Peça ao garçom.')
      return
    }
    if (category.pizzaMultiFlavorEnabled) {
      setError('Pizza com vários sabores — peça ao garçom.')
      return
    }
    try {
      const built = buildMesaQrComandaItem(buildProduct, {
        productId: product.id,
        quantity: qty,
        variantIds,
        extraIds,
        notes,
      })
      onConfirm({
        productId: product.id,
        name: product.name,
        quantity: qty,
        unitPrice: built.unitPrice,
        variantIds,
        extraIds,
        notes: built.notes ?? notes.trim(),
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Seleção inválida')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50">
      <div
        className="max-h-[92vh] rounded-t-3xl flex flex-col border-t shadow-xl"
        style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorder }}
      >
        <div className="flex items-start justify-between gap-2 p-4 border-b" style={{ borderColor: theme.cardBorder }}>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase" style={{ color: theme.textMuted }}>
              {category.name}
            </p>
            <h3 className="font-bold text-lg leading-snug" style={{ color: theme.textPrimary }}>
              {product.name}
            </h3>
            {preview ? (
              <p className="text-sm font-semibold mt-1" style={{ color: theme.accentColor }}>
                {formatCurrency(preview.unitPrice)}
                {qty > 1 ? ` · ${formatCurrency(preview.totalPrice)} total` : ''}
              </p>
            ) : (
              <p className="text-sm mt-1" style={{ color: theme.textSecondary }}>
                A partir de {formatCurrency(product.price)}
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="p-1">
            <X className="h-5 w-5" style={{ color: theme.textMuted }} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {variantGroups.map(([groupName, variants]) => (
            <div key={groupName}>
              <p className="text-xs font-semibold uppercase mb-2" style={{ color: theme.textSecondary }}>
                {groupName}
              </p>
              <div className="space-y-2">
                {variants.map((v) => {
                  const active = variantIds.includes(v.id)
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => toggleVariant(groupName, v.id)}
                      className={cn(
                        'w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors',
                        active ? 'border-2' : 'border'
                      )}
                      style={{
                        borderColor: active ? theme.accentColor : theme.inputBorder,
                        backgroundColor: active ? `${theme.accentColor}14` : theme.inputBg,
                        color: theme.textPrimary,
                      }}
                    >
                      <span className="font-medium">{v.name}</span>
                      <span className="tabular-nums shrink-0">
                        {v.price > 0 ? `+ ${formatCurrency(v.price)}` : 'Incluso'}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}

          {simpleExtras.length > 0 ? (
            <div>
              <p className="text-xs font-semibold uppercase mb-2" style={{ color: theme.textSecondary }}>
                Adicionais
              </p>
              <div className="space-y-2">
                {simpleExtras.map((e) => {
                  const active = extraIds.includes(e.id)
                  return (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => toggleExtra(e.id)}
                      className={cn(
                        'w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-sm',
                        active ? 'border-2' : 'border'
                      )}
                      style={{
                        borderColor: active ? theme.accentColor : theme.inputBorder,
                        backgroundColor: active ? `${theme.accentColor}14` : theme.inputBg,
                        color: theme.textPrimary,
                      }}
                    >
                      <span>{e.name}</span>
                      <span className="tabular-nums">+ {formatCurrency(e.price)}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}

          {groupExtras.map(([groupName, items]) => (
            <div key={groupName}>
              <p className="text-xs font-semibold uppercase mb-2" style={{ color: theme.textSecondary }}>
                {groupName}
              </p>
              <div className="space-y-2">
                {items.map((e) => {
                  const active = extraIds.includes(e.id)
                  return (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => toggleExtra(e.id, groupName)}
                      className={cn(
                        'w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-sm',
                        active ? 'border-2' : 'border'
                      )}
                      style={{
                        borderColor: active ? theme.accentColor : theme.inputBorder,
                        backgroundColor: active ? `${theme.accentColor}14` : theme.inputBg,
                        color: theme.textPrimary,
                      }}
                    >
                      <span>{e.name}</span>
                      <span className="tabular-nums">+ {formatCurrency(e.price)}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}

          <div>
            <label className="text-xs font-medium block mb-1" style={{ color: theme.textSecondary }}>
              Observações (opcional)
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value.slice(0, 200))}
              placeholder="Ex.: sem cebola"
              className="w-full rounded-xl border px-3 py-2 text-sm"
              style={{
                backgroundColor: theme.inputBg,
                borderColor: theme.inputBorder,
                color: theme.textPrimary,
              }}
            />
          </div>

          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              className="h-10 w-10 rounded-full border flex items-center justify-center"
              style={{ borderColor: theme.inputBorder }}
              onClick={() => setQty((q) => Math.max(1, q - 1))}
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="text-xl font-bold tabular-nums" style={{ color: theme.textPrimary }}>
              {qty}
            </span>
            <button
              type="button"
              className="h-10 w-10 rounded-full border flex items-center justify-center"
              style={{ borderColor: theme.inputBorder }}
              onClick={() => setQty((q) => Math.min(99, q + 1))}
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          {error ? (
            <p className="text-sm text-red-600 dark:text-red-400 text-center">{error}</p>
          ) : null}
        </div>

        <div className="p-4 border-t safe-area-pb" style={{ borderColor: theme.cardBorder }}>
          <button
            type="button"
            onClick={handleConfirm}
            className="w-full py-3.5 rounded-xl text-white font-semibold"
            style={{ backgroundColor: theme.accentColor }}
          >
            Adicionar ao pedido
          </button>
        </div>
      </div>
    </div>
  )
}
