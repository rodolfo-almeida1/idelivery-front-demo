/** Normalização para comparar bairros, nomes de zonas CUSTOM, etc. */
export function normalizeForMatch(s: string): string {
  return (s || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
}

export function deliveryLabelsMatch(a: string, b: string): boolean {
  const na = normalizeForMatch(a)
  const nb = normalizeForMatch(b)
  if (!na || !nb) return false
  if (na === nb || na.includes(nb) || nb.includes(na)) return true
  const wordsA = na.split(/\s+/).filter((w) => w.length >= 2)
  const wordsB = nb.split(/\s+/).filter((w) => w.length >= 2)
  return wordsA.some((wa) => wordsB.some((wb) => wa.includes(wb) || wb.includes(wa)))
}

export function bairroMatches(normalizedTyped: string, areaNeighborhoods: string[]): boolean {
  if (!normalizedTyped || areaNeighborhoods.length === 0) return false
  for (const bairro of areaNeighborhoods) {
    if (looksLikeCoordPair(bairro)) continue
    if (deliveryLabelsMatch(normalizedTyped, bairro)) return true
  }
  return false
}

/** Coordenadas CUSTOM salvas como "lat,lng" no array neighborhoods */
export function looksLikeCoordPair(value: string): boolean {
  const parts = String(value || '').split(',').map((s) => s.trim())
  if (parts.length !== 2) return false
  const lat = Number(parts[0])
  const lng = Number(parts[1])
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
}
