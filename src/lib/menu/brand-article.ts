export type BrandArticlePreposition = 'na' | 'no'

export function normalizeBrandArticlePreposition(value: unknown): BrandArticlePreposition {
  return String(value ?? '').trim().toLowerCase() === 'no' ? 'no' : 'na'
}

/** Ex.: "Vou na Pizzaria" / "Vou no Hamburguer Bom" */
export function brandVisitPhrase(
  storeName: string,
  preposition: BrandArticlePreposition = 'na'
): string {
  const name = String(storeName || '').trim() || 'sua loja'
  return preposition === 'no' ? `Vou no ${name}` : `Vou na ${name}`
}

/** Para o agente: como referir a loja em frases ("na Pizzaria" vs "no Hamburguer"). */
export function brandWithArticle(
  storeName: string,
  preposition: BrandArticlePreposition = 'na'
): string {
  const name = String(storeName || '').trim() || 'loja'
  return `${preposition} ${name}`
}

/** Artigo de referência à loja: "da" (feminino) ou "do" (masculino), conforme na/no. */
export function brandFromArticle(preposition: BrandArticlePreposition = 'na'): 'da' | 'do' {
  return preposition === 'no' ? 'do' : 'da'
}

/** Ex.: "da Tapioca do Sertão" / "do Tapioca do Sertão" */
export function brandFromStorePhrase(
  storeName: string,
  preposition: BrandArticlePreposition = 'na'
): string {
  const name = String(storeName || '').trim() || 'loja'
  return `${brandFromArticle(preposition)} ${name}`
}
