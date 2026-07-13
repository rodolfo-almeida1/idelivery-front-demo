'use client'

import Image from 'next/image'
import { CartItem } from '@/hooks/useCart'
import { formatCurrency } from '@/lib/utils/format'
import { Button } from '@/components/ui/button'
import { X, Plus, Minus, ShoppingBag, Tag, ChevronRight } from 'lucide-react'
import { CartSuggestions } from './CartSuggestions'
import { useState } from 'react'
import { resolveCartLinesWithBulkPricing } from '@/lib/menu/bulk-quantity-pricing'
import { groupCartItemModifiers } from '@/lib/checkout/cart-display'

interface Cart {
  items: CartItem[]
  subtotal: number
  deliveryFee: number
  discount: number
  couponCode?: string
  total: number
  resolvedLines?: ReturnType<typeof resolveCartLinesWithBulkPricing>
}

interface CartProps {
  tenantId: string
  cart: Cart
  updateItem: (index: number, updates: Partial<CartItem>) => void
  removeItem: (index: number) => void
  getItemCount: () => number
  onCheckout: () => void
  onClose: () => void
  applyCoupon?: (code: string | null) => Promise<void>
  removeCoupon?: () => void
  primaryColor?: string
}

export function Cart({
  tenantId,
  cart,
  updateItem,
  removeItem,
  getItemCount,
  onCheckout,
  onClose,
  applyCoupon,
  removeCoupon,
  primaryColor = '#3b82f6',
}: CartProps) {
  const [refreshKey, setRefreshKey] = useState(0)
  const [couponInput, setCouponInput] = useState('')
  const [couponLoading, setCouponLoading] = useState(false)
  const [showCoupon, setShowCoupon] = useState(false)

  const updateQuantity = (index: number, delta: number) => {
    const item = cart.items[index]
    const newQuantity = item.quantity + delta
    if (newQuantity > 0) {
      updateItem(index, { quantity: newQuantity })
    } else {
      removeItem(index)
    }
  }

  const resolvedLines =
    cart.resolvedLines && cart.resolvedLines.length === cart.items.length
      ? cart.resolvedLines
      : resolveCartLinesWithBulkPricing(cart.items)

  const itemTotal = (index: number) => resolvedLines[index]?.lineTotal ?? 0
  const itemUnitPrice = (index: number) => resolvedLines[index]?.resolvedUnitPrice ?? 0

  // Empty state
  if (cart.items.length === 0) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
        onClick={(e) => e.target === e.currentTarget && onClose()}
      >
        <div className="bg-black/40 backdrop-blur-sm absolute inset-0" />
        <div
          className="relative bg-white dark:bg-gray-900 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[85vh] animate-in slide-in-from-bottom duration-300 sm:animate-in fade-in zoom-in-95 duration-200"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="p-5 flex items-center justify-between border-b border-gray-100 dark:border-gray-800">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">Carrinho</h2>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 dark:text-gray-400 transition-colors"
              aria-label="Fechar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
            <div className="w-20 h-20 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center mb-6">
              <ShoppingBag className="h-10 w-10 text-gray-400 dark:text-gray-500" />
            </div>
            <p className="text-gray-600 dark:text-gray-400 font-medium mb-1">Seu carrinho está vazio</p>
            <p className="text-sm text-gray-500 dark:text-gray-500 mb-8">Adicione itens do cardápio para continuar</p>
            <Button
              onClick={onClose}
              className="rounded-2xl px-8 py-3 font-bold shadow-lg whitespace-nowrap"
              style={{ backgroundColor: primaryColor }}
            >
              Ver cardápio
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-black/40 backdrop-blur-sm absolute inset-0" />
      <div
        className="relative bg-white dark:bg-gray-900 w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[92vh] sm:max-h-[90vh] animate-in slide-in-from-bottom duration-300 sm:animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex-shrink-0 p-4 sm:p-5 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">Seu pedido</h2>
              <span
                className="min-w-[28px] h-7 px-2 rounded-full text-sm font-bold text-white flex items-center justify-center"
                style={{ backgroundColor: primaryColor }}
              >
                {getItemCount()}
              </span>
            </div>
            <button
              onClick={onClose}
              className="p-2.5 rounded-xl text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 dark:text-gray-400 transition-colors"
              aria-label="Fechar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Lista de itens - scroll */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-3">
          <CartSuggestions tenantId={tenantId} onExtraAdded={() => setRefreshKey((prev) => prev + 1)} />

          {cart.items.map((item, index) => (
            <div
              key={`${item.productId}-${index}`}
              className="flex gap-4 p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-800 transition-shadow hover:shadow-md"
            >
              {item.productImage ? (
                <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden flex-shrink-0 bg-gray-200 dark:bg-gray-700">
                  <Image
                    src={item.productImage}
                    alt={item.productName}
                    fill
                    className="object-cover"
                    sizes="96px"
                  />
                </div>
              ) : (
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl bg-gray-200 dark:bg-gray-700 flex-shrink-0 flex items-center justify-center">
                  <ShoppingBag className="h-8 w-8 text-gray-400" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <h3 className="font-bold text-gray-900 dark:text-white line-clamp-2">{item.productName}</h3>
                {item.pizzaMultiFlavor && item.pizzaMultiFlavor.slotCount > 1 && (
                  <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5 font-medium">
                    {item.pizzaMultiFlavor.slotCount} sabores · Tamanho: {item.pizzaMultiFlavor.sizeVariantName}
                  </p>
                )}
                {(item.variants?.length > 0 || item.extras?.length > 0) && (
                  <div className="mt-0.5 space-y-1">
                    {groupCartItemModifiers(item).map((g) => (
                      <div key={g.label}>
                        <p className="text-[11px] font-medium text-gray-600 dark:text-gray-400">
                          {g.label}
                        </p>
                        {g.lines.map((line) => (
                          <p
                            key={`${g.label}-${line}`}
                            className="text-xs text-gray-500 dark:text-gray-400"
                          >
                            {line}
                          </p>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
                {item.notes && (
                  <p className="text-xs text-gray-500 dark:text-gray-400 italic mt-0.5 line-clamp-1">Obs: {item.notes}</p>
                )}
                {resolvedLines[index]?.bulkApplied ? (
                  <p className="mt-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    {formatCurrency(itemUnitPrice(index))}/un
                    {resolvedLines[index]?.tierQuantityBasis
                      ? ` · faixa por ${resolvedLines[index]?.tierQuantityBasis} un no pedido`
                      : ''}
                  </p>
                ) : null}
                <div className="flex items-center justify-between gap-2 mt-3">
                  <div className="inline-flex items-center rounded-xl bg-white dark:bg-gray-700/80 border border-gray-200 dark:border-gray-600 overflow-hidden">
                    <button
                      onClick={() => updateQuantity(index, -1)}
                      className="p-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors"
                      aria-label="Diminuir"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="min-w-[32px] text-center font-bold text-sm text-gray-900 dark:text-white">
                      {item.quantity}
                    </span>
                    <button
                      onClick={() => updateQuantity(index, 1)}
                      className="p-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors"
                      aria-label="Aumentar"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-gray-900 dark:text-white" style={{ color: primaryColor }}>
                      {formatCurrency(itemTotal(index))}
                    </span>
                    <button
                      onClick={() => removeItem(index)}
                      className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                      aria-label="Remover"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Cupom */}
        {applyCoupon && removeCoupon && (
          <div className="flex-shrink-0 px-4 sm:px-5 pt-2">
            {cart.couponCode ? (
              <div
                className="flex items-center justify-between gap-2 px-4 py-3 rounded-2xl border"
                style={{ backgroundColor: `${primaryColor}12`, borderColor: `${primaryColor}30` }}
              >
                <span className="text-sm font-medium flex items-center gap-2" style={{ color: primaryColor }}>
                  <Tag className="h-4 w-4" />
                  {cart.couponCode} · -{formatCurrency(cart.discount)}
                </span>
                <button
                  onClick={removeCoupon}
                  className="text-sm font-bold hover:underline opacity-80"
                  style={{ color: primaryColor }}
                >
                  Remover
                </button>
              </div>
            ) : (
              <>
                {!showCoupon ? (
                  <button
                    onClick={() => setShowCoupon(true)}
                    className="flex items-center gap-2 text-sm font-medium text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300"
                  >
                    <Tag className="h-4 w-4" />
                    Tem cupom?
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Código do cupom"
                      className="flex-1 px-4 py-2.5 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-offset-0 focus:ring-gray-400 dark:focus:ring-gray-500"
                    />
                    <button
                      onClick={async () => {
                        if (!couponInput.trim()) return
                        setCouponLoading(true)
                        await applyCoupon(couponInput.trim())
                        setCouponLoading(false)
                      }}
                      disabled={couponLoading || !couponInput.trim()}
                      className="px-4 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-50 transition-opacity min-w-[48px] shrink-0"
                      style={{ backgroundColor: primaryColor }}
                    >
                      {couponLoading ? '...' : 'OK'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Footer fixo: totais + CTAs */}
        <div className="flex-shrink-0 p-4 sm:p-5 border-t border-gray-100 dark:border-gray-800 bg-gray-50/80 dark:bg-gray-800/50 rounded-b-3xl sm:rounded-b-3xl space-y-4">
          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between text-gray-600 dark:text-gray-400">
              <span>Subtotal</span>
              <span className="text-gray-900 dark:text-white">{formatCurrency(cart.subtotal)}</span>
            </div>
            {cart.deliveryFee > 0 && (
              <div className="flex justify-between text-gray-600 dark:text-gray-400">
                <span>Entrega</span>
                <span className="text-gray-900 dark:text-white">{formatCurrency(cart.deliveryFee)}</span>
              </div>
            )}
            {cart.discount > 0 && (
              <div className="flex justify-between font-medium" style={{ color: primaryColor }}>
                <span>Desconto</span>
                <span>-{formatCurrency(cart.discount)}</span>
              </div>
            )}
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-gray-200 dark:border-gray-700">
            <span className="text-lg font-bold text-gray-900 dark:text-white">Total</span>
            <span className="text-2xl font-black" style={{ color: primaryColor }}>
              {formatCurrency(cart.total)}
            </span>
          </div>
          <div className="flex gap-3 pt-1">
            <Button
              onClick={onClose}
              variant="outline"
              className="flex-1 min-w-0 rounded-2xl h-12 font-bold border-2 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 px-4 whitespace-nowrap"
            >
              Continuar comprando
            </Button>
            <Button
              onClick={onCheckout}
              className="flex-1 min-w-0 rounded-2xl h-14 font-black text-white shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-2 px-4"
              style={{ backgroundColor: primaryColor }}
            >
              Finalizar
              <ChevronRight className="h-5 w-5 shrink-0" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
