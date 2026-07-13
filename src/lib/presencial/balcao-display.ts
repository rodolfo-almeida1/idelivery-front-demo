/** Rótulo exibido para comanda de balcão (mesaId null). */

export function balcaoComandaDisplayLabel(comanda: {
  id: string
  label?: string | null
}): string {
  const trimmed = comanda.label?.trim()
  if (trimmed) return trimmed
  return `Balcão #${comanda.id.slice(-4).toUpperCase()}`
}

/** Sugestão ao abrir nova comanda de balcão. */
export function suggestNextBalcaoLabel(openBalcaoCount: number): string {
  return `Balcão ${openBalcaoCount + 1}`
}
