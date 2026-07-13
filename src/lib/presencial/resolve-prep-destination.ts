import type { SalaoPrepDestination } from '@prisma/client'

export type SalaoPrepCategoryLike = {
  salaoPrepDestination?: SalaoPrepDestination | null
  salaoAutoSendKitchen?: boolean | null
  prepStationSlug?: string | null
}

export type SalaoPrepProductLike = {
  salaoPrepDestination?: SalaoPrepDestination | null
  prepStationSlug?: string | null
  category?: SalaoPrepCategoryLike | null
}

/**
 * Slug da estação efetiva: produto → categoria → legado salaoAutoSendKitchen.
 * Retorna null se o item não vai para produção (só comanda/PDV).
 */
export function resolvePrepStationSlug(product: SalaoPrepProductLike): string | null {
  if (product.prepStationSlug) return product.prepStationSlug
  const cat = product.category
  if (cat?.prepStationSlug) return cat.prepStationSlug
  // Legado enum
  const dest = resolveSalaoPrepDestination(product)
  if (dest === 'KITCHEN') return 'kitchen'
  if (dest === 'BAR') return 'bar'
  return null
}

/** @deprecated Preferir resolvePrepStationSlug. Mantido para compatibilidade. */
export function resolveSalaoPrepDestination(
  product: SalaoPrepProductLike
): SalaoPrepDestination {
  if (product.salaoPrepDestination && product.salaoPrepDestination !== 'NONE') {
    return product.salaoPrepDestination
  }
  const cat = product.category
  if (cat?.salaoPrepDestination && cat.salaoPrepDestination !== 'NONE') {
    return cat.salaoPrepDestination
  }
  if (cat?.salaoAutoSendKitchen) return 'KITCHEN'
  return 'NONE'
}

export function prepDestinationLabel(dest: SalaoPrepDestination): string {
  switch (dest) {
    case 'KITCHEN':
      return 'Cozinha'
    case 'BAR':
      return 'Copa'
    default:
      return 'Conta'
  }
}

export function prepStationSlugLabel(slug: string | null | undefined): string {
  if (!slug) return 'Conta'
  if (slug === 'kitchen') return 'Cozinha'
  if (slug === 'bar') return 'Bar / Copa'
  return slug.charAt(0).toUpperCase() + slug.slice(1)
}

/** Rótulo curto da estação para badges (KDS, comanda). */
export function resolveKitchenStationTag(input: {
  stationLabel?: string | null
  station?: string | null
  externalOrderId?: string | null
  kind?: string | null
  isSalaoPrep?: boolean
}): string | null {
  const label = input.stationLabel?.trim()
  const slugFromPayload = input.station?.trim() || null
  const slugFromId =
    typeof input.externalOrderId === 'string'
      ? input.externalOrderId.match(/^presencial-prep:([^:]+):/)?.[1] ?? null
      : null
  const slug = slugFromId ?? slugFromPayload

  if (label && (!slug || label.toLowerCase() !== slug.toLowerCase())) {
    return label
  }
  if (slug) return prepStationSlugLabel(slug)
  if (input.kind === 'presencial_bar_batch' || slugFromPayload === 'bar') return 'Bar / Copa'
  if (input.isSalaoPrep) return 'Cozinha'
  return null
}

function prepStationAtLabel(stationName: string, slug?: string | null): string {
  const lower = stationName.toLowerCase()
  if (slug === 'kitchen' || lower.includes('cozinha')) return 'Na cozinha'
  if (slug === 'bar' || lower.includes('bar')) return 'No bar'
  if (lower.includes('churrasqueira')) return 'Na churrasqueira'
  if (lower.includes('copa')) return 'Na copa'
  return `Em ${stationName}`
}

/** Badge de status no app garçom considerando a estação de destino. */
export function kitchenItemStatusLabel(
  status: string | undefined,
  opts?: {
    prepStationSlug?: string | null
    prepStationName?: string | null
    prepDestination?: string | null
  }
): string {
  const stationName =
    opts?.prepStationName?.trim() ||
    (opts?.prepStationSlug ? prepStationSlugLabel(opts.prepStationSlug) : null) ||
    (opts?.prepDestination === 'BAR'
      ? 'Bar / Copa'
      : opts?.prepDestination === 'KITCHEN'
        ? 'Cozinha'
        : null)

  const atStation = stationName
    ? prepStationAtLabel(stationName, opts?.prepStationSlug)
    : null

  switch (status) {
    case 'DRAFT':
      return 'Não enviado'
    case 'SENT':
      return atStation ?? 'Enviado'
    case 'PREPARING':
      return 'Preparando'
    case 'READY':
      return 'Pronto'
    case 'SERVED':
      return 'Servido'
    case 'CANCELLED':
      return 'Cancelado'
    default:
      return 'Não enviado'
  }
}

/** Rótulo de mesa/balcão sem duplicar "Mesa". */
export function formatSalaoPlaceLabel(input: {
  mesaName?: string | null
  balcaoLabel?: string | null
}): string {
  const mesa = input.mesaName?.trim()
  if (mesa) {
    if (/^mesa\s+/i.test(mesa)) return mesa
    return `Mesa ${mesa}`
  }
  const balcao = input.balcaoLabel?.trim()
  if (balcao) return `Balcão ${balcao}`
  return 'Balcão'
}
