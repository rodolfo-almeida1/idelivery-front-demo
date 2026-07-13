'use client'

import { useCheckoutTheme } from './CheckoutThemeContext'

type Props = {
  children: React.ReactNode
  onClick?: () => void
  disabled?: boolean
  type?: 'button' | 'submit'
}

export function CheckoutPrimaryButton({
  children,
  onClick,
  disabled,
  type = 'button',
}: Props) {
  const theme = useCheckoutTheme()

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="flex min-h-[52px] w-full items-center justify-center rounded-2xl px-4 py-3.5 text-base font-bold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-45"
      style={{
        backgroundColor: disabled ? theme.textMuted : theme.accentColor,
      }}
    >
      {children}
    </button>
  )
}
