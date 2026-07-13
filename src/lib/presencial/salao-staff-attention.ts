/** Resumo curto para SSE / som no PDV (garçom ou PDV lançou itens). */
export function buildSalaoStaffAttentionSummary(input: {
  mesaName: string | null
  comandaId: string
  itemsText: string
  waiterName?: string | null
}): string {
  const where = input.mesaName ? input.mesaName : 'Balcão'
  const who = input.waiterName?.trim() ? `Garçom ${input.waiterName.trim()}` : 'Salão'
  return `${who}|${where}|${input.comandaId}|${input.itemsText}`
}

export function parseSalaoStaffAttentionSummary(summary: string | null | undefined): {
  who: string
  where: string
  comandaId: string
  itemsText: string
} | null {
  if (!summary?.includes('|')) return null
  const [who, where, comandaId, ...rest] = summary.split('|')
  if (!who || !where || !comandaId) return null
  return { who, where, comandaId, itemsText: rest.join('|') }
}
