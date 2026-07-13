/** Normaliza nome de bairro para comparação (igual ao painel / OSM). */
export function normalizeDeliveryZoneKey(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export function isLegacyWholeCityZoneName(name: string | null | undefined): boolean {
  return /\(toda a cidade\)/i.test(String(name || ''))
}

/** Zona antiga: nome do bairro no campo name, neighborhoods vazio, sem "(toda a cidade)". */
export function isLegacyNamedNeighborhoodZone(zone: {
  neighborhoods: string[]
  name: string
}): boolean {
  const n = (zone.neighborhoods || []).length
  if (n > 0) return false
  const name = String(zone.name || '').trim()
  if (!name) return false
  if (isLegacyWholeCityZoneName(name)) return false
  return true
}

export type DeliveryZoneCityMatchOpts = {
  /** Chaves normalizadas dos bairros retornados pelo OSM para o município */
  osmNeighborhoodKeys?: Set<string>
  /** Chaves normalizadas de todas as linhas do formulário (inclui desmarcados) */
  formNeighborhoodKeys?: Set<string>
  /**
   * Quando todas as zonas do tenant ainda não têm city/state (legado), incluir zonas por nome
   * ao montar o formulário da cidade escolhida. Não usar para decidir delete no sync.
   */
  tenantZonesAreAllUncity?: boolean
}

/**
 * Identifica se uma zona cadastrada pertence ao município/UF (inclui registros legados sem city/state).
 */
export function deliveryZoneBelongsToCity(
  zone: {
    city?: string | null
    state?: string | null
    name: string
    neighborhoods: string[]
  },
  city: string,
  state: string,
  opts?: DeliveryZoneCityMatchOpts
): boolean {
  const c = city.trim()
  const st = state.trim().toUpperCase()
  const nh = zone.neighborhoods || []

  if (zone.city?.trim() && zone.state?.trim()) {
    return zone.city.trim() === c && zone.state.trim().toUpperCase() === st
  }

  const n = (zone.name || '').trim()

  if (nh.length === 0 && /\(toda a cidade\)/i.test(n)) {
    const cityPart = n.replace(/\s*\([^)]*toda a cidade[^)]*\)\s*$/i, '').trim()
    return cityPart === c
  }

  const parts = n.split(' - ').map((p) => p.trim())
  if (parts.length >= 2) {
    const [a, b] = parts
    if (a === c && (b.toUpperCase() === st || (b.length === 2 && b.toUpperCase() === st))) return true
  }
  if (parts.length === 1 && parts[0] === c) return true

  if (opts && isLegacyNamedNeighborhoodZone({ neighborhoods: nh, name: n })) {
    const k = normalizeDeliveryZoneKey(n)
    if (opts.formNeighborhoodKeys?.has(k)) return true
    if (opts.osmNeighborhoodKeys?.has(k)) return true
    if (opts.tenantZonesAreAllUncity) return true
  }

  return false
}
