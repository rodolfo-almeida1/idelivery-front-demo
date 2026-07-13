'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { toast } from '@/hooks/useToast'
import { formatCurrency } from '@/lib/utils/format'
import {
  cartSubtotalWithBulkPricing,
  resolveCartLinesWithBulkPricing,
  validateBulkFlavorLimitAfterChange,
  validateCartBulkFlavorLimits,
  type CartBulkPricingMeta,
  type ResolvedCartLine,
} from '@/lib/menu/bulk-quantity-pricing'

export interface CartItem {
  productId: string
  productName: string
  productImage?: string | null
  quantity: number
  price: number
  salesChannel?: string | null
  partyUnitCount?: number | null
  bulkPricingMeta?: CartBulkPricingMeta | null
  variants: Array<{ id?: string; name: string; value?: string; price?: number; variantGroup?: string | null }>
  extras: Array<{ id?: string; name: string; price: number; extraGroupLabel?: string | null }>
  notes?: string
  /** Pizza 2/3 sabores: metadados para exibição e desduplicação no carrinho */
  pizzaMultiFlavor?: {
    slotCount: number
    flavorProductIds: string[]
    sizeVariantName: string
    pricingMode: string
    unitPrice: number
  }
}

interface CartState {
  items: CartItem[]
  subtotal: number
  deliveryFee: number
  discount: number
  couponCode?: string
  total: number
  resolvedLines: ResolvedCartLine[]
}

const CART_KEY_PREFIX = 'idelivery-cart-'

function calculateItemTotal(item: CartItem): number {
  return resolveCartLinesWithBulkPricing([item])[0]?.lineTotal ?? 0
}

interface StoredCart {
  items: CartItem[]
  deliveryFee?: number
  discount?: number
  couponCode?: string | null
}

function loadCartFromStorage(tenantId: string): CartItem[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(CART_KEY_PREFIX + tenantId)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) return parsed
    if (parsed?.items && Array.isArray(parsed.items)) return parsed.items
    return []
  } catch {
    return []
  }
}

function loadFullCartFromStorage(tenantId: string): StoredCart {
  if (typeof window === 'undefined') return { items: [] }
  try {
    const raw = localStorage.getItem(CART_KEY_PREFIX + tenantId)
    if (!raw) return { items: [] }
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) return { items: parsed }
    return {
      items: Array.isArray(parsed?.items) ? parsed.items : [],
      deliveryFee: parsed?.deliveryFee ?? 0,
      discount: parsed?.discount ?? 0,
      couponCode: parsed?.couponCode ?? null,
    }
  } catch {
    return { items: [] }
  }
}

function saveCartToStorage(tenantId: string, items: CartItem[], extra?: { deliveryFee?: number; discount?: number; couponCode?: string | null }) {
  if (typeof window === 'undefined') return
  try {
    const payload = Array.isArray(items)
      ? { items, deliveryFee: extra?.deliveryFee ?? 0, discount: extra?.discount ?? 0, couponCode: extra?.couponCode ?? null }
      : { items: [], deliveryFee: 0, discount: 0, couponCode: null }
    localStorage.setItem(CART_KEY_PREFIX + tenantId, JSON.stringify(payload))
  } catch (e) {
    console.error('Erro ao salvar carrinho:', e)
  }
}

function itemsMatch(a: CartItem, b: Omit<CartItem, 'quantity'>): boolean {
  if (a.productId !== b.productId) return false
  const aNotes = (a.notes || '').trim()
  const bNotes = (b.notes || '').trim()
  if (aNotes !== bNotes) return false
  const ap = a.pizzaMultiFlavor
  const bp = b.pizzaMultiFlavor
  if (!!ap !== !!bp) return false
  if (ap && bp) {
    if (ap.slotCount !== bp.slotCount || ap.pricingMode !== bp.pricingMode) return false
    if (ap.sizeVariantName !== bp.sizeVariantName) return false
    if (ap.flavorProductIds.length !== bp.flavorProductIds.length) return false
    if (!ap.flavorProductIds.every((id, i) => id === bp.flavorProductIds[i])) return false
  }
  if (a.bulkPricingMeta?.groupId !== b.bulkPricingMeta?.groupId) return false
  if (a.extras.length !== b.extras.length) return false
  const vMatch = a.variants.every((v, i) => {
    const other = b.variants[i]
    if (!other) return false
    if ((v.id || v.name) !== (other.id || other.name)) return false
    if (a.bulkPricingMeta || b.bulkPricingMeta) return true
    return (v.price ?? 0) === (other.price ?? 0)
  })
  if (!vMatch) return false
  const eMatch = a.extras.every(
    (e, i) => e.name === b.extras[i]?.name && e.price === b.extras[i]?.price
  )
  return eMatch
}

export function useCart(tenantId: string, options?: { isSalgateria?: boolean }) {
  const isSalgateria = options?.isSalgateria === true
  const [items, setItems] = useState<CartItem[]>([])
  const [deliveryFee, setDeliveryFeeState] = useState(0)
  const [discount, setDiscountState] = useState(0)
  const [couponCode, setCouponCodeState] = useState<string | null>(null)

  useEffect(() => {
    if (!tenantId) return
    const stored = loadFullCartFromStorage(tenantId)
    setItems(stored.items)
    setDeliveryFeeState(stored.deliveryFee ?? 0)
    setDiscountState(stored.discount ?? 0)
    setCouponCodeState(stored.couponCode ?? null)
  }, [tenantId])

  useEffect(() => {
    if (!tenantId) return
    saveCartToStorage(tenantId, items, {
      deliveryFee,
      discount,
      couponCode,
    })
  }, [tenantId, items, deliveryFee, discount, couponCode])

  const subtotal = useMemo(() => cartSubtotalWithBulkPricing(items), [items])
  const resolvedLines = useMemo(() => resolveCartLinesWithBulkPricing(items), [items])
  const total = Math.max(0, subtotal + deliveryFee - discount)

  const cart: CartState = {
    items,
    subtotal,
    deliveryFee,
    discount,
    couponCode: couponCode ?? undefined,
    total,
    resolvedLines,
  }

  const addItem = useCallback(
    (item: Omit<CartItem, 'quantity'> & { quantity?: number }) => {
      if (!tenantId) return false
      const qty = item.quantity ?? 1
      const newItem: CartItem = {
        ...item,
        quantity: qty,
        variants: item.variants || [],
        extras: item.extras || [],
        pizzaMultiFlavor: item.pizzaMultiFlavor,
      }

      let rejected = false
      setItems((prev) => {
        if (isSalgateria && newItem.bulkPricingMeta?.groupId) {
          const check = validateBulkFlavorLimitAfterChange(
            prev,
            {
              productId: newItem.productId,
              quantity: qty,
              partyUnitCount: newItem.partyUnitCount,
              bulkPricingMeta: newItem.bulkPricingMeta,
            },
            { isSalgateria: true }
          )
          if (!check.ok) {
            rejected = true
            toast({ title: 'Limite de sabores', description: check.message, variant: 'destructive' })
            return prev
          }
        }

        const existing = prev.find((i) => itemsMatch(i, newItem))
        if (existing) {
          return prev.map((i) =>
            itemsMatch(i, newItem)
              ? { ...i, quantity: i.quantity + qty }
              : i
          )
        }
        return [...prev, { ...newItem, quantity: qty }]
      })
      return !rejected
    },
    [tenantId, isSalgateria]
  )

  /** Adiciona vários itens de uma vez (ex.: montagem de festa com vários sabores). */
  const addItems = useCallback(
    (itemsToAdd: Array<Omit<CartItem, 'quantity'> & { quantity: number }>): boolean => {
      if (!tenantId || itemsToAdd.length === 0) return false

      let rejected = false
      setItems((prev) => {
        let next = [...prev]

        for (const raw of itemsToAdd) {
          const newItem: CartItem = {
            ...raw,
            quantity: raw.quantity,
            variants: raw.variants || [],
            extras: raw.extras || [],
            pizzaMultiFlavor: raw.pizzaMultiFlavor,
          }

          if (isSalgateria && newItem.bulkPricingMeta?.groupId) {
            const check = validateBulkFlavorLimitAfterChange(
              next,
              {
                productId: newItem.productId,
                quantity: newItem.quantity,
                partyUnitCount: newItem.partyUnitCount,
                bulkPricingMeta: newItem.bulkPricingMeta,
                mergeSameProduct: false,
              },
              { isSalgateria: true }
            )
            if (!check.ok) {
              rejected = true
              toast({ title: 'Limite de sabores', description: check.message, variant: 'destructive' })
              return prev
            }
          }

          const existing = next.find((i) => itemsMatch(i, newItem))
          if (existing) {
            next = next.map((i) =>
              itemsMatch(i, newItem) ? { ...i, quantity: i.quantity + newItem.quantity } : i
            )
          } else {
            next = [...next, newItem]
          }
        }

        if (isSalgateria) {
          const finalCheck = validateCartBulkFlavorLimits(next, { isSalgateria: true })
          if (!finalCheck.ok) {
            rejected = true
            toast({ title: 'Limite de sabores', description: finalCheck.message, variant: 'destructive' })
            return prev
          }
        }

        return next
      })
      return !rejected
    },
    [tenantId, isSalgateria]
  )

  const updateItem = useCallback(
    (index: number, updates: Partial<CartItem>) => {
      setItems((prev) => {
        if (index < 0 || index >= prev.length) return prev
        const updated = { ...prev[index], ...updates }
        const next = [...prev]
        next[index] = updated

        if (isSalgateria) {
          const check = validateCartBulkFlavorLimits(next, { isSalgateria: true })
          if (!check.ok) {
            toast({ title: 'Limite de sabores', description: check.message, variant: 'destructive' })
            return prev
          }
        }

        return next
      })
    },
    [isSalgateria]
  )

  const removeItem = useCallback((index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index))
  }, [])

  const clear = useCallback(() => setItems([]), [])
  const clearCart = useCallback(() => setItems([]), [])

  const getItemCount = useCallback(
    () => items.reduce((sum, i) => sum + i.quantity, 0),
    [items]
  )

  const setCoupon = useCallback((code: string | null) => {
    setCouponCodeState(code)
    if (!code) setDiscountState(0)
  }, [])

  const setDeliveryFee = useCallback((fee: number) => {
    setDeliveryFeeState(Math.max(0, fee))
  }, [])

  const applyCoupon = useCallback(
    async (code: string | null) => {
      if (!code?.trim()) {
        setCouponCodeState(null)
        setDiscountState(0)
        return
      }
      try {
        const res = await fetch(
          `/api/coupons/validate?code=${encodeURIComponent(code.trim())}&orderTotal=${subtotal}&deliveryFee=${deliveryFee}&tenantId=${tenantId}`
        )
        const data = await res.json()
        if (res.ok && data.valid && data.discount != null) {
          setCouponCodeState(code.trim())
          setDiscountState(data.discount)
          toast({ title: 'Cupom aplicado!', description: `Desconto de ${formatCurrency(data.discount)}`, variant: 'success' })
        } else {
          setCouponCodeState(null)
          setDiscountState(0)
          toast({ title: 'Cupom inválido', description: data.error || 'Tente outro cupom.', variant: 'destructive' })
        }
      } catch {
        setCouponCodeState(null)
        setDiscountState(0)
        toast({ title: 'Erro ao validar cupom', variant: 'destructive' })
      }
    },
    [tenantId, subtotal, deliveryFee]
  )

  const removeCoupon = useCallback(() => {
    setCouponCodeState(null)
    setDiscountState(0)
  }, [])

  return {
    cart,
    items,
    addItem,
    addItems,
    updateItem,
    removeItem,
    clear,
    clearCart,
    getItemCount,
    subtotal,
    resolvedLines,
    deliveryFee,
    discount,
    total,
    couponCode,
    setCoupon,
    setDeliveryFee,
    applyCoupon,
    removeCoupon,
  }
}
