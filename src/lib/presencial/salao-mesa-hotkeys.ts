import type { SalaoMesaWithComanda } from '@/lib/presencial/types'

/** Mesas 1–9 para atalho no PDV (tecla numérica). */
export function buildMesaHotkeyMap(mesas: SalaoMesaWithComanda[]): Map<number, SalaoMesaWithComanda> {
  const map = new Map<number, SalaoMesaWithComanda>()
  const sorted = [...mesas].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'pt-BR'))

  for (const mesa of sorted) {
    const match = mesa.name.match(/(?:mesa\s*)?(\d{1,2})\b/i)
    if (!match) continue
    const n = parseInt(match[1], 10)
    if (n >= 1 && n <= 9 && !map.has(n)) map.set(n, mesa)
  }

  for (let i = 0; i < sorted.length && i < 9; i++) {
    const n = i + 1
    if (!map.has(n)) map.set(n, sorted[i])
  }

  return map
}

export function mesaHotkeyLabel(mesa: SalaoMesaWithComanda, hotkeyMap: Map<number, SalaoMesaWithComanda>): number | null {
  for (const [n, m] of hotkeyMap) {
    if (m.id === mesa.id) return n
  }
  return null
}
