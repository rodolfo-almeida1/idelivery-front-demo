import type { CouponType } from '@prisma/client'
import { Bike, Gift, Percent, Ticket } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export type CouponFormType = CouponType

export const COUPON_TYPE_OPTIONS: {
  value: CouponFormType
  label: string
  icon: LucideIcon
  disabled?: boolean
  hint?: string
}[] = [
  { value: 'FIXED', label: 'Desconto Fixo', icon: Ticket },
  { value: 'PERCENTAGE', label: 'Desconto Percentual', icon: Percent },
  { value: 'FREE_SHIPPING', label: 'Frete Grátis', icon: Bike },
  {
    value: 'GIFT',
    label: 'Brinde',
    icon: Gift,
    disabled: true,
    hint: 'Em breve',
  },
]

export function couponTypeLabel(type: CouponType): string {
  switch (type) {
    case 'PERCENTAGE':
      return 'Percentual'
    case 'FIXED':
      return 'Valor fixo'
    case 'FREE_SHIPPING':
      return 'Frete grátis'
    case 'GIFT':
      return 'Brinde'
    default:
      return type
  }
}

export function formatCouponDiscount(type: CouponType, value: number): string {
  if (type === 'PERCENTAGE') return `${value}%`
  if (type === 'FREE_SHIPPING') return 'Frete grátis'
  if (type === 'GIFT') return 'Brinde'
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
}

export function parseMoneyBrInput(raw: string): number {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return 0
  return parseInt(digits, 10) / 100
}

export function formatMoneyBrInput(value: number | null | undefined): string {
  const n = value ?? 0
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
