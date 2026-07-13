'use client'

import { useCheckoutTheme } from './CheckoutThemeContext'

type Props = {
  step: number
  totalSteps?: number
}

export function CheckoutStepDots({ step, totalSteps = 4 }: Props) {
  const theme = useCheckoutTheme()

  return (
    <div className="flex items-center justify-center gap-2">
      {Array.from({ length: totalSteps }).map((_, i) => (
        <span
          key={i}
          className="h-2 w-2 rounded-full transition-colors"
          style={{
            backgroundColor: i + 1 <= step ? theme.accentColor : theme.textMuted,
          }}
        />
      ))}
    </div>
  )
}
