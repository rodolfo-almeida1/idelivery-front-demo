/** Largura da bobina térmica (mm) — 58 ou 80. */

export type ThermalPaperWidth = 58 | 80

export function normalizeThermalPaperWidth(value: unknown): ThermalPaperWidth {
  const n = typeof value === 'number' ? value : Number(value)
  // 80 só quando explicitamente configurado — padrão seguro é 58mm
  if (n === 80) return 80
  return 58
}

/** Largura útil do cupom no preview HTML (menor que a bobina por margens da impressora). */
export function browserPrintPageWidthMm(paperWidth: ThermalPaperWidth): number {
  return paperWidth === 58 ? 58 : 80
}

export function browserPrintFontSizePx(paperWidth: ThermalPaperWidth): number {
  return paperWidth === 58 ? 12 : 13
}

/** Colunas de texto monoespaçado na bobina (ESC/POS e preview texto). */
export function receiptCharColumns(paperWidth: ThermalPaperWidth): number {
  return paperWidth === 58 ? 32 : 48
}
