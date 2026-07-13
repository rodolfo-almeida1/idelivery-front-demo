'use client'

type Slots = 2 | 3

/**
 * Visual simples de pizza: preenche fatias conforme `filled` (0..slots).
 */
export function PizzaFractionPreview({
  slots,
  filled,
  crustColor = '#d4a574',
  filledColor = '#fcd34d',
  emptyColor = '#e5e7eb',
  size = 112,
  showLabel = true,
}: {
  slots: Slots
  filled: number
  crustColor?: string
  filledColor?: string
  emptyColor?: string
  size?: number
  showLabel?: boolean
}) {
  const r = size / 2 - 6
  const cx = size / 2
  const cy = size / 2
  const safeFilled = Math.max(0, Math.min(filled, slots))

  const wedgePath = (startDeg: number, endDeg: number) => {
    const rad = (d: number) => (d * Math.PI) / 180
    const x1 = cx + r * Math.cos(rad(startDeg))
    const y1 = cy + r * Math.sin(rad(startDeg))
    const x2 = cx + r * Math.cos(rad(endDeg))
    const y2 = cy + r * Math.sin(rad(endDeg))
    const large = endDeg - startDeg > 180 ? 1 : 0
    return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`
  }

  const slices: Array<{ start: number; end: number; idx: number }> =
    slots === 2
      ? [
          { start: 180, end: 360, idx: 0 },
          { start: 0, end: 180, idx: 1 },
        ]
      : [
          { start: 90, end: 210, idx: 0 },
          { start: 210, end: 330, idx: 1 },
          { start: 330, end: 450, idx: 2 },
        ]

  return (
    <div className="flex flex-col items-center gap-1">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={cx} cy={cy} r={r + 3} fill={crustColor} />
        {slices.map((s) => {
          const isOn = s.idx < safeFilled
          return (
            <path
              key={s.idx}
              d={wedgePath(s.start, s.end)}
              fill={isOn ? filledColor : emptyColor}
              stroke={crustColor}
              strokeWidth={2}
            />
          )
        })}
        <circle cx={cx} cy={cy} r={4} fill={crustColor} />
      </svg>
      {showLabel ? (
        <span className="text-xs font-medium opacity-80">
          {safeFilled}/{slots} {slots === 2 ? 'metades' : 'sabores'}
        </span>
      ) : null}
    </div>
  )
}
