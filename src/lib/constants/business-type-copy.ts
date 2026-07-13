/**
 * Textos e placeholders adaptados ao tipo de negócio do tenant.
 * Usado em Observações (modal do carrinho, checkout, pedidos) e em outros pontos da UI.
 */

export const BUSINESS_TYPES = [
  'HAMBURGUERIA',
  'PIZZARIA',
  'RESTAURANTE',
  'LANCHONETE',
  'DISTRIBUIDORA_BEBIDAS',
  'MERCADO',
  'PADARIA',
  'SALGATERIA',
  'ACADEMIA_ALIMENTOS',
  'OUTROS',
] as const

export type BusinessType = (typeof BUSINESS_TYPES)[number]

/** Placeholder do campo Observações no modal de adicionar ao carrinho / checkout */
const OBSERVATIONS_PLACEHOLDER: Record<BusinessType, string> = {
  HAMBURGUERIA: 'Ex: Sem cebola, ponto da carne ao seu gosto, molho à parte...',
  PIZZARIA: 'Ex: Borda recheada, mais queijo, bem assada, molho à parte...',
  RESTAURANTE: 'Ex: Sem cebola, ponto da carne mal passada, sem glúten...',
  LANCHONETE: 'Ex: Sem cebola, molho à parte, ponto do ovo...',
  DISTRIBUIDORA_BEBIDAS: 'Ex: Horário preferido de entrega, deixar na portaria, gelada/ambiente...',
  MERCADO: 'Ex: Entregar na portaria, deixar com vizinho, horário...',
  PADARIA: 'Ex: Pão bem quentinho, fatias grossas, sem gergelim...',
  SALGATERIA: 'Ex: Retirar às 18h, separar molhos, evento para 50 pessoas...',
  ACADEMIA_ALIMENTOS: 'Ex: Dieta low carb, sem lactose, porção extra de proteína...',
  OUTROS: 'Ex: Alguma observação para seu pedido...',
}

/**
 * Retorna o placeholder de observações adequado ao tipo de negócio.
 * Fallback genérico se businessType for null/undefined ou não mapeado.
 */
export function getObservationsPlaceholder(businessType: string | null | undefined): string {
  if (!businessType) return OBSERVATIONS_PLACEHOLDER.OUTROS
  const key = businessType.toUpperCase() as BusinessType
  return OBSERVATIONS_PLACEHOLDER[key] ?? OBSERVATIONS_PLACEHOLDER.OUTROS
}
