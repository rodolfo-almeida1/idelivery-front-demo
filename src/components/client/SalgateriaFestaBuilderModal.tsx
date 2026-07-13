'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatCurrency } from '@/lib/utils/format'
import {
  buildBulkPricingMeta,
  festaProductsForPreparo,
  getFestaPreparoOptions,
  getVariantForPreparo,
  formatFestaFlavorLimitHint,
  formatFestaPriceTierHint,
  resolveFestaMaxFlavors,
  resolveFestaUnitPrice,
  resolveSalgateriaFestaMinQuantity,
  type FestaBulkGroup,
  type FestaFlavorProduct,
} from '@/lib/menu/salgateria-festa-utils'
import type { CartItem } from '@/hooks/useCart'

type Props = {
  open: boolean
  onClose: () => void
  categoryName: string
  products: FestaFlavorProduct[]
  fallbackBulkGroups?: FestaBulkGroup[]
  primaryColor: string
  textPrimary: string
  textSecondary: string
  borderColor: string
  isDark: boolean
  minQuantity?: number
  onAddItems: (items: Array<Omit<CartItem, 'quantity'> & { quantity: number }>) => boolean
}

function buildEqualFlavorQtys(
  selectedIds: string[],
  allProducts: FestaFlavorProduct[],
  totalUnits: number
): Record<string, number> {
  const next: Record<string, number> = {}
  for (const p of allProducts) {
    next[p.id] = 0
  }
  if (selectedIds.length === 0 || totalUnits < 1) return next

  const per = Math.floor(totalUnits / selectedIds.length)
  const remainder = totalUnits - per * selectedIds.length
  selectedIds.forEach((id, idx) => {
    next[id] = per + (idx < remainder ? 1 : 0)
  })
  return next
}

export function SalgateriaFestaBuilderModal({
  open,
  onClose,
  categoryName,
  products,
  fallbackBulkGroups = [],
  primaryColor,
  textPrimary,
  textSecondary,
  borderColor,
  isDark,
  minQuantity: minQuantityProp,
  onAddItems,
}: Props) {
  const minQty = resolveSalgateriaFestaMinQuantity(minQuantityProp)
  const preparoOptions = useMemo(
    () => getFestaPreparoOptions(products, fallbackBulkGroups),
    [products, fallbackBulkGroups]
  )
  const [preparoKey, setPreparoKey] = useState<string | null>(null)
  const [totalQty, setTotalQty] = useState(String(minQty))
  const [selectedFlavorIds, setSelectedFlavorIds] = useState<string[]>([])
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [submitting, setSubmitting] = useState(false)

  const selectedPreparo = preparoOptions.find((p) => p.key === preparoKey) ?? null
  const flavorProducts = useMemo(
    () => (preparoKey ? festaProductsForPreparo(products, preparoKey, fallbackBulkGroups) : []),
    [products, preparoKey, fallbackBulkGroups]
  )

  useEffect(() => {
    if (!open) return
    setPreparoKey(preparoOptions[0]?.key ?? null)
    setTotalQty(String(minQty))
    setSelectedFlavorIds([])
    setStep(1)
    setSubmitting(false)
  }, [open, preparoOptions, minQty])

  const totalUnits = Math.max(0, Math.floor(Number(totalQty) || 0))

  const maxFlavors =
    selectedPreparo && totalUnits >= minQty
      ? resolveFestaMaxFlavors(totalUnits, selectedPreparo)
      : null

  const flavorQtys = useMemo(
    () => buildEqualFlavorQtys(selectedFlavorIds, flavorProducts, totalUnits),
    [selectedFlavorIds, flavorProducts, totalUnits]
  )

  const selectedFlavorProducts = useMemo(
    () => selectedFlavorIds.map((id) => flavorProducts.find((p) => p.id === id)).filter(Boolean) as FestaFlavorProduct[],
    [selectedFlavorIds, flavorProducts]
  )

  const selectedFlavorCount = selectedFlavorIds.length

  useEffect(() => {
    if (maxFlavors == null) return
    setSelectedFlavorIds((prev) => {
      if (prev.length <= maxFlavors) return prev
      return prev.slice(0, maxFlavors)
    })
  }, [maxFlavors])

  const unitPrice =
    selectedPreparo && totalUnits >= minQty
      ? resolveFestaUnitPrice(totalUnits, selectedPreparo, selectedPreparo.tiers[0]?.unitPrice ?? 0)
      : null

  const estimatedTotal = unitPrice != null ? unitPrice * totalUnits : null
  const hintPreparo = selectedPreparo ?? preparoOptions[0] ?? null

  const qtyValid = totalUnits >= minQty
  const flavorsValid =
    selectedFlavorCount >= 1 &&
    (maxFlavors == null || selectedFlavorCount <= maxFlavors)
  const canSubmit = qtyValid && flavorsValid && selectedPreparo != null

  const toggleFlavor = useCallback(
    (productId: string) => {
      setSelectedFlavorIds((prev) => {
        if (prev.includes(productId)) {
          return prev.filter((id) => id !== productId)
        }
        const cap = maxFlavors ?? flavorProducts.length
        if (prev.length >= cap) return prev
        return [...prev, productId]
      })
    },
    [flavorProducts.length, maxFlavors]
  )

  const handleSubmit = () => {
    if (!canSubmit || !selectedPreparo) return
    setSubmitting(true)

    const cartItems: Array<Omit<CartItem, 'quantity'> & { quantity: number }> = []

    for (const product of flavorProducts) {
      const qty = flavorQtys[product.id] || 0
      if (qty <= 0) continue
      const variant = getVariantForPreparo(product, preparoKey!, fallbackBulkGroups)
      if (!variant) continue

      const variantPrice = Number(variant.price || 0)
      const fallbackUnit = Number(product.price || 0) + variantPrice

      cartItems.push({
        productId: product.id,
        productName: product.name,
        productImage: product.image,
        price: Number(product.price || 0),
        partyUnitCount: 1,
        bulkPricingMeta: buildBulkPricingMeta(selectedPreparo, fallbackUnit),
        variants: [
          {
            id: variant.id,
            name: variant.name,
            price: variantPrice,
          },
        ],
        extras: [],
        quantity: qty,
      })
    }

    const ok = onAddItems(cartItems)
    setSubmitting(false)
    if (ok) onClose()
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        className="absolute inset-0 bg-black/50"
        aria-label="Fechar"
        onClick={onClose}
      />
      <div
        className="relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl shadow-2xl"
        style={{ backgroundColor: isDark ? '#111827' : '#fff' }}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor }}
        >
          <div>
            <p className="text-xs font-medium uppercase tracking-wide opacity-60" style={{ color: textSecondary }}>
              {categoryName}
            </p>
            <h2 className="text-lg font-bold" style={{ color: textPrimary }}>
              Montar pedido de festa
            </h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-2 opacity-70 hover:opacity-100">
            <X className="h-5 w-5" style={{ color: textPrimary }} />
          </button>
        </div>

        <div className="px-5 pt-3">
          <p className="text-xs font-semibold" style={{ color: textSecondary }}>
            Etapa {step} de 3
          </p>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {step === 1 && (
            <section className="space-y-5">
              <div className="rounded-xl border p-3 text-xs" style={{ borderColor }}>
                <p style={{ color: textSecondary }}>
                  Escolha o preparo, informe a quantidade total e veja as regras de preço e limite de sabores.
                </p>
              </div>
              <section>
            <label className="text-sm font-semibold" style={{ color: textPrimary }}>
              Quantidade total
            </label>
            <p className="mt-0.5 text-xs" style={{ color: textSecondary }}>
              Mínimo de {minQty} unidades. Digite o total que você precisa (ex.: 100, 600, 1000).
            </p>
            {hintPreparo && hintPreparo.tiers.length > 0 ? (
              <p className="mt-1.5 text-[11px] leading-snug" style={{ color: textSecondary }}>
                {formatFestaPriceTierHint(hintPreparo.tiers)}
                {hintPreparo.flavorLimits.length > 0
                  ? ` · ${formatFestaFlavorLimitHint(hintPreparo.flavorLimits)}`
                  : ''}
              </p>
            ) : null}
            <Input
              type="number"
              min={minQty}
              value={totalQty}
              onChange={(e) => setTotalQty(e.target.value)}
              className="mt-2 text-lg font-bold tabular-nums"
            />
            {!qtyValid && totalUnits > 0 ? (
              <p className="mt-1 text-xs text-red-500">Informe pelo menos {minQty} unidades.</p>
            ) : null}
              </section>

              {preparoOptions.length > 0 ? (
                <section>
              <p className="text-sm font-semibold" style={{ color: textPrimary }}>
                Preparo
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {preparoOptions.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setPreparoKey(opt.key)
                      setSelectedFlavorIds([])
                    }}
                    className="rounded-xl border-2 px-4 py-2.5 text-sm font-semibold transition-colors"
                    style={{
                      borderColor: preparoKey === opt.key ? primaryColor : borderColor,
                      backgroundColor:
                        preparoKey === opt.key
                          ? isDark
                            ? `${primaryColor}30`
                            : `${primaryColor}15`
                          : 'transparent',
                      color: preparoKey === opt.key ? primaryColor : textPrimary,
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
                </section>
              ) : null}

              {selectedPreparo && qtyValid ? (
                <div
              className="rounded-xl border px-4 py-3 text-sm"
              style={{
                borderColor: isDark ? `${primaryColor}40` : `${primaryColor}30`,
                backgroundColor: isDark ? `${primaryColor}15` : `${primaryColor}08`,
              }}
            >
              {unitPrice != null ? (
                <p style={{ color: textPrimary }}>
                  <strong>{formatCurrency(unitPrice)}</strong> por unidade
                  {estimatedTotal != null ? (
                    <span style={{ color: textSecondary }}>
                      {' '}
                      · Total estimado: <strong>{formatCurrency(estimatedTotal)}</strong>
                    </span>
                  ) : null}
                </p>
              ) : null}
              {maxFlavors != null ? (
                <p className="mt-1" style={{ color: textSecondary }}>
                  Para {totalUnits} unidades, você pode escolher até{' '}
                  <strong style={{ color: textPrimary }}>{maxFlavors}</strong> sabores.
                </p>
              ) : null}
                </div>
              ) : null}
            </section>
          )}

          {step === 2 && selectedPreparo && qtyValid && flavorProducts.length > 0 ? (
            <section className="space-y-3">
              <div>
                <p className="text-sm font-semibold" style={{ color: textPrimary }}>
                  Sabores
                </p>
                <p className="mt-0.5 text-xs leading-relaxed" style={{ color: textSecondary }}>
                  {maxFlavors != null ? (
                    <>
                      Escolha até <strong style={{ color: textPrimary }}>{maxFlavors}</strong> sabores.
                      Dividimos as {totalUnits} unidades igualmente entre os escolhidos.
                    </>
                  ) : (
                    <>Escolha os sabores. Dividimos as {totalUnits} unidades igualmente entre os escolhidos.</>
                  )}
                </p>
              </div>

              <p
                className="text-xs font-medium tabular-nums"
                style={{
                  color: flavorsValid
                    ? isDark
                      ? '#34d399'
                      : '#059669'
                    : textSecondary,
                }}
              >
                {maxFlavors != null
                  ? `${selectedFlavorCount} / ${maxFlavors} sabores escolhidos`
                  : `${selectedFlavorCount} sabor(es) escolhido(s)`}
              </p>

              {selectedFlavorCount === 0 ? (
                <p className="text-xs text-amber-600">Selecione pelo menos um sabor para continuar.</p>
              ) : null}

              <div className="mt-2 space-y-2">
                {flavorProducts.map((product) => {
                  const isSelected = selectedFlavorIds.includes(product.id)
                  const atCap = maxFlavors != null && selectedFlavorCount >= maxFlavors
                  const disabled = !isSelected && atCap
                  const unitsForFlavor = flavorQtys[product.id] || 0

                  return (
                    <button
                      key={product.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => toggleFlavor(product.id)}
                      className="flex w-full items-center gap-3 rounded-xl border-2 px-3 py-3 text-left transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
                      style={{
                        borderColor: isSelected ? primaryColor : borderColor,
                        backgroundColor: isSelected
                          ? isDark
                            ? `${primaryColor}20`
                            : `${primaryColor}10`
                          : 'transparent',
                      }}
                    >
                      <span
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2"
                        style={{
                          borderColor: isSelected ? primaryColor : borderColor,
                          backgroundColor: isSelected ? primaryColor : 'transparent',
                          color: isSelected ? '#fff' : 'transparent',
                        }}
                      >
                        {isSelected ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                      </span>
                      <span className="flex-1">
                        <span className="block text-sm font-medium" style={{ color: textPrimary }}>
                          {product.name}
                        </span>
                        {isSelected && unitsForFlavor > 0 ? (
                          <span className="mt-0.5 block text-xs tabular-nums" style={{ color: textSecondary }}>
                            {unitsForFlavor} unidades
                          </span>
                        ) : null}
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>
          ) : null}

          {step === 3 && (
            <section className="space-y-3 rounded-xl border p-4" style={{ borderColor }}>
              <p className="text-sm font-semibold" style={{ color: textPrimary }}>
                Revisão do pedido
              </p>
              <p className="text-sm" style={{ color: textSecondary }}>
                Preparo: <strong style={{ color: textPrimary }}>{selectedPreparo?.label || '-'}</strong>
              </p>
              <p className="text-sm" style={{ color: textSecondary }}>
                Quantidade total: <strong style={{ color: textPrimary }}>{totalUnits}</strong>
              </p>
              <div className="text-sm" style={{ color: textSecondary }}>
                <p className="mb-1.5">Sabores selecionados:</p>
                {selectedFlavorProducts.length > 0 ? (
                  <ul className="space-y-1 pl-1">
                    {selectedFlavorProducts.map((product) => (
                      <li key={product.id} className="flex items-baseline gap-2" style={{ color: textPrimary }}>
                        <span className="text-xs opacity-50">•</span>
                        <span>
                          {product.name}
                          {flavorQtys[product.id] > 0 ? (
                            <span className="ml-1 text-xs font-normal" style={{ color: textSecondary }}>
                              ({flavorQtys[product.id]} un)
                            </span>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p style={{ color: textPrimary }}>-</p>
                )}
              </div>
              <p className="text-sm" style={{ color: textSecondary }}>
                Total estimado:{' '}
                <strong style={{ color: textPrimary }}>
                  {estimatedTotal != null ? formatCurrency(estimatedTotal) : '-'}
                </strong>
              </p>
            </section>
          )}
        </div>

        <div className="border-t px-5 py-4" style={{ borderColor }}>
          <div className="flex gap-3">
            <Button variant="outline" className="flex-1" onClick={step === 1 ? onClose : () => setStep((step - 1) as 1 | 2 | 3)}>
              {step === 1 ? 'Cancelar' : 'Voltar'}
            </Button>
            {step < 3 ? (
              <Button
                className="flex-1 font-bold"
                disabled={
                  (step === 1 && (!qtyValid || !selectedPreparo)) ||
                  (step === 2 && !flavorsValid)
                }
                onClick={() => setStep((step + 1) as 1 | 2 | 3)}
                style={{ backgroundColor: primaryColor, color: '#fff' }}
              >
                Continuar
              </Button>
            ) : (
              <Button
                className="flex-1 font-bold"
                disabled={!canSubmit || submitting}
                onClick={handleSubmit}
                style={{ backgroundColor: primaryColor, color: '#fff' }}
              >
                {estimatedTotal != null
                  ? `Adicionar · ${formatCurrency(estimatedTotal)}`
                  : 'Adicionar ao carrinho'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
