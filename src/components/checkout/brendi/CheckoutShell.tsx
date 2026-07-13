'use client'

import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { CheckoutStepDots } from './CheckoutStepDots'
import { useCheckoutTheme } from './CheckoutThemeContext'
import { publicMenuThemePageStyle } from '@/lib/menu/public-menu-theme'

type Props = {
  slug: string
  title: string
  step: number
  totalSteps?: number
  onBack?: () => void
  headerRight?: React.ReactNode
  footer?: React.ReactNode
  children: React.ReactNode
}

/** Layout centralizado estilo Brendi para o fluxo de checkout. */
export function CheckoutShell({
  slug,
  title,
  step,
  totalSteps = 4,
  onBack,
  headerRight,
  footer,
  children,
}: Props) {
  const theme = useCheckoutTheme()

  return (
    <div
      className="min-h-screen pb-[max(6rem,env(safe-area-inset-bottom))]"
      style={publicMenuThemePageStyle(theme)}
    >
      <div className="mx-auto w-full max-w-lg px-4 py-4 sm:py-6">
        <div
          className="overflow-hidden rounded-3xl shadow-sm"
          style={{ backgroundColor: theme.cardBg, border: `1px solid ${theme.cardBorder}` }}
        >
          <div
            className="relative flex items-center justify-center px-4 py-4"
            style={{ borderBottom: `1px solid ${theme.cardBorder}` }}
          >
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="absolute left-3 flex h-10 w-10 items-center justify-center rounded-full transition-colors"
                style={{
                  border: `1px solid ${theme.inputBorder}`,
                  backgroundColor: theme.cardBg,
                  color: theme.textPrimary,
                }}
                aria-label="Voltar"
              >
                <ArrowLeft className="h-5 w-5" style={{ color: theme.accentColor }} />
              </button>
            ) : (
              <Link
                href={`/${slug}`}
                className="absolute left-3 flex h-10 w-10 items-center justify-center rounded-full transition-colors"
                style={{
                  border: `1px solid ${theme.inputBorder}`,
                  backgroundColor: theme.cardBg,
                  color: theme.textPrimary,
                }}
                aria-label="Voltar ao cardápio"
              >
                <ArrowLeft className="h-5 w-5" style={{ color: theme.accentColor }} />
              </Link>
            )}
            <h1 className="text-lg font-bold" style={{ color: theme.textPrimary }}>
              {title}
            </h1>
            {headerRight ? <div className="absolute right-3">{headerRight}</div> : null}
          </div>

          <div className="px-4 py-5 sm:px-6">{children}</div>

          {footer ? (
            <div className="px-4 py-4 sm:px-6" style={{ borderTop: `1px solid ${theme.cardBorder}` }}>
              <CheckoutStepDots step={step} totalSteps={totalSteps} />
              <div className="mt-4">{footer}</div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
