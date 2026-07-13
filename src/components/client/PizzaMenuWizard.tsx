'use client'

import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, Check } from 'lucide-react'
import { PizzaFractionPreview } from '@/components/client/PizzaFractionPreview'
import { flavorDisplayPriceAtVariantName, flavorUnitPriceAtVariantName, type PizzaFlavorProduct } from '@/lib/menu/pizza-multi-flavor'
import { formatCurrency } from '@/lib/utils/format'

type MenuVariant = { id: string; name: string; price: number }

type FlavorGroup = {
  categoryName: string
  products: PizzaFlavorProduct[]
}

type PizzaMenuWizardProps = {
  /** 'card': bloco com borda arredondada (padrão). 'fullscreen': preenche altura do parent. */
  variant?: 'card' | 'fullscreen'
  primaryColor: string
  borderColor: string
  textPrimary: string
  textSecondary: string
  isDark: boolean
  anchorProduct: PizzaFlavorProduct & { variants: MenuVariant[]; price: number }
  pizzaFlavorPickGroups: FlavorGroup[]
  pricingMode: 'HIGHEST' | 'AVERAGE'
  maxSlots: number
  slotCount: number
  onSlotCountChange: (n: 1 | 2 | 3) => void
  slotFlavors: Array<PizzaFlavorProduct | null>
  onSlotFlavorChange: (slotIndex: number, flavor: PizzaFlavorProduct | null) => void
  chosenSizeName: string
  hasSizeVariants: boolean
  sizeSelected: boolean
  selectedVariantIds: string[]
  onSelectVariant: (variantId: string) => void
  onWizardComplete: () => void
  /** Quando true, adiciona a etapa "Adicionais" ao fluxo. */
  hasExtrasStep?: boolean
  /** Conteúdo da etapa "Adicionais" (extras, bordas, etc.) */
  renderExtrasContent?: () => React.ReactNode
  /** Conteúdo extra na etapa "done" (ex.: resumo de preços) */
  renderDoneContent?: () => React.ReactNode
  /** Tamanho já escolhido no cardápio; pula etapas tamanho e divisão. */
  skipPartsStep?: boolean
  /** 1 sabor: lista de sabores para escolher o produto principal. */
  singleFlavorPick?: boolean
  /** UI com seções (Sabores, Massas, Bordas) estilo Brendi. */
  brendiStyle?: boolean
  /** Título exibido no topo (ex.: nome da categoria). */
  wizardTitle?: string
}

type WizardStep = 'size' | 'parts' | 'flavor' | 'extras' | 'done'

export function PizzaMenuWizard({
  variant = 'card',
  primaryColor,
  borderColor,
  textPrimary,
  textSecondary,
  isDark,
  anchorProduct,
  pizzaFlavorPickGroups,
  pricingMode,
  maxSlots,
  slotCount,
  onSlotCountChange,
  slotFlavors,
  onSlotFlavorChange,
  chosenSizeName,
  hasSizeVariants,
  sizeSelected,
  selectedVariantIds,
  onSelectVariant,
  onWizardComplete,
  hasExtrasStep = false,
  renderExtrasContent,
  renderDoneContent,
  skipPartsStep = false,
  singleFlavorPick = false,
  brendiStyle = false,
  wizardTitle,
}: PizzaMenuWizardProps) {
  const initialStep = (): WizardStep => {
    if (hasSizeVariants && !sizeSelected) return 'size'
    if (skipPartsStep && singleFlavorPick) return 'flavor'
    if (skipPartsStep && slotCount > 1) return 'flavor'
    if (skipPartsStep) return hasExtrasStep ? 'extras' : 'done'
    return 'parts'
  }
  const [step, setStep] = useState<WizardStep>(initialStep)
  const [flavorPickSlot, setFlavorPickSlot] = useState(singleFlavorPick ? 0 : 1)

  const filledExtraSlots = slotFlavors.filter(Boolean).length
  const allExtraSlotsFilled = slotCount <= 1 || filledExtraSlots >= slotCount - 1

  useEffect(() => {
    if (hasSizeVariants && !sizeSelected) {
      setStep('size')
      return
    }
    if (skipPartsStep && sizeSelected) {
      if (singleFlavorPick && slotCount === 1) setStep('flavor')
      else if (slotCount > 1) setStep('flavor')
      else if (hasExtrasStep) setStep('extras')
      else setStep('done')
    }
  }, [hasSizeVariants, sizeSelected, skipPartsStep, singleFlavorPick, slotCount, hasExtrasStep])

  const canGoBack =
    step === 'done' ||
    step === 'extras' ||
    step === 'flavor' ||
    (step === 'parts' && hasSizeVariants)

  const goBack = () => {
    if (step === 'done') {
      if (hasExtrasStep) {
        setStep('extras')
      } else if (slotCount > 1) {
        const targetSlot = slotCount - 1
        onSlotFlavorChange(targetSlot, null)
        setFlavorPickSlot(targetSlot)
        setStep('flavor')
      } else {
        setStep('parts')
      }
      return
    }
    if (step === 'extras') {
      if (slotCount > 1) {
        const targetSlot = slotCount - 1
        onSlotFlavorChange(targetSlot, null)
        setFlavorPickSlot(targetSlot)
        setStep('flavor')
      } else {
        setStep('parts')
      }
      return
    }
    if (step === 'flavor') {
      onSlotFlavorChange(flavorPickSlot, null)
      if (flavorPickSlot > 1) {
        setFlavorPickSlot(flavorPickSlot - 1)
      } else {
        setStep('parts')
      }
      return
    }
    if (step === 'parts' && hasSizeVariants) {
      setStep('size')
    }
  }

  const stepLabels = useMemo(() => {
    const labels: string[] = []
    if (hasSizeVariants) labels.push('Tamanho')
    labels.push('Divisão', 'Sabores')
    if (hasExtrasStep) labels.push('Adicionais')
    return labels
  }, [hasSizeVariants, hasExtrasStep])

  const stepIndex = useMemo(() => {
    if (step === 'size') return 0
    if (step === 'parts') return hasSizeVariants ? 1 : 0
    if (step === 'flavor') return hasSizeVariants ? 2 : 1
    if (step === 'extras') return stepLabels.length - 1
    return stepLabels.length // 'done' — todos preenchidos
  }, [step, hasSizeVariants, stepLabels.length])

  /** Avança para a próxima etapa após os sabores estarem completos */
  const advanceAfterFlavors = () => {
    if (hasExtrasStep) {
      setStep('extras')
    } else {
      setStep('done')
      onWizardComplete()
    }
  }

  const pickFlavor = (slotIndex: number, flavor: PizzaFlavorProduct) => {
    onSlotFlavorChange(slotIndex, flavor)
    if (singleFlavorPick && slotCount === 1) {
      advanceAfterFlavors()
      return
    }
    const nextSlot = slotIndex + 1
    if (nextSlot < slotCount) {
      setFlavorPickSlot(nextSlot)
    } else {
      advanceAfterFlavors()
    }
  }

  const panelBg = isDark ? '#111827' : '#f9fafb'

  const isFullscreen = variant === 'fullscreen'

  const wrapperClass = isFullscreen
    ? 'flex flex-col flex-1 overflow-hidden border-t'
    : 'mb-4 rounded-2xl border overflow-hidden'

  const backLabel = (() => {
    if (step === 'done') return hasExtrasStep ? 'Voltar aos adicionais' : 'Alterar sabores'
    if (step === 'extras') return 'Voltar aos sabores'
    if (step === 'flavor') return flavorPickSlot > 1 ? 'Voltar à parte anterior' : 'Voltar à divisão'
    if (step === 'parts') return chosenSizeName ? `Voltar · ${chosenSizeName}` : 'Voltar ao tamanho'
    return 'Voltar'
  })()

  return (
    <div
      className={wrapperClass}
      style={{
        borderColor,
        backgroundColor: panelBg,
        ...(isFullscreen ? {} : {}),
      }}
    >
      {/* Barra de etapas (fixa no topo) */}
      <div
        className="shrink-0 px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2"
        style={{ borderColor, backgroundColor: `${primaryColor}14` }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {stepLabels.map((label, i) => (
            <span
              key={label}
              className="text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-full"
              style={{
                backgroundColor: i <= stepIndex ? primaryColor : 'transparent',
                color: i <= stepIndex ? '#fff' : textSecondary,
                border: i <= stepIndex ? 'none' : `1px solid ${borderColor}`,
              }}
            >
              {i + 1}. {label}
            </span>
          ))}
        </div>
        {canGoBack && (
          <button
            type="button"
            onClick={goBack}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors hover:opacity-90"
            style={{
              color: primaryColor,
              borderColor,
              backgroundColor: isDark ? 'rgba(15,23,42,0.6)' : 'rgba(255,255,255,0.9)',
            }}
          >
            <ChevronLeft className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {backLabel}
          </button>
        )}
      </div>

      {/* Conteúdo da etapa (preenche altura disponível com scroll interno) */}
      <div
        className={`${isFullscreen ? 'flex-1 overflow-y-auto' : ''} p-4`}
        style={{ minHeight: isFullscreen ? undefined : 200 }}
      >
        {/* ── Etapa 1: Tamanho ── */}
        {step === 'size' && hasSizeVariants && (
          <div className="space-y-3">
            <h3 className="text-lg font-bold" style={{ color: textPrimary }}>
              Escolha o tamanho
            </h3>
            <p className="text-sm" style={{ color: textSecondary }}>
              O preço dos sabores depende do tamanho da pizza.
            </p>
            <div className="space-y-2">
              {anchorProduct.variants.map((variant) => {
                const total = Number(anchorProduct.price || 0) + Number(variant.price || 0)
                const active = selectedVariantIds.includes(variant.id)
                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => {
                      onSelectVariant(variant.id)
                      setStep('parts')
                    }}
                    className="w-full flex items-center justify-between gap-3 rounded-xl border-2 px-4 py-4 text-left transition-colors"
                    style={{
                      borderColor: active ? primaryColor : borderColor,
                      backgroundColor: active ? `${primaryColor}18` : isDark ? '#0f172a' : '#fff',
                    }}
                  >
                    <span className="text-base font-bold" style={{ color: textPrimary }}>
                      {variant.name}
                    </span>
                    <span className="text-lg font-black tabular-nums" style={{ color: primaryColor }}>
                      {total > 0.009 ? formatCurrency(total) : '—'}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* ── Etapa 2: Divisão ── */}
        {step === 'parts' && !skipPartsStep && (
          <div className="space-y-3">
            <h3 className="text-lg font-bold" style={{ color: textPrimary }}>
              Como quer a pizza?
            </h3>
            <div className="grid gap-2 sm:grid-cols-3">
              {([1, 2, 3] as const).map((n) => {
                if (n > 1 && n > maxSlots) return null
                const active = slotCount === n
                const label =
                  n === 1 ? 'Sabor inteiro' : n === 2 ? 'Meio a meio' : '3 sabores'
                const sub =
                  n === 1
                    ? 'Uma pizza de um sabor só'
                    : n === 2
                      ? 'Metade + metade'
                      : 'Três partes diferentes'
                return (
                  <button
                    key={n}
                    type="button"
                    disabled={hasSizeVariants && !sizeSelected}
                    onClick={() => {
                      onSlotCountChange(n)
                      if (n === 1) {
                        advanceAfterFlavors()
                      } else {
                        setFlavorPickSlot(1)
                        setStep('flavor')
                      }
                    }}
                    className="rounded-xl border-2 px-3 py-4 text-left disabled:opacity-40"
                    style={{
                      borderColor: active ? primaryColor : borderColor,
                      backgroundColor: active ? `${primaryColor}18` : 'transparent',
                    }}
                  >
                    <p className="font-bold text-sm" style={{ color: textPrimary }}>
                      {label}
                    </p>
                    <p className="text-xs mt-1 opacity-80" style={{ color: textSecondary }}>
                      {sub}
                    </p>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* ── Etapa 3: Sabores ── */}
        {step === 'flavor' && (slotCount > 1 || singleFlavorPick) && (
          <div className="space-y-4">
            {brendiStyle ? (
              <div>
                {wizardTitle ? (
                  <h3 className="text-xl font-bold" style={{ color: textPrimary }}>
                    {wizardTitle}
                  </h3>
                ) : null}
                {chosenSizeName ? (
                  <p className="mt-0.5 text-sm" style={{ color: textSecondary }}>
                    {chosenSizeName}
                    {slotCount > 1 ? ` · ${slotCount} sabores` : ''}
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="flex gap-4 items-start">
                <PizzaFractionPreview
                  slots={slotCount === 3 ? 3 : 2}
                  filled={singleFlavorPick ? (slotFlavors[0] ? 1 : 0) : 1 + filledExtraSlots}
                  filledColor={primaryColor}
                />
                <div className="flex-1 min-w-0">
                  <h3 className="text-lg font-bold leading-snug" style={{ color: textPrimary }}>
                    {singleFlavorPick
                      ? 'Escolha o sabor'
                      : slotCount === 2
                        ? `Sabor da ${flavorPickSlot === 1 ? '2ª metade' : 'outra metade'}`
                        : `Sabor da parte ${flavorPickSlot + 1}`}
                  </h3>
                  {!singleFlavorPick ? (
                    <p className="text-sm mt-1" style={{ color: textSecondary }}>
                      Parte 1: <strong>{anchorProduct.name}</strong>
                      {slotFlavors
                        .slice(1, flavorPickSlot)
                        .filter(Boolean)
                        .map((f, i) => (
                          <span key={i}>
                            {' '}
                            · Parte {i + 2}: <strong>{f!.name}</strong>
                          </span>
                        ))}
                    </p>
                  ) : null}
                </div>
              </div>
            )}

            <div className={brendiStyle ? 'space-y-3' : ''}>
              {brendiStyle ? (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-base font-bold" style={{ color: textPrimary }}>
                      Sabores
                    </p>
                    <p className="text-xs" style={{ color: textSecondary }}>
                      Escolha {slotCount} {slotCount === 1 ? 'opção' : 'opções'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-medium" style={{ color: textSecondary }}>
                      {singleFlavorPick
                        ? slotFlavors[0]
                          ? '1/1'
                          : '0/1'
                        : `${1 + filledExtraSlots}/${slotCount}`}
                    </span>
                    <span
                      className="rounded-md px-2 py-0.5 text-[10px] font-semibold"
                      style={{
                        backgroundColor: `${primaryColor}18`,
                        color: primaryColor,
                      }}
                    >
                      Obrigatório
                    </span>
                  </div>
                </div>
              ) : null}

              <div
                className={
                  brendiStyle
                    ? 'space-y-2'
                    : `${isFullscreen ? '' : 'max-h-[min(50vh,380px)] overflow-y-auto'} rounded-xl border space-y-1 p-2`
                }
                style={
                  brendiStyle
                    ? undefined
                    : { borderColor, backgroundColor: isDark ? '#0f172a' : '#fff' }
                }
              >
                {pizzaFlavorPickGroups.length === 0 ? (
                  <p className="text-sm p-4 text-center" style={{ color: textSecondary }}>
                    Nenhum sabor disponível para este tamanho.
                  </p>
                ) : (
                  pizzaFlavorPickGroups.map((group) => (
                    <div key={group.categoryName}>
                      {!brendiStyle && pizzaFlavorPickGroups.length > 1 && (
                        <p
                          className="text-[10px] font-bold uppercase tracking-wide px-2 py-2 sticky top-0"
                          style={{ color: textSecondary, backgroundColor: isDark ? '#0f172a' : '#fff' }}
                        >
                          {group.categoryName}
                        </p>
                      )}
                      {group.products.map((flavor) => {
                        const fullAtSize = chosenSizeName
                          ? flavorDisplayPriceAtVariantName(flavor, chosenSizeName, slotCount)
                          : Number(flavor.price || 0) / Math.max(1, slotCount)
                        const pickSlot = singleFlavorPick ? 0 : flavorPickSlot
                        const isPicked =
                          singleFlavorPick
                            ? slotFlavors[0]?.id === flavor.id || anchorProduct.id === flavor.id
                            : slotFlavors[flavorPickSlot]?.id === flavor.id

                        if (brendiStyle) {
                          return (
                            <button
                              key={flavor.id}
                              type="button"
                              onClick={() => pickFlavor(pickSlot, flavor)}
                              className="flex w-full items-center justify-between gap-3 rounded-xl border-2 px-4 py-3 text-left shadow-sm transition-colors"
                              style={{
                                borderColor: isPicked ? primaryColor : borderColor,
                                backgroundColor: isPicked
                                  ? `${primaryColor}15`
                                  : isDark
                                    ? '#0f172a'
                                    : '#fff',
                              }}
                            >
                              <div className="min-w-0 flex-1">
                                <p className="font-bold" style={{ color: textPrimary }}>
                                  {flavor.name}
                                </p>
                                {'description' in flavor && flavor.description ? (
                                  <p className="mt-0.5 line-clamp-2 text-xs" style={{ color: textSecondary }}>
                                    {String(flavor.description)}
                                  </p>
                                ) : null}
                                {fullAtSize > 0.009 ? (
                                  <p className="mt-1 text-sm font-bold" style={{ color: primaryColor }}>
                                    {formatCurrency(fullAtSize)}
                                  </p>
                                ) : null}
                              </div>
                              <span
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-lg font-bold"
                                style={{
                                  borderColor: isPicked ? primaryColor : borderColor,
                                  color: primaryColor,
                                }}
                              >
                                +
                              </span>
                            </button>
                          )
                        }

                        return (
                          <button
                            key={flavor.id}
                            type="button"
                            onClick={() => pickFlavor(pickSlot, flavor)}
                            className="w-full flex items-center justify-between gap-3 rounded-xl border-2 px-4 py-3.5 text-left transition-colors"
                            style={{
                              borderColor: isPicked ? primaryColor : borderColor,
                              backgroundColor: isPicked ? `${primaryColor}22` : 'transparent',
                            }}
                          >
                            <span className="text-base font-semibold" style={{ color: textPrimary }}>
                              {flavor.name}
                            </span>
                            {fullAtSize > 0.009 && (
                              <span className="text-sm font-bold tabular-nums shrink-0" style={{ color: primaryColor }}>
                                {formatCurrency(fullAtSize)}
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── Etapa 4: Adicionais ── */}
        {step === 'extras' && (
          <div className="space-y-3">
            {renderExtrasContent ? (
              renderExtrasContent()
            ) : (
              <p className="text-sm text-center py-8" style={{ color: textSecondary }}>
                Nenhum adicional disponível.
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                setStep('done')
                onWizardComplete()
              }}
              className="w-full rounded-xl py-3.5 font-bold text-white text-base transition-opacity hover:opacity-90 active:scale-[0.98]"
              style={{ backgroundColor: primaryColor }}
            >
              Continuar →
            </button>
          </div>
        )}

        {/* ── Etapa final: Resumo ── */}
        {step === 'done' && (
          <div className="space-y-3">
            <div
              className="rounded-xl border px-4 py-4 flex items-start gap-3"
              style={{ borderColor: primaryColor, backgroundColor: `${primaryColor}12` }}
            >
              <Check className="h-6 w-6 shrink-0 mt-0.5" style={{ color: primaryColor }} />
              <div>
                <p className="font-bold" style={{ color: textPrimary }}>
                  {slotCount > 1 ? 'Sabores escolhidos' : 'Pizza selecionada'}
                </p>
                <p className="text-sm mt-1" style={{ color: textSecondary }}>
                  {slotCount > 1
                    ? `${anchorProduct.name}${slotFlavors.slice(1).map((f) => (f ? ` · 1/${slotCount} ${f.name}` : '')).join('')}`
                    : anchorProduct.name}
                </p>
                <p className="text-xs mt-2 opacity-70" style={{ color: textSecondary }}>
                  Revise o total no rodapé e adicione ao carrinho.
                </p>
              </div>
            </div>
            {renderDoneContent?.()}
          </div>
        )}
      </div>
    </div>
  )
}
