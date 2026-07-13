import { cn } from '@/lib/utils'

type LogoProps = {
  className?: string
  height?: number
}

/** Wordmark iFood oficial (#EA1D2C) */
export function IfoodLogoMark({ className, height = 20 }: LogoProps) {
  const w = Math.round(height * 3)
  return (
    <svg
      width={w}
      height={height}
      viewBox="0 0 60 20"
      className={cn('shrink-0', className)}
      role="img"
      aria-label="iFood"
    >
      <rect width="60" height="20" rx="5" fill="#EA1D2C" />
      <text
        x="30"
        y="14.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="11"
        fontWeight="700"
        fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
      >
        ifood
      </text>
    </svg>
  )
}

export function IfoodLogoIcon({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#EA1D2C] p-1.5',
        className
      )}
    >
      <IfoodLogoMark height={14} className="w-full" />
    </div>
  )
}

/** Wordmark Quero Delivery (#9B4DEE / #6700A2) */
export function QueroDeliveryLogoMark({ className, height = 18 }: LogoProps) {
  const w = Math.round(height * 5.8)
  return (
    <svg
      width={w}
      height={height}
      viewBox="0 0 104 18"
      className={cn('shrink-0', className)}
      role="img"
      aria-label="Quero Delivery"
    >
      <text
        x="0"
        y="14"
        fill="#9B4DEE"
        fontSize="13"
        fontWeight="800"
        fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
      >
        quero
      </text>
      <text
        x="44"
        y="14"
        fill="#E0457B"
        fontSize="11"
        fontWeight="700"
        fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
      >
        delivery
      </text>
    </svg>
  )
}

export function QueroDeliveryLogoIcon({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br from-[#6700A2] to-[#9B4DEE] p-1',
        className
      )}
    >
      <QueroDeliveryLogoMark height={12} />
    </div>
  )
}
