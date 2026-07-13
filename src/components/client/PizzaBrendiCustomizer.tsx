'use client'

import Image from 'next/image'
import { Check, Plus, Search } from 'lucide-react'
import { flavorDisplayPriceAtVariantName, type PizzaFlavorProduct } from '@/lib/menu/pizza-multi-flavor'
import { getGroupSelectionMaxCap } from '@/lib/menu/complement-pricing'
import { formatCurrency } from '@/lib/utils/format'
import { cn } from '@/lib/utils'
import { ComplementOptionRowImage } from '@/components/client/ComplementOptionRowImage'

/** Mesma família e pesos do cardápio público estilo Brendi (`PublicMenuBrendiRow`). */
const BRENDI_MENU_FONT =
  'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'

type FlavorProduct = PizzaFlavorProduct & {
  description?: string | null
  image?: string | null
}

type FlavorGroup = {
  categoryId: string
  categoryName: string
  products: FlavorProduct[]
}

type OptionGroup = {
  key: string
  name: string
  minRequired?: number | null
  maxAllowed?: number | null
  maxIncluded?: number | null
  pricePerExtra?: number | null
  pricingMode?: 'PER_ITEM' | 'TIERED'
  priceTiers?: Array<{ count: number; price: number }>
  selectionType?: string | null
  items: Array<{ id: string; name: string; price: number; imageUrl?: string | null }>
}

type Props = {
  primaryColor: string
  isDark: boolean
  textPrimary: string
  textSecondary: string
  borderColor: string
  cardBg: string
  slotCount: number
  chosenSizeName: string
  flavorGroups: FlavorGroup[]
  slotFlavors: Array<FlavorProduct | null>
  onToggleFlavor: (flavor: FlavorProduct) => void
  optionGroups: OptionGroup[]
  selectedExtras: string[]
  onSelectExtra: (group: OptionGroup, extraId: string, checked: boolean) => void
  isSingleChoiceGroup: (group: OptionGroup) => boolean
  isExtraSelected: (id: string) => boolean
  notes: string
  onNotesChange: (value: string) => void
  searchTerm: string
  onSearchTermChange: (value: string) => void
  showProductImages?: boolean
}

function MandatoryBadge({
  filled,
  required,
  primaryColor,
}: {
  filled: number
  required: number
  primaryColor: string
}) {
  const ok = filled >= required
  return (
    <span
      className="inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold leading-none"
      style={{
        backgroundColor: ok ? 'rgba(34,197,94,0.12)' : 'rgba(254,226,226,0.9)',
        color: ok ? '#16a34a' : '#b91c1c',
      }}
    >
      {filled}/{required}
      {ok ? <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden /> : ' Obrigatório'}
    </span>
  )
}

export function PizzaBrendiCustomizer({
  primaryColor,
  isDark,
  textPrimary,
  textSecondary,
  borderColor,
  cardBg,
  slotCount,
  chosenSizeName,
  flavorGroups,
  slotFlavors,
  onToggleFlavor,
  optionGroups,
  selectedExtras,
  onSelectExtra,
  isSingleChoiceGroup,
  isExtraSelected,
  notes,
  onNotesChange,
  searchTerm,
  onSearchTermChange,
  showProductImages = true,
}: Props) {
  const searchNorm = searchTerm.trim().toLowerCase()
  const filledFlavors = slotFlavors.filter(Boolean).length

  const filteredGroups = flavorGroups
    .map((g) => ({
      ...g,
      products: g.products.filter((p) => {
        if (!searchNorm) return true
        return (
          p.name.toLowerCase().includes(searchNorm) ||
          String((p as { description?: string }).description ?? '')
            .toLowerCase()
            .includes(searchNorm)
        )
      }),
    }))
    .filter((g) => g.products.length > 0)

  const countSelectedInGroup = (group: OptionGroup) =>
    group.items.filter((it) => selectedExtras.includes(it.id)).length

  const brendiText = isDark ? '#f5f5f5' : '#1a1a1a'
  const brendiMuted = isDark ? '#9ca3af' : '#8b8b8b'
  const brendiBorder = isDark ? '#374151' : '#ebebeb'
  const flavorCardBg = isDark ? '#1f2937' : '#fafafa'
  const flavorCardBgPicked = isDark ? '#283548' : '#f3f3f3'

  return (
    <div
      className="space-y-4 px-3 pb-3 pt-2 font-sans antialiased"
      style={{ fontFamily: BRENDI_MENU_FONT }}
    >
      <div
        className="flex items-center gap-2 rounded-lg border px-2.5 py-2"
        style={{
          borderColor,
          backgroundColor: isDark ? '#111827' : '#fff',
        }}
      >
        <Search className="h-3.5 w-3.5 shrink-0" style={{ color: textSecondary }} />
        <input
          type="search"
          value={searchTerm}
          onChange={(e) => onSearchTermChange(e.target.value)}
          placeholder="Pesquisar"
          className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-gray-400"
          style={{ color: textPrimary }}
        />
      </div>

      {/* Sabores */}
      <section>
        <div className="mb-2 flex items-center justify-between gap-2">
          <div>
            <h3
              className="text-[13px] font-semibold leading-[1.35]"
              style={{ color: brendiText }}
            >
              Sabores
            </h3>
            <p
              className="text-[12px] font-semibold leading-[1.35]"
              style={{ color: brendiText }}
            >
              Escolha {slotCount} {slotCount === 1 ? 'opção' : 'opções'}
            </p>
          </div>
          <MandatoryBadge filled={filledFlavors} required={slotCount} primaryColor={primaryColor} />
        </div>

        <div className="space-y-1.5">
          {filteredGroups.length === 0 ? (
            <p className="rounded-xl border px-4 py-6 text-center text-sm" style={{ borderColor, color: textSecondary }}>
              Nenhum sabor encontrado.
            </p>
          ) : (
            filteredGroups.flatMap((group) =>
              group.products.map((flavor) => {
                const slotIndex = slotFlavors.findIndex((f) => f?.id === flavor.id)
                const isPicked = slotIndex >= 0
                const rowKey = `${group.categoryId}-${flavor.id}`
                const fullAtSize = chosenSizeName
                  ? flavorDisplayPriceAtVariantName(flavor, chosenSizeName, slotCount)
                  : Number(flavor.price || 0) / Math.max(1, slotCount)
                const desc = flavor.description

                return (
                  <button
                    key={rowKey}
                    type="button"
                    onClick={() => onToggleFlavor(flavor)}
                    className={cn(
                      'flex w-full cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors',
                      isPicked && 'ring-1'
                    )}
                    style={{
                      borderColor: isPicked ? primaryColor : brendiBorder,
                      backgroundColor: isPicked ? flavorCardBgPicked : flavorCardBg,
                      ...(isPicked ? { ringColor: `${primaryColor}35` } : {}),
                    }}
                    aria-pressed={isPicked}
                    aria-label={
                      isPicked ? `Remover ${flavor.name}` : `Selecionar ${flavor.name}`
                    }
                  >
                    <div className="min-w-0 flex-1">
                      <p
                        className="text-[13px] font-semibold leading-[1.35]"
                        style={{ color: brendiText }}
                      >
                        {slotCount > 1 && isPicked ? `Meia ${flavor.name}` : flavor.name}
                      </p>
                      {desc?.trim() ? (
                        <p
                          className="mt-0.5 line-clamp-2 text-[12px] font-normal leading-[1.35]"
                          style={{ color: brendiMuted }}
                        >
                          {desc.trim()}
                        </p>
                      ) : null}
                      {fullAtSize > 0.009 ? (
                        <p
                          className="mt-0.5 text-[13px] font-semibold tabular-nums leading-[1.35]"
                          style={{ color: brendiText }}
                        >
                          {formatCurrency(fullAtSize)}
                        </p>
                      ) : null}
                    </div>
                    {showProductImages && flavor.image ? (
                      <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md bg-gray-100">
                        <Image
                          src={flavor.image}
                          alt=""
                          fill
                          className="object-cover"
                          sizes="40px"
                        />
                      </div>
                    ) : null}
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border"
                      style={{
                        borderColor: isPicked ? primaryColor : isDark ? '#4b5563' : '#d1d5db',
                        color: primaryColor,
                      }}
                      aria-hidden
                    >
                      {isPicked ? (
                        <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                      ) : (
                        <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                      )}
                    </span>
                  </button>
                )
              })
            )
          )}
        </div>
      </section>

      {/* Massas, bordas, etc. */}
      {optionGroups.map((group) => {
        if (group.items.length === 0) return null
        const minReq = Math.max(1, group.minRequired ?? (isSingleChoiceGroup(group) ? 1 : 0))
        const selectedCount = countSelectedInGroup(group)
        const selectionMaxCap = getGroupSelectionMaxCap(group)
        const showMandatory = minReq > 0

        return (
          <section key={group.key}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3
                className="text-[13px] font-semibold leading-[1.35]"
                style={{ color: brendiText }}
              >
                {group.name}
              </h3>
              {showMandatory ? (
                <MandatoryBadge filled={selectedCount} required={minReq} primaryColor={primaryColor} />
              ) : null}
            </div>
            <div className="space-y-1.5">
              {group.items.map((extra) => {
                const checked = isExtraSelected(extra.id)
                const singleChoice = isSingleChoiceGroup(group)
                const atMax =
                  !singleChoice &&
                  selectionMaxCap != null &&
                  selectedCount >= selectionMaxCap &&
                  !checked
                return (
                  <label
                    key={extra.id}
                    className={cn(
                      'flex items-center gap-2 rounded-lg border px-2.5 py-2 transition-colors',
                      atMax ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
                    )}
                    style={{
                      borderColor: checked ? primaryColor : brendiBorder,
                      backgroundColor: flavorCardBg,
                    }}
                    onClick={(e) => {
                      if (!singleChoice || !checked) return
                      e.preventDefault()
                      onSelectExtra(group, extra.id, false)
                    }}
                  >
                    <ComplementOptionRowImage imageUrl={extra.imageUrl} size="md" />
                    <div className="min-w-0 flex-1">
                      <p
                        className="text-[13px] font-semibold leading-[1.35]"
                        style={{ color: brendiText }}
                      >
                        {extra.name}
                      </p>
                      <p
                        className="mt-0.5 text-[12px] font-normal tabular-nums leading-[1.35]"
                        style={{ color: brendiMuted }}
                      >
                        {extra.price > 0.009 ? `+${formatCurrency(extra.price)}` : 'Grátis'}
                      </p>
                    </div>
                    <input
                      type={isSingleChoiceGroup(group) ? 'radio' : 'checkbox'}
                      name={`pizza-group-${group.key}`}
                      checked={checked}
                      disabled={atMax}
                      onChange={(e) => onSelectExtra(group, extra.id, e.target.checked)}
                      className="h-4 w-4 shrink-0"
                      style={{ accentColor: primaryColor }}
                    />
                  </label>
                )
              })}
            </div>
          </section>
        )
      })}

      <section>
        <h3
          className="mb-1.5 text-[13px] font-semibold leading-[1.35]"
          style={{ color: brendiText }}
        >
          Observações?
        </h3>
        <textarea
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
          rows={2}
          placeholder="Observações sobre o produto"
          className="w-full resize-none rounded-lg border px-2.5 py-2 text-[13px] font-normal leading-[1.35] outline-none focus:ring-2"
          style={{
            borderColor,
            backgroundColor: isDark ? '#111827' : '#fff',
            color: textPrimary,
          }}
        />
      </section>
    </div>
  )
}
