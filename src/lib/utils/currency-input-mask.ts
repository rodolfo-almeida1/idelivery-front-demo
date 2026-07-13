import type { ClipboardEvent, KeyboardEvent } from 'react'

export const DEFAULT_MONEY_MASK = '0,00'

const MAX_CENTS = 99_999_999_999

export function maskMoneyFromDigitsInput(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (digits.length === 0) return DEFAULT_MONEY_MASK
  const cents = Math.min(parseInt(digits.slice(0, 14), 10), MAX_CENTS)
  return (cents / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export function parseMoneyMaskDisplay(display: string): number {
  const digits = display.replace(/\D/g, '')
  if (digits.length === 0) return 0
  return Math.round(parseInt(digits, 10)) / 100
}

export function formatNumberToMoneyMask(value: number): string {
  const cents = Math.max(0, Math.round(value * 100))
  return maskMoneyFromDigitsInput(String(cents))
}

function moneyCentsFromDisplay(display: string): number {
  return Math.round(parseMoneyMaskDisplay(display) * 100)
}

export function moneyMaskKeyDown(
  e: KeyboardEvent<HTMLInputElement>,
  currentValue: string,
  onChange: (value: string) => void
): void {
  const navKeys = ['Tab', 'ArrowLeft', 'ArrowRight', 'Home', 'End']
  if (navKeys.includes(e.key)) return
  if (e.ctrlKey || e.metaKey || e.altKey) return

  if (e.key === 'Backspace' || e.key === 'Delete') {
    e.preventDefault()
    const cents = Math.floor(moneyCentsFromDisplay(currentValue) / 10)
    onChange(maskMoneyFromDigitsInput(String(cents)))
    return
  }

  if (/^\d$/.test(e.key)) {
    e.preventDefault()
    const cents = moneyCentsFromDisplay(currentValue) * 10 + parseInt(e.key, 10)
    if (cents > MAX_CENTS) return
    onChange(maskMoneyFromDigitsInput(String(cents)))
    return
  }

  if (e.key.length === 1) {
    e.preventDefault()
  }
}

export function moneyMaskPaste(
  e: ClipboardEvent<HTMLInputElement>,
  onChange: (value: string) => void
): void {
  e.preventDefault()
  const text = e.clipboardData.getData('text')
  if (text) onChange(maskMoneyFromDigitsInput(text))
}
