import {
  countSelectedUnitsInGroup,
  formatTieredPricingHint,
  getGroupSelectionMaxCap,
  type ComplementPriceTier,
  type ComplementPricingMode,
  type GroupSelectionLimits,
  wouldExceedGroupMaxCap,
} from '@/lib/menu/complement-pricing'

export type OptionGroupSelectionConfig = GroupSelectionLimits & {
  selectionType?: 'CHECKBOX' | 'RADIO' | 'QUANTITY'
  minRequired?: number | null
  pricingMode?: ComplementPricingMode
  priceTiers?: ComplementPriceTier[]
}

/** Uma opção por etapa (radio ou máx. 1) — sempre permite trocar a escolha. */
export function isSingleChoiceGroup(group: OptionGroupSelectionConfig): boolean {
  if (group.selectionType === 'RADIO') return true
  const maxInc = group.maxIncluded != null && group.maxIncluded > 0 ? Number(group.maxIncluded) : null
  const maxAll = group.maxAllowed != null && group.maxAllowed > 0 ? Number(group.maxAllowed) : null
  return maxInc === 1 || maxAll === 1
}

/** Texto de ajuda igual ao cardápio público (MenuClient). */
export function formatOptionGroupSelectionHint(group: OptionGroupSelectionConfig): string {
  if (group.pricingMode === 'TIERED' && group.priceTiers?.length) {
    const tierHint = formatTieredPricingHint(group.priceTiers)
    const minPart =
      group.minRequired && group.minRequired > 0 ? `Mínimo ${group.minRequired}` : ''
    const maxPart =
      group.maxAllowed != null && group.maxAllowed > 0 ? `Máximo ${group.maxAllowed}` : ''
    const parts = [minPart, maxPart, tierHint].filter(Boolean)
    return parts.length > 0 ? parts.join(' · ') : 'Escolha as opções desejadas.'
  }

  const minPart =
    group.minRequired && group.minRequired > 0 ? `Mínimo ${group.minRequired}. ` : ''
  const cap = getGroupSelectionMaxCap(group)
  if (cap == null) {
    return minPart + (group.minRequired && group.minRequired > 0 ? 'Escolha as opções indicadas.' : 'Itens opcionais.')
  }
  if (
    group.maxIncluded != null &&
    group.maxIncluded > 0 &&
    group.pricePerExtra != null &&
    Number(group.pricePerExtra) > 0 &&
    cap === group.maxIncluded
  ) {
    return `${minPart}Primeiros ${group.maxIncluded} inclusos; após isso cobra extra.`
  }
  return `${minPart}Máximo de ${cap} ${cap === 1 ? 'opção' : 'opções'}.`
}

export function isGroupSelectionWithinMax(
  group: OptionGroupSelectionConfig,
  groupItemIds: string[],
  selectedExtras: Record<string, number>
): boolean {
  const maxCap = getGroupSelectionMaxCap(group)
  if (maxCap == null) return true
  const total = countSelectedUnitsInGroup(group.selectionType, groupItemIds, (id) =>
    group.selectionType === 'QUANTITY' ? Math.max(0, selectedExtras[id] || 0) : (selectedExtras[id] || 0) > 0 ? 1 : 0
  )
  return total <= maxCap
}

/** Atualiza extraId → qty respeitando min/máx e opção única (mesma regra do cardápio). */
export function toggleSelectedExtrasInGroup(
  prev: Record<string, number>,
  group: OptionGroupSelectionConfig,
  groupItemIds: string[],
  extraId: string,
  checked: boolean
): Record<string, number> {
  if (isSingleChoiceGroup(group)) {
    if (!checked) {
      const next = { ...prev }
      delete next[extraId]
      return next
    }
    const next = { ...prev }
    for (const id of groupItemIds) delete next[id]
    next[extraId] = 1
    return next
  }

  const getQty = (id: string) => (selectedExtrasQty(prev, id))
  const total = countSelectedUnitsInGroup(group.selectionType, groupItemIds, getQty)
  const maxCap = getGroupSelectionMaxCap(group)
  if (checked && !(prev[extraId] > 0) && maxCap != null && total >= maxCap) {
    return prev
  }

  const next = { ...prev }
  if (checked) next[extraId] = 1
  else delete next[extraId]
  return next
}

function selectedExtrasQty(prev: Record<string, number>, id: string): number {
  return prev[id] || 0
}

/** Incrementa qty em grupo somável; retorna prev se ultrapassar o máximo. */
export function adjustQuantityInGroup(
  prev: Record<string, number>,
  group: OptionGroupSelectionConfig,
  groupItemIds: string[],
  extraId: string,
  delta: number
): Record<string, number> {
  const current = Math.max(0, prev[extraId] || 0)
  const nextQty = Math.max(0, current + delta)
  if (nextQty === current) return prev

  const total = countSelectedUnitsInGroup(group.selectionType, groupItemIds, (id) =>
    group.selectionType === 'QUANTITY' ? Math.max(0, prev[id] || 0) : (prev[id] || 0) > 0 ? 1 : 0
  )
  const maxCap = getGroupSelectionMaxCap(group)
  if (
    delta > 0 &&
    wouldExceedGroupMaxCap(maxCap, total, current, nextQty)
  ) {
    return prev
  }

  const next = { ...prev }
  if (nextQty <= 0) delete next[extraId]
  else next[extraId] = nextQty
  return next
}
