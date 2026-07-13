/** Posições padrão em grade para mesas sem layout salvo. */

export type MesaLayoutPos = { id: string; layoutX: number; layoutY: number }

export function defaultMesaGridPosition(index: number, cols = 6): { layoutX: number; layoutY: number } {
  const col = index % cols
  const row = Math.floor(index / cols)
  const layoutX = Math.round(8 + col * 15)
  const layoutY = Math.round(10 + row * 18)
  return {
    layoutX: Math.min(92, layoutX),
    layoutY: Math.min(88, layoutY),
  }
}

export function resolveMesaLayoutPositions(
  mesas: Array<{ id: string; order: number; layoutX: number | null; layoutY: number | null }>
): MesaLayoutPos[] {
  const sorted = [...mesas].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  return sorted.map((m, i) => {
    if (m.layoutX != null && m.layoutY != null) {
      return { id: m.id, layoutX: m.layoutX, layoutY: m.layoutY }
    }
    const def = defaultMesaGridPosition(i)
    return { id: m.id, layoutX: def.layoutX, layoutY: def.layoutY }
  })
}

export function clampLayoutPercent(n: number): number {
  return Math.max(2, Math.min(98, Math.round(n)))
}
