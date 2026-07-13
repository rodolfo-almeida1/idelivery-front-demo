'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Pencil, Pizza, Plus, Tag, Trash2, X } from 'lucide-react'
import type { CartItem } from '@/hooks/useCart'
import { formatCurrency } from '@/lib/utils/format'
import { calcCartItemTotal, groupCartItemModifiers } from '@/lib/checkout/cart-display'
import { useCheckoutTheme } from './CheckoutThemeContext'

type Props = {
  items: CartItem[]
  subtotal: number
  deliveryFeeLabel: string
  total: number
  couponCode?: string | null
  discount?: number
  slug: string
  onClear: () => void
  onUpdateQuantity: (index: number, delta: number) => void
  onRemove: (index: number) => void
  onApplyCoupon: (code: string) => Promise<void>
  onRemoveCoupon: () => void
}

export function CheckoutCartStep({
  items,
  subtotal,
  deliveryFeeLabel,
  total,
  couponCode,
  discount = 0,
  slug,
  onClear,
  onUpdateQuantity,
  onRemove,
  onApplyCoupon,
  onRemoveCoupon,
}: Props) {
  const theme = useCheckoutTheme()

  return (
    <>
      <div className="mb-4 flex justify-end">
        <button
          type="button"
          onClick={onClear}
          className="text-sm font-medium"
          style={{ color: theme.textMuted }}
        >
          Limpar
        </button>
      </div>

      <div className="space-y-6">
        {items.map((item, index) => (
          <CheckoutCartItemRow
            key={`${item.productId}-${index}`}
            item={item}
            onRemove={() => onRemove(index)}
            onUpdateQuantity={(delta) => onUpdateQuantity(index, delta)}
          />
        ))}
      </div>

      <Link
        href={`/${slug}`}
        className="mt-6 block text-center text-sm font-semibold hover:underline"
        style={{ color: theme.accentColor }}
      >
        Adicionar mais itens
      </Link>

      <CheckoutCouponField
        couponCode={couponCode}
        discount={discount}
        onApply={onApplyCoupon}
        onRemove={onRemoveCoupon}
      />

      <div
        className="mt-6 space-y-2 pt-4 text-sm"
        style={{ borderTop: `1px solid ${theme.cardBorder}` }}
      >
        <div className="flex justify-between" style={{ color: theme.textSecondary }}>
          <span>Subtotal</span>
          <span className="font-medium" style={{ color: theme.textPrimary }}>
            {formatCurrency(subtotal)}
          </span>
        </div>
        <div className="flex justify-between" style={{ color: theme.textSecondary }}>
          <span>Taxa de entrega</span>
          <span style={{ color: theme.textMuted }}>{deliveryFeeLabel}</span>
        </div>
        {discount > 0 && (
          <div className="flex justify-between font-medium" style={{ color: theme.accentColor }}>
            <span>Desconto</span>
            <span>-{formatCurrency(discount)}</span>
          </div>
        )}
        <div className="flex justify-between pt-2 text-lg font-bold" style={{ color: theme.textPrimary }}>
          <span>Total</span>
          <span>{formatCurrency(total)}</span>
        </div>
      </div>
    </>
  )
}

function CheckoutCartItemRow({
  item,
  onRemove,
  onUpdateQuantity,
}: {
  item: CartItem
  onRemove: () => void
  onUpdateQuantity: (delta: number) => void
}) {
  const theme = useCheckoutTheme()
  const groups = groupCartItemModifiers(item)
  const total = calcCartItemTotal(item)

  return (
    <div
      className="relative pb-6 last:border-0"
      style={{ borderBottom: `1px solid ${theme.cardBorder}` }}
    >
      <button
        type="button"
        onClick={onRemove}
        className="absolute right-0 top-0 p-1"
        style={{ color: theme.textMuted }}
        aria-label="Remover item"
      >
        <X className="h-4 w-4" />
      </button>

      <div className="flex gap-3">
        <div className="relative shrink-0">
          {item.productImage ? (
            <div
              className="relative h-14 w-14 overflow-hidden rounded-xl"
              style={{ backgroundColor: theme.surfaceMuted }}
            >
              <Image src={item.productImage} alt={item.productName} fill className="object-cover" sizes="56px" />
            </div>
          ) : (
            <div
              className="flex h-14 w-14 items-center justify-center rounded-xl"
              style={{ backgroundColor: theme.surfaceMuted, color: theme.textMuted }}
            >
              <Pizza className="h-7 w-7" />
            </div>
          )}
          <span
            className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full border-2 text-white shadow"
            style={{ backgroundColor: theme.accentColor, borderColor: theme.cardBg }}
            aria-hidden
          >
            <Pencil className="h-3 w-3" />
          </span>
        </div>

        <div className="min-w-0 flex-1 pr-6">
          <p className="font-bold" style={{ color: theme.textPrimary }}>
            {item.productName}
          </p>
          {groups.map((g) => (
            <div key={g.label} className="mt-1">
              <p className="text-xs font-semibold" style={{ color: theme.textSecondary }}>
                {g.label}
              </p>
              {g.lines.map((line) => (
                <p key={line} className="text-xs" style={{ color: theme.accentColor }}>
                  {line}
                </p>
              ))}
            </div>
          ))}
          {item.notes ? (
            <p className="mt-1 text-xs italic" style={{ color: theme.textMuted }}>
              Obs: {item.notes}
            </p>
          ) : null}
          <p className="mt-2 font-bold" style={{ color: theme.textPrimary }}>
            {formatCurrency(total)}
          </p>
        </div>
      </div>

      <div className="mt-3 flex justify-end">
        <div
          className="inline-flex items-center gap-3 rounded-xl px-2 py-1"
          style={{ border: `1px solid ${theme.inputBorder}` }}
        >
          <button
            type="button"
            onClick={() => onUpdateQuantity(-1)}
            className="p-1.5"
            style={{ color: theme.textSecondary }}
            aria-label={item.quantity <= 1 ? 'Remover' : 'Diminuir'}
          >
            {item.quantity <= 1 ? <Trash2 className="h-4 w-4" /> : <span className="text-lg leading-none">−</span>}
          </button>
          <span className="min-w-[1.25rem] text-center text-sm font-bold" style={{ color: theme.textPrimary }}>
            {item.quantity}
          </span>
          <button
            type="button"
            onClick={() => onUpdateQuantity(1)}
            className="p-1.5"
            style={{ color: theme.accentColor }}
            aria-label="Aumentar"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

function CheckoutCouponField({
  couponCode,
  discount,
  onApply,
  onRemove,
}: {
  couponCode?: string | null
  discount?: number
  onApply: (code: string) => Promise<void>
  onRemove: () => void
}) {
  const theme = useCheckoutTheme()
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)

  if (couponCode) {
    return (
      <div
        className="mt-6 flex items-center justify-between rounded-2xl border px-4 py-3"
        style={{ borderColor: `${theme.accentColor}40`, backgroundColor: `${theme.accentColor}0a` }}
      >
        <span className="flex items-center gap-2 text-sm font-medium" style={{ color: theme.accentColor }}>
          <Tag className="h-4 w-4" />
          {couponCode} · -{formatCurrency(discount ?? 0)}
        </span>
        <button
          type="button"
          onClick={onRemove}
          className="text-sm font-semibold hover:underline"
          style={{ color: theme.accentColor }}
        >
          Remover
        </button>
      </div>
    )
  }

  return (
    <div
      className="mt-6 flex items-center gap-2 rounded-2xl border px-4 py-2.5"
      style={{
        borderColor: theme.inputBorder,
        backgroundColor: theme.surfaceMuted,
      }}
    >
      <Tag className="h-4 w-4 shrink-0" style={{ color: theme.textMuted }} />
      <input
        type="text"
        value={input}
        onChange={(e) => setInput(e.target.value.toUpperCase())}
        placeholder="Inserir código do cupom"
        className="min-w-0 flex-1 bg-transparent text-sm outline-none"
        style={{ color: theme.textPrimary }}
      />
      <button
        type="button"
        disabled={!input.trim() || loading}
        onClick={async () => {
          setLoading(true)
          await onApply(input.trim())
          setLoading(false)
        }}
        className="shrink-0 text-sm font-bold disabled:opacity-40"
        style={{ color: theme.accentColor }}
      >
        {loading ? '...' : 'Adicionar'}
      </button>
    </div>
  )
}
