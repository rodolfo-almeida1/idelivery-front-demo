'use client'

import Image from 'next/image'
import React, { useState, useEffect, useRef, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import {
  X,
  Plus,
  Minus,
  Search,
  ShoppingCart,
  ChevronDown,
  ChevronUp,
  Bike,
  ShoppingBag,
  UtensilsCrossed,
} from 'lucide-react'
import { toast } from '@/hooks/useToast'
import { formatCurrency } from '@/lib/utils/format'
import { createOrder, updateManualOrder } from '@/server/actions/order'
import { stripDisplayMarkerFromNotes } from '@/lib/orders/order-item-display-name'
import { OrderType, PaymentMethod } from '@prisma/client'
import { useRouter } from 'next/navigation'
import { normalizeThermalPaperWidth } from '@/lib/print/paper-width'
import { printOrder } from '@/lib/utils/print'
import { useTenantPrintPrefs } from '@/contexts/TenantPrintPrefsContext'
import { shouldAutoPrintOnManualOrderCreateResolved } from '@/lib/print/order-print-target'
import { getObservationsPlaceholder } from '@/lib/constants/business-type-copy'
import { formatStoredModifierLine, formatVariantLineForUi } from '@/lib/orders/variant-display'
import { normalizeDigits, formatBrazilPhoneForInput } from '@/lib/utils/brazil-phone'
import type { ManualOrderCustomerPayload } from '@/server/queries/manual-order-customer-lookup'
import { cn } from '@/lib/utils'
import { tieredPriceForSelectionCount } from '@/lib/menu/complement-pricing'
import {
  computeManualOrderLinePricing,
  computeManualOrderPreviewTotal,
  getManualOrderProductGroups,
  type ManualOrderGroupConfig,
} from '@/lib/menu/manual-order-item-pricing'
import { normalizeOptionGroupKey } from '@/lib/menu/normalize-option-groups'
import { isGroupSelectionWithinMax } from '@/lib/menu/option-group-selection'
import { ManualOrderGroupExtrasSection } from '@/components/tenant/ManualOrderGroupExtrasSection'

interface CreateOrderModalProps {
  tenantId: string
  isOpen: boolean
  onClose: () => void
  /** Quando definido, abre o modal em modo edição (gestor de pedidos). */
  editOrderId?: string | null
}

interface Product {
  id: string
  name: string
  description?: string | null
  price: number
  displayPrice?: number
  isBuildYourOwn?: boolean
  buildYourOwnRecheiosLabel?: string | null
  buildYourOwnBasePrice?: number | null
  buildYourOwnMinRecheios?: number | null
  buildYourOwnMaxRecheiosIncluded?: number | null
  buildYourOwnPricePerExtraRecheio?: number | null
  buildYourOwnMaxExtrasIncluded?: number | null
  buildYourOwnPricePerExtraAdicional?: number | null
  buildYourOwnCustomGroups?: unknown
  image?: string | null
  categoryId: string
  variants: Array<{
    id: string
    name: string
    price: number
    variantGroup?: string | null
  }>
  extras: Array<{
    id: string
    name: string
    price: number
    kind?: string | null
    groupKey?: string | null
    isOutOfStock?: boolean
    chargeEvenIfIncluded?: boolean
  }>
}

/** Preço a exibir: usa displayPrice da API (para "Montar do seu jeito") ou price */
function getProductPrice(product: Product): number {
  if (typeof product.displayPrice === 'number' && !Number.isNaN(product.displayPrice)) {
    return product.displayPrice
  }
  if (product.isBuildYourOwn && (product.price === 0 || product.price < 0.01) && product.buildYourOwnBasePrice != null) {
    const base = Number(product.buildYourOwnBasePrice)
    return Number.isNaN(base) ? product.price : base
  }
  return product.price
}

/** Preço mínimo exibido no card (base + menor variante). */
function getProductFromPrice(product: Product): number {
  const base = getProductPrice(product)
  if (!product.variants?.length) return base
  const minVar = Math.min(...product.variants.map((v) => Number(v.price) || 0))
  return base + minVar
}

function productShowsFromLabel(product: Product): boolean {
  return product.isBuildYourOwn || (product.variants?.length ?? 0) > 0
}

/**
 * Mesma regra do cardápio público (`MenuClient.applyGroupPricing`):
 * primeiros `maxIncluded` itens sem `chargeEvenIfIncluded` entram a R$ 0 no cálculo;
 * além disso usa o preço do item ou `pricePerExtra`.
 */
function applyIncludedExtrasPricing<T extends { name: string; price: number; chargeEvenIfIncluded?: boolean }>(
  rawExtras: T[],
  applyIncludedRules: boolean,
  maxIncluded?: number | null,
  pricePerExtra?: number | null
): T[] {
  if (!applyIncludedRules || maxIncluded == null || maxIncluded < 0) {
    return rawExtras.map((e) => ({ ...e }))
  }
  const extraPrice = pricePerExtra != null && pricePerExtra >= 0 ? Number(pricePerExtra) : 0
  let includedSlotsUsed = 0
  return rawExtras.map((e) => {
    const itemPrice = Number(e.price || 0)
    if (e.chargeEvenIfIncluded) {
      return { ...e, price: itemPrice > 0 ? itemPrice : extraPrice }
    }
    if (includedSlotsUsed < maxIncluded) {
      includedSlotsUsed += 1
      return { ...e, price: 0 }
    }
    return { ...e, price: itemPrice > 0 ? itemPrice : extraPrice }
  })
}

function priceCustomGroupForPdv(
  group: ManualOrderGroupConfig,
  extras: Array<{ extraId: string; name: string; price: number; chargeEvenIfIncluded?: boolean; quantity?: number }>,
  applyIncludedRules: boolean
): Array<{ extraId: string; name: string; price: number }> {
  if (group.pricingMode === 'TIERED' && group.priceTiers && group.priceTiers.length > 0) {
    const selectedCount = extras.reduce((sum, e) => sum + Math.max(1, e.quantity ?? 1), 0)
    const total = tieredPriceForSelectionCount(selectedCount, group.priceTiers)
    if (selectedCount <= 0 || total <= 0) return []
    return [
      {
        extraId: `tier-${group.key}`,
        name: `${group.name} (${selectedCount} ${selectedCount === 1 ? 'opção' : 'opções'})`,
        price: total,
      },
    ]
  }

  const expanded = extras.flatMap((e) =>
    Array.from({ length: Math.max(1, e.quantity ?? 1) }, () => ({
      extraId: e.extraId,
      name: e.name,
      price: e.price || 0,
      chargeEvenIfIncluded: Boolean(e.chargeEvenIfIncluded),
    }))
  )

  return applyIncludedExtrasPricing(
    expanded,
    applyIncludedRules,
    group.maxIncluded,
    group.pricePerExtra
  ).map(({ extraId, name, price }) => ({ extraId, name, price }))
}

function resolveBuildYourOwnBasePrice(product: Product): number | null {
  if (!product.isBuildYourOwn) return null
  const v = getProductPrice(product)
  return Number.isFinite(v) ? v : null
}

interface CartItem {
  productId: string
  productName: string
  quantity: number
  unitPrice: number
  variants: Array<{ variantId: string; name: string; price: number; variantGroup?: string | null }>
  extras: Array<{ extraId: string; name: string; price: number }>
  notes?: string
}

function mapApiOrderItemsToCart(
  items: Array<{
    quantity: number
    unitPrice?: number
    notes?: string | null
    product?: { id: string; name: string } | null
    variants?: { name: string; price?: number }[]
    extras?: { name: string; price?: number }[]
  }>
): CartItem[] {
  const result: CartItem[] = []
  for (const item of items) {
    const productId = item.product?.id
    if (!productId) continue

    const variantTotal = (item.variants || []).reduce((s, v) => s + (v.price ?? 0), 0)
    const extraTotal = (item.extras || []).reduce((s, e) => s + (e.price ?? 0), 0)
    const combinedUnit = Math.max(0, Number(item.unitPrice ?? 0))
    const baseUnit = Math.max(0, combinedUnit - variantTotal - extraTotal)

    const row: CartItem = {
      productId,
      productName: item.product?.name || 'Item',
      quantity: item.quantity,
      unitPrice: baseUnit,
      variants: (item.variants || []).map((v) => ({
        variantId: '',
        name: v.name,
        price: v.price ?? 0,
      })),
      extras: (item.extras || []).map((e) => ({
        extraId: '',
        name: e.name,
        price: e.price ?? 0,
      })),
    }
    const cleanedNotes = stripDisplayMarkerFromNotes(item.notes)
    if (cleanedNotes) row.notes = cleanedNotes
    result.push(row)
  }
  return result
}

export function CreateOrderModal({
  tenantId,
  isOpen,
  onClose,
  editOrderId = null,
}: CreateOrderModalProps) {
  const router = useRouter()
  const printPrefs = useTenantPrintPrefs()
  const isEditMode = Boolean(editOrderId)
  const [loadingOrder, setLoadingOrder] = useState(false)
  const [editOrderNumber, setEditOrderNumber] = useState<string | null>(null)
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [cart, setCart] = useState<CartItem[]>([])
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [selectedVariants, setSelectedVariants] = useState<string[]>([])
  const [selectedExtras, setSelectedExtras] = useState<Record<string, number>>({})
  const [productNotes, setProductNotes] = useState('')
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [businessType, setBusinessType] = useState<string | null>(null)

  // Atalhos de teclado
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return

      // F2 ou Ctrl+S para salvar o pedido
      if (e.key === 'F2' || (e.ctrlKey && e.key === 's')) {
        e.preventDefault()
        const submitBtn = document.getElementById('submit-order-btn')
        if (submitBtn) submitBtn.click()
      }
      
      // Esc para fechar (o modal geralmente já faz isso, mas garantimos)
      if (e.key === 'Escape' && !selectedProduct) {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose, selectedProduct])

  // Dados do cliente
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [customerEmail, setCustomerEmail] = useState('')
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [deliveryCity, setDeliveryCity] = useState('')
  const [deliveryZipCode, setDeliveryZipCode] = useState('')
  const [orderType, setOrderType] = useState<OrderType>('PICKUP')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(PaymentMethod.CASH)
  const [orderNotes, setOrderNotes] = useState('')
  const [semCliente, setSemCliente] = useState(false)
  const [scheduledForInput, setScheduledForInput] = useState('')
  const [acc, setAcc] = useState({
    customer: true,
    items: true,
    address: false,
    schedule: false,
    payment: true,
  })

  const lastFilledPhoneDigitsRef = useRef<string | null>(null)
  const [nameSuggestions, setNameSuggestions] = useState<ManualOrderCustomerPayload[]>([])
  const [nameSuggestLoading, setNameSuggestLoading] = useState(false)
  const [nameFieldFocused, setNameFieldFocused] = useState(false)
  const nameSuggestBoxRef = useRef<HTMLDivElement>(null)

  const applyCustomerPayload = useCallback((p: ManualOrderCustomerPayload) => {
    setCustomerName((prev) => (p.name?.trim() ? p.name.trim() : prev))
    setCustomerEmail(p.email?.trim() || '')
    setCustomerPhone(p.phoneDisplay?.trim() || formatBrazilPhoneForInput(p.phoneDigits))
    setDeliveryAddress(p.deliveryAddress?.trim() || '')
    setDeliveryCity(p.deliveryCity?.trim() || '')
    setDeliveryZipCode(p.deliveryZipCode?.trim() || '')
    if (p.deliveryAddress?.trim()) {
      setOrderType('DELIVERY')
    }
    setNameSuggestions([])
    lastFilledPhoneDigitsRef.current = normalizeDigits(p.phoneDigits)
  }, [])

  const resetForm = useCallback(() => {
    setCart([])
    setCustomerName('')
    setCustomerPhone('')
    setCustomerEmail('')
    setDeliveryAddress('')
    setDeliveryCity('')
    setDeliveryZipCode('')
    setOrderType('PICKUP')
    setPaymentMethod(PaymentMethod.CASH)
    setOrderNotes('')
    setSemCliente(false)
    setScheduledForInput('')
    setEditOrderNumber(null)
    setAcc({ customer: true, items: true, address: false, schedule: false, payment: true })
    setSearchTerm('')
    setSelectedCategory(null)
  }, [])

  useEffect(() => {
    if (!isOpen) return
    lastFilledPhoneDigitsRef.current = null
    setNameSuggestions([])
    setNameFieldFocused(false)
    loadProducts()
    loadCategories()
    fetch('/api/tenant/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.businessType != null) setBusinessType(data.businessType)
      })
      .catch(() => {})

    if (!editOrderId) {
      resetForm()
      return
    }

    let cancelled = false
    setLoadingOrder(true)
    fetch(`/api/orders/${editOrderId}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          throw new Error(data.error || 'Não foi possível carregar o pedido')
        }
        return res.json()
      })
      .then((data) => {
        if (cancelled) return
        const order = data.order
        if (!order) throw new Error('Pedido não encontrado')
        setEditOrderNumber(order.orderNumber ?? null)
        setCart(mapApiOrderItemsToCart(order.items || []))
        setCustomerName(order.customerName || order.user?.name || '')
        setCustomerPhone(
          order.customerPhone
            ? formatBrazilPhoneForInput(String(order.customerPhone).replace(/\D/g, ''))
            : order.user?.phone
              ? formatBrazilPhoneForInput(String(order.user.phone).replace(/\D/g, ''))
              : ''
        )
        setCustomerEmail(order.customerEmail || order.user?.email || '')
        setDeliveryAddress(order.deliveryAddress || '')
        setDeliveryCity(order.deliveryCity || '')
        setDeliveryZipCode(order.deliveryZipCode || '')
        setOrderType(order.type || 'PICKUP')
        setPaymentMethod(order.paymentMethod || PaymentMethod.CASH)
        setOrderNotes(order.notes || '')
        setSemCliente(!order.customerName?.trim())
        if (order.scheduledFor) {
          const d = new Date(order.scheduledFor)
          const pad = (n: number) => String(n).padStart(2, '0')
          setScheduledForInput(
            `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
          )
        } else {
          setScheduledForInput('')
        }
        setAcc({
          customer: true,
          items: true,
          address: false,
          schedule: false,
          payment: true,
        })
      })
      .catch((err) => {
        if (cancelled) return
        toast({
          title: 'Erro',
          description: err instanceof Error ? err.message : 'Não foi possível carregar o pedido',
          variant: 'destructive',
        })
        onClose()
      })
      .finally(() => {
        if (!cancelled) setLoadingOrder(false)
      })

    return () => {
      cancelled = true
    }
  }, [isOpen, tenantId, editOrderId, onClose, resetForm])

  const loadProducts = async () => {
    setLoading(true)
    try {
      const response = await fetch(`/api/products?tenantId=${tenantId}`)
      if (response.ok) {
        const data = await response.json()
        setProducts(data.products || [])
      } else {
        toast({
          title: 'Erro',
          description: 'Não foi possível carregar os produtos',
          variant: 'destructive',
        })
      }
    } catch (error) {
      console.error('Erro ao carregar produtos:', error)
      toast({
        title: 'Erro',
        description: 'Erro ao carregar produtos',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  const loadCategories = async () => {
    try {
      const response = await fetch(`/api/categories?tenantId=${tenantId}`)
      if (response.ok) {
        const data = await response.json()
        setCategories(data.categories || [])
      }
    } catch (error) {
      console.error('Erro ao carregar categorias:', error)
    }
  }

  useEffect(() => {
    if (!isOpen) return
    const digits = normalizeDigits(customerPhone)
    if (digits.length < 10) {
      lastFilledPhoneDigitsRef.current = null
      return
    }
    if (digits === lastFilledPhoneDigitsRef.current) return

    const ac = new AbortController()
    const t = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/tenant/customers/lookup?phone=${encodeURIComponent(customerPhone)}`,
          { signal: ac.signal, cache: 'no-store' }
        )
        if (!res.ok || ac.signal.aborted) return
        const data = await res.json()
        if (ac.signal.aborted || data.mode !== 'phone' || !data.customer) return
        const d2 = normalizeDigits(String(data.customer.phoneDigits || ''))
        if (d2 !== digits) return
        applyCustomerPayload(data.customer as ManualOrderCustomerPayload)
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return
      }
    }, 450)
    return () => {
      clearTimeout(t)
      ac.abort()
    }
  }, [customerPhone, isOpen, applyCustomerPayload])

  useEffect(() => {
    if (!isOpen || !nameFieldFocused) return
    const q = customerName.trim()
    if (q.length < 2) {
      setNameSuggestions([])
      setNameSuggestLoading(false)
      return
    }

    const ac = new AbortController()
    const t = setTimeout(async () => {
      setNameSuggestLoading(true)
      setNameSuggestions([])
      try {
        const res = await fetch(
          `/api/tenant/customers/lookup?name=${encodeURIComponent(q)}`,
          { signal: ac.signal, cache: 'no-store' }
        )
        if (!res.ok || ac.signal.aborted) return
        const data = await res.json()
        if (ac.signal.aborted || data.mode !== 'name') return
        const list = Array.isArray(data.suggestions) ? (data.suggestions as ManualOrderCustomerPayload[]) : []
        setNameSuggestions(list)
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return
      } finally {
        if (!ac.signal.aborted) setNameSuggestLoading(false)
      }
    }, 320)
    return () => {
      clearTimeout(t)
      ac.abort()
    }
  }, [customerName, nameFieldFocused, isOpen])

  useEffect(() => {
    if (!isOpen) return
    const onDoc = (e: MouseEvent) => {
      const root = nameSuggestBoxRef.current
      if (!root) return
      if (e.target instanceof Node && !root.contains(e.target)) {
        setNameFieldFocused(false)
      }
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [isOpen])

  useEffect(() => {
    if (orderType === 'DELIVERY') {
      setAcc((a) => ({ ...a, address: true }))
    }
  }, [orderType])

  useEffect(() => {
    if (semCliente) {
      setNameFieldFocused(false)
      setNameSuggestions([])
    }
  }, [semCliente])

  const filteredProducts = products.filter((product) => {
    const matchesSearch = product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      product.description?.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesCategory = !selectedCategory || product.categoryId === selectedCategory
    return matchesSearch && matchesCategory
  })

  const buildRecheios = selectedProduct?.isBuildYourOwn
    ? selectedProduct.extras.filter((extra) => extra.kind === 'RECHEIO' || !extra.kind)
    : []
  const recheiosLabel = selectedProduct?.buildYourOwnRecheiosLabel?.trim() || 'Recheios'
  const recheiosLabelLower = recheiosLabel.toLowerCase()
  const buildAdicionais = selectedProduct?.isBuildYourOwn
    ? selectedProduct.extras.filter((extra) => extra.kind === 'EXTRA')
    : []
  const productOptionGroups: ManualOrderGroupConfig[] = selectedProduct
    ? getManualOrderProductGroups(selectedProduct)
    : []
  const hasComplementGroups =
    Boolean(selectedProduct) &&
    !selectedProduct?.isBuildYourOwn &&
    productOptionGroups.length > 0

  const buildGroups = productOptionGroups

  const productPreviewTotal = selectedProduct
    ? computeManualOrderPreviewTotal({
        product: selectedProduct,
        selectedVariantIds: selectedVariants,
        selectedExtras,
      })
    : 0

  const buildPreviewTotal = (() => {
    if (!selectedProduct || !selectedProduct.isBuildYourOwn) return 0

    const resolvedBuildBasePrice = resolveBuildYourOwnBasePrice(selectedProduct)
    const hasBasePrice =
      resolvedBuildBasePrice != null &&
      Number.isFinite(resolvedBuildBasePrice) &&
      resolvedBuildBasePrice > 0
    const shouldApplyIncludedRules = true

    const maxRecheiosIncluded = selectedProduct.buildYourOwnMaxRecheiosIncluded ?? null
    const pricePerExtraRecheio = selectedProduct.buildYourOwnPricePerExtraRecheio ?? null
    const maxExtrasIncluded = selectedProduct.buildYourOwnMaxExtrasIncluded ?? null
    const pricePerExtraAdicional = selectedProduct.buildYourOwnPricePerExtraAdicional ?? null

    const selectedRecheioObjects = buildRecheios
      .filter((extra) => !extra.isOutOfStock && (selectedExtras[extra.id] || 0) > 0)
      .map((extra) => ({
        id: extra.id,
        name: extra.name,
        price: extra.price || 0,
        chargeEvenIfIncluded: Boolean(extra.chargeEvenIfIncluded),
      }))
    const selectedAdicionalObjects = buildAdicionais
      .filter((extra) => !extra.isOutOfStock && (selectedExtras[extra.id] || 0) > 0)
      .map((extra) => ({
        id: extra.id,
        name: extra.name,
        price: extra.price || 0,
        chargeEvenIfIncluded: Boolean(extra.chargeEvenIfIncluded),
      }))

    const selectedCustomGroupObjects = buildGroups.map((group) => ({
      group,
      items: (selectedProduct.extras || [])
        .filter(
          (extra) =>
            extra.kind === 'GROUP' &&
            normalizeOptionGroupKey(extra.groupKey) === normalizeOptionGroupKey(group.key) &&
            !extra.isOutOfStock &&
            (selectedExtras[extra.id] || 0) > 0
        )
        .map((extra) => ({
          extraId: extra.id,
          name: extra.name,
          price: extra.price || 0,
          chargeEvenIfIncluded: Boolean(extra.chargeEvenIfIncluded),
          quantity:
            group.selectionType === 'QUANTITY'
              ? Math.max(1, selectedExtras[extra.id] || 0)
              : 1,
        })),
    }))

    const base = hasBasePrice ? Number(resolvedBuildBasePrice) : 0

    const pricedRecheios = applyIncludedExtrasPricing(
      selectedRecheioObjects,
      shouldApplyIncludedRules,
      maxRecheiosIncluded,
      pricePerExtraRecheio
    )
    const pricedAdicionais = applyIncludedExtrasPricing(
      selectedAdicionalObjects,
      shouldApplyIncludedRules,
      maxExtrasIncluded,
      pricePerExtraAdicional
    )
    const customGroupsSum = selectedCustomGroupObjects.reduce((sum, g) => {
      const priced = priceCustomGroupForPdv(g.group, g.items, shouldApplyIncludedRules)
      return sum + priced.reduce((s, e) => s + e.price, 0)
    }, 0)

    return (
      base +
      pricedRecheios.reduce((s, e) => s + e.price, 0) +
      pricedAdicionais.reduce((s, e) => s + e.price, 0) +
      customGroupsSum
    )
  })()

  const flatExtrasForPicker = selectedProduct
    ? selectedProduct.extras.filter((extra) => {
        if (extra.isOutOfStock) return false
        if (selectedProduct.isBuildYourOwn) {
          return extra.kind === 'RECHEIO' || !extra.kind
        }
        if (hasComplementGroups && extra.kind === 'GROUP') return false
        return extra.kind !== 'GROUP'
      })
    : []

  const singleChoiceExtras = !!selectedProduct &&
    !selectedProduct.isBuildYourOwn &&
    !hasComplementGroups &&
    selectedProduct.variants.length === 0 &&
    flatExtrasForPicker.length > 1 &&
    flatExtrasForPicker.every((extra) =>
      (extra.price || 0) === 0 &&
      !extra.kind &&
      !extra.groupKey
    )

  const buildGroupsWithItems = selectedProduct?.isBuildYourOwn
    ? buildGroups.map((group) => ({
        ...group,
        items: (selectedProduct.extras || []).filter((extra) => extra.kind === 'GROUP' && extra.groupKey === group.key && !extra.isOutOfStock),
      }))
    : []

  const selectedBuildRecheiosCount = buildRecheios.filter((extra) => !extra.isOutOfStock && (selectedExtras[extra.id] || 0) > 0).length
  const minRecheios = selectedProduct?.buildYourOwnMinRecheios ?? null
  const effectiveMinRecheios = Math.min(minRecheios ?? 1, buildRecheios.filter((extra) => !extra.isOutOfStock).length)
  const minRecheiosOk = !selectedProduct?.isBuildYourOwn || selectedBuildRecheiosCount >= effectiveMinRecheios
  const customGroupsMinOk =
    !selectedProduct?.isBuildYourOwn ||
    buildGroupsWithItems.every((group) => {
      const minRequired = group.minRequired != null && group.minRequired > 0 ? group.minRequired : 0
      if (minRequired === 0) return true
      const selectedInGroup = group.items.filter((extra) => (selectedExtras[extra.id] || 0) > 0).length
      const effectiveMin = Math.min(minRequired, group.items.length)
      return selectedInGroup >= effectiveMin
    })

  const optionGroupsMaxOk =
    productOptionGroups.length === 0 ||
    productOptionGroups.every((group) => {
      if (!selectedProduct) return true
      const itemIds = selectedProduct.extras
        .filter(
          (extra) =>
            extra.kind === 'GROUP' &&
            !extra.isOutOfStock &&
            normalizeOptionGroupKey(extra.groupKey) === normalizeOptionGroupKey(group.key)
        )
        .map((e) => e.id)
      return isGroupSelectionWithinMax(group, itemIds, selectedExtras)
    })

  const complementGroupsWithItems = hasComplementGroups
    ? productOptionGroups.map((group) => ({
        ...group,
        items: (selectedProduct?.extras || []).filter(
          (extra) =>
            extra.kind === 'GROUP' &&
            !extra.isOutOfStock &&
            normalizeOptionGroupKey(extra.groupKey) === normalizeOptionGroupKey(group.key)
        ),
      }))
    : []

  const complementGroupsMinOk =
    !hasComplementGroups ||
    complementGroupsWithItems.every((group) => {
      const minRequired = group.minRequired != null && group.minRequired > 0 ? group.minRequired : 0
      if (minRequired === 0) return true
      const selectedInGroup = group.items.filter((extra) => (selectedExtras[extra.id] || 0) > 0).length
      return selectedInGroup >= Math.min(minRequired, group.items.length)
    })

  const closeProductModal = () => {
    setSelectedProduct(null)
    setSelectedVariants([])
    setSelectedExtras({})
    setProductNotes('')
  }

  const handleAddToCart = () => {
    if (!selectedProduct) return

    if (singleChoiceExtras) {
      const selectedFlavorCount = selectedProduct.extras
        .filter((extra) => !extra.isOutOfStock)
        .filter((extra) => (selectedExtras[extra.id] || 0) > 0)
        .length

      if (selectedFlavorCount < 1) {
        toast({
          title: 'Escolha 1 sabor',
          description: 'Selecione um sabor para continuar.',
          variant: 'destructive',
        })
        return
      }
    }

    if (hasComplementGroups && !optionGroupsMaxOk) {
      toast({
        title: 'Muitas opções',
        description: 'Reduza a seleção para respeitar o máximo permitido em cada grupo.',
        variant: 'destructive',
      })
      return
    }

    if (hasComplementGroups && !complementGroupsMinOk) {
      const missing = complementGroupsWithItems.find((group) => {
        const minRequired = group.minRequired != null && group.minRequired > 0 ? group.minRequired : 0
        if (minRequired === 0) return false
        const selectedInGroup = group.items.filter((extra) => (selectedExtras[extra.id] || 0) > 0).length
        return selectedInGroup < Math.min(minRequired, group.items.length)
      })
      toast({
        title: 'Seleção incompleta',
        description: missing
          ? `Escolha pelo menos ${Math.min(missing.minRequired ?? 0, missing.items.length)} em "${missing.name}".`
          : 'Selecione os itens obrigatórios.',
        variant: 'destructive',
      })
      return
    }

    if (selectedProduct.isBuildYourOwn && !minRecheiosOk) {
      toast({
        title: minRecheios != null
          ? `Faltam ${Math.max(0, effectiveMinRecheios - selectedBuildRecheiosCount)} ${recheiosLabelLower}(s)`
          : `Escolha ao menos um ${recheiosLabelLower}`,
        description: minRecheios != null
          ? `Escolha pelo menos ${effectiveMinRecheios} ${recheiosLabelLower}(s) para continuar.`
          : `Escolha ao menos um ${recheiosLabelLower}.`,
        variant: 'destructive',
      })
      return
    }

    if (selectedProduct.isBuildYourOwn && !optionGroupsMaxOk) {
      toast({
        title: 'Muitas opções',
        description: 'Reduza a seleção para respeitar o máximo permitido em cada grupo.',
        variant: 'destructive',
      })
      return
    }

    if (selectedProduct.isBuildYourOwn && !customGroupsMinOk) {
      const missingGroup = buildGroupsWithItems.find((group) => {
        const minRequired = group.minRequired != null && group.minRequired > 0 ? group.minRequired : 0
        const effectiveMin = Math.min(minRequired, group.items.length)
        const selectedInGroup = group.items.filter((extra) => (selectedExtras[extra.id] || 0) > 0).length
        return selectedInGroup < effectiveMin
      })
      const missingGroupEffectiveMin = missingGroup
        ? Math.min((missingGroup.minRequired ?? 0), missingGroup.items.length)
        : 0

      toast({
        title: 'Seleção incompleta',
        description: missingGroup
          ? `Escolha pelo menos ${missingGroupEffectiveMin} item(ns) em "${missingGroup.name}".`
          : 'Selecione os itens obrigatórios.',
        variant: 'destructive',
      })
      return
    }

    const pricedLine = computeManualOrderLinePricing({
      product: selectedProduct,
      selectedVariantIds: selectedVariants,
      selectedExtras,
    })

    setCart([
      ...cart,
      {
        productId: selectedProduct.id,
        productName: selectedProduct.name,
        quantity: 1,
        unitPrice: pricedLine.unitPrice,
        variants: selectedProduct.isBuildYourOwn ? [] : pricedLine.variants,
        extras: pricedLine.extras,
        notes: productNotes || undefined,
      },
    ])

    closeProductModal()
  }

  const updateCartQuantity = (index: number, delta: number) => {
    const newCart = [...cart]
    const newQuantity = newCart[index].quantity + delta
    if (newQuantity > 0) {
      newCart[index].quantity = newQuantity
      setCart(newCart)
    } else {
      newCart.splice(index, 1)
      setCart(newCart)
    }
  }

  const removeFromCart = (index: number) => {
    const newCart = [...cart]
    newCart.splice(index, 1)
    setCart(newCart)
  }

  const calculateTotal = () => {
    return cart.reduce((total, item) => {
      const variantPrice = item.variants.reduce((sum, v) => sum + v.price, 0)
      const extraPrice = item.extras.reduce((sum, e) => sum + e.price, 0)
      const itemTotal = (item.unitPrice + variantPrice + extraPrice) * item.quantity
      return total + itemTotal
    }, 0)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)

    if (cart.length === 0) {
      toast({
        title: 'Erro',
        description: 'Adicione pelo menos um item ao pedido',
        variant: 'destructive',
      })
      setSubmitting(false)
      return
    }

    if (!semCliente && !customerName.trim()) {
      toast({
        title: 'Erro',
        description: 'Informe o nome do cliente ou marque "Sem cliente"',
        variant: 'destructive',
      })
      setSubmitting(false)
      return
    }

    const customerNameResolved = semCliente ? customerName.trim() || 'Cliente' : customerName.trim()

    if (!isEditMode && orderType === 'DELIVERY' && !deliveryAddress.trim()) {
      toast({
        title: 'Erro',
        description: 'Informe o endereço de entrega',
        variant: 'destructive',
      })
      setSubmitting(false)
      return
    }

    try {
      let scheduledForIso: string | undefined
      if (scheduledForInput.trim()) {
        const d = new Date(scheduledForInput)
        if (Number.isNaN(d.getTime())) {
          toast({ title: 'Data inválida', description: 'Revise o agendamento.', variant: 'destructive' })
          setSubmitting(false)
          return
        }
        if (d.getTime() <= Date.now()) {
          toast({ title: 'Agendamento', description: 'Escolha um horário no futuro.', variant: 'destructive' })
          setSubmitting(false)
          return
        }
        scheduledForIso = d.toISOString()
      }

      const mappedItems = cart.map((item) => {
        const variantPrice = item.variants.reduce((s, v) => s + v.price, 0)
        const extraPrice = item.extras.reduce((s, e) => s + e.price, 0)
        const unitCombined = item.unitPrice + variantPrice + extraPrice
        const totalLine = Math.round(unitCombined * item.quantity * 100) / 100
        return {
          productId: item.productId,
          quantity: item.quantity,
          unitPrice: unitCombined,
          totalPrice: totalLine,
          variants: item.variants.map(({ variantId, name, price }) => ({ variantId, name, price })),
          extras: item.extras,
          notes: item.notes,
        }
      })

      const result = isEditMode && editOrderId
        ? await updateManualOrder({
            orderId: editOrderId,
            tenantId,
            customerName: customerNameResolved,
            customerPhone: customerPhone.trim() || undefined,
            customerEmail: customerEmail.trim() || undefined,
            notes: orderNotes.trim() || undefined,
            items: mappedItems,
          })
        : await createOrder({
            tenantId,
            skipOperatingHoursCheck: true,
            customerName: customerNameResolved,
            customerPhone: customerPhone.trim() || undefined,
            customerEmail: customerEmail.trim() || undefined,
            deliveryAddress: orderType === 'DELIVERY' ? deliveryAddress.trim() : undefined,
            deliveryCity: orderType === 'DELIVERY' ? deliveryCity.trim() : undefined,
            deliveryZipCode: orderType === 'DELIVERY' ? deliveryZipCode.trim() : undefined,
            type: orderType,
            paymentMethod,
            notes: orderNotes.trim() || undefined,
            scheduledFor: scheduledForIso,
            items: mappedItems,
          })

      if (result.error) {
        toast({
          title: 'Erro',
          description: result.error,
          variant: 'destructive',
        })
      } else {
        toast({
          title: 'Sucesso!',
          description: isEditMode
            ? `Pedido #${result.data?.orderNumber} atualizado!`
            : `Pedido ${result.data?.orderNumber} criado com sucesso!`,
        })

        if (
          !isEditMode &&
          result.data?.id &&
          result.data?.orderNumber &&
          shouldAutoPrintOnManualOrderCreateResolved(printPrefs)
        ) {
          await printOrder(result.data.id, result.data.orderNumber, {
            silentDirect: true,
            printChannel: printPrefs.printChannel,
            mobileApp:
              printPrefs.printChannel === 'mobile'
                ? printPrefs.printDevices.find((d) => d.role === 'mobile')?.mobileApp === 'bluetooth_printer'
                  ? 'bluetooth_printer'
                  : 'rawbt'
                : null,
            printReason: 'on_production',
            printAssistantEnabled: printPrefs.printAssistantEnabled,
            paperWidth: normalizeThermalPaperWidth(printPrefs.thermalPaperWidth),
          })
        }

        onClose()
        router.refresh()
        resetForm()
      }
    } catch (error) {
      console.error('Erro ao criar pedido:', error)
      toast({
        title: 'Erro',
        description: isEditMode
          ? 'Não foi possível atualizar o pedido. Tente novamente.'
          : 'Não foi possível criar o pedido. Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setSubmitting(false)
    }
  }

  if (!isOpen) return null

  if (loadingOrder) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <div className="rounded-2xl border border-gray-200 bg-white px-8 py-10 shadow-2xl dark:border-gray-700 dark:bg-gray-900">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
          <p className="mt-4 text-sm text-gray-600 dark:text-gray-300">Carregando pedido…</p>
        </div>
      </div>
    )
  }

  const orderTypePill = (
    type: OrderType,
    label: string,
    Icon: React.ComponentType<{ className?: string }>,
    activeClass: string
  ) => (
    <button
      key={type}
      type="button"
      onClick={() => setOrderType(type)}
      className={cn(
        'inline-flex flex-1 min-w-[5.5rem] items-center justify-center gap-2 rounded-full border px-3 py-2.5 text-sm font-semibold transition-all sm:flex-none sm:min-w-[7rem]',
        orderType === type
          ? activeClass
          : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700'
      )}
    >
      <Icon className="h-4 w-4 shrink-0" />
      {label}
    </button>
  )

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 sm:p-4">
        <div
          className={cn(
            'flex max-h-[92vh] w-full max-w-[min(1180px,calc(100vw-1rem))] flex-col overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-2xl',
            'dark:border-gray-700 dark:bg-gray-900'
          )}
        >
          {/* Cabeçalho */}
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-gray-100 px-4 py-3 sm:px-6 sm:py-4 dark:border-gray-800">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-gray-900 sm:text-xl dark:text-white">
                {isEditMode ? `Editar pedido${editOrderNumber ? ` #${editOrderNumber}` : ''}` : 'Novo pedido'}
              </h2>
              <p className="mt-0.5 text-xs text-gray-500 sm:text-sm dark:text-gray-400">
                {isEditMode
                  ? 'Adicione itens ou ajuste o pedido — as alterações são salvas no mesmo pedido'
                  : 'Monte o pedido como no cardápio — rápido e organizado'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-2 text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 dark:hover:bg-gray-800 dark:hover:text-gray-200"
              aria-label="Fechar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex min-h-0 flex-1 flex-col max-lg:grid max-lg:grid-rows-[minmax(0,1fr)_minmax(0,1fr)] max-lg:overflow-hidden lg:flex-row">
            {/* Coluna esquerda: cardápio */}
            <div className="flex min-h-0 flex-col overflow-hidden border-b border-gray-100 max-lg:min-h-0 lg:min-h-0 lg:w-[56%] lg:flex-1 lg:border-b-0 lg:border-r dark:border-gray-800">
              <div className="shrink-0 border-b border-gray-100 bg-white px-3 py-2 dark:border-gray-800 dark:bg-gray-900 sm:px-4">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Buscar produto"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="h-10 w-full rounded-xl border border-gray-200 bg-gray-50/80 pl-10 pr-3 text-sm outline-none ring-blue-500/20 transition focus:border-blue-400 focus:bg-white focus:ring-2 dark:border-gray-600 dark:bg-gray-800 dark:text-white dark:focus:border-blue-500"
                  />
                </div>
              </div>

              {categories.length > 0 && (
                <div className="shrink-0 overflow-x-auto border-b border-gray-100 bg-white px-2 py-2 dark:border-gray-800 dark:bg-gray-900 sm:px-3">
                  <div className="flex min-w-max gap-1.5 pb-0.5">
                    <button
                      type="button"
                      onClick={() => setSelectedCategory(null)}
                      className={cn(
                        'whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition sm:text-sm',
                        selectedCategory === null
                          ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700'
                      )}
                    >
                      Todos
                    </button>
                    {categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id)}
                        className={cn(
                          'whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition sm:text-sm',
                          selectedCategory === cat.id
                            ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700'
                        )}
                      >
                        {cat.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4">
                {loading ? (
                  <div className="flex flex-col items-center justify-center gap-2 py-16 text-gray-500">
                    <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
                    <span className="text-sm">Carregando cardápio…</span>
                  </div>
                ) : filteredProducts.length === 0 ? (
                  <p className="py-12 text-center text-sm text-gray-500 dark:text-gray-400">Nenhum produto encontrado</p>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-2 xl:grid-cols-3">
                    {filteredProducts.map((product) => {
                      const from = getProductFromPrice(product)
                      const showFrom = productShowsFromLabel(product)
                      return (
                        <button
                          key={product.id}
                          type="button"
                          onClick={() => {
                            setSelectedVariants([])
                            setSelectedExtras({})
                            setProductNotes('')
                            setSelectedProduct(product)
                          }}
                          className="group flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white text-left shadow-sm transition hover:border-blue-200 hover:shadow-md dark:border-gray-700 dark:bg-gray-800/80 dark:hover:border-blue-800"
                        >
                          <div className="relative aspect-[4/3] w-full overflow-hidden bg-gray-100 dark:bg-gray-800">
                            {product.image ? (
                              <Image
                                src={product.image}
                                alt=""
                                fill
                                sizes="(max-width: 768px) 45vw, 200px"
                                className="object-cover transition group-hover:scale-[1.02]"
                                unoptimized
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-gray-300 dark:text-gray-600">
                                <ShoppingCart className="h-10 w-10 opacity-40" />
                              </div>
                            )}
                          </div>
                          <div className="flex flex-1 flex-col p-2.5 sm:p-3">
                            <span className="line-clamp-2 text-xs font-semibold leading-snug text-gray-900 sm:text-sm dark:text-white">
                              {product.name}
                            </span>
                            <span className="mt-auto pt-2 text-[11px] font-medium text-gray-600 sm:text-xs dark:text-gray-400">
                              {showFrom ? (
                                <>
                                  A partir de <span className="text-gray-900 dark:text-white">{formatCurrency(from)}</span>
                                </>
                              ) : (
                                <span className="text-gray-900 dark:text-white">{formatCurrency(from)}</span>
                              )}
                            </span>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Coluna direita: pedido */}
            <form
              onSubmit={handleSubmit}
              className="flex min-h-0 flex-1 flex-col bg-gray-50/80 dark:bg-gray-950/40 lg:max-w-[440px] lg:flex-none lg:shrink-0"
            >
              <div className="shrink-0 border-b border-gray-200 bg-white px-3 py-3 dark:border-gray-800 dark:bg-gray-900 sm:px-4">
                <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  Tipo de pedido
                </p>
                {isEditMode ? (
                  <p className="text-sm font-medium text-gray-800 dark:text-gray-200">
                    {orderType === 'DELIVERY'
                      ? 'Entrega'
                      : orderType === 'PICKUP'
                        ? 'Retirada'
                        : 'Balcão'}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {orderTypePill('DELIVERY', 'Entrega', Bike, 'border-transparent bg-red-600 text-white shadow-md shadow-red-600/25')}
                    {orderTypePill('PICKUP', 'Retirada', ShoppingBag, 'border-transparent bg-emerald-600 text-white shadow-md shadow-emerald-600/20')}
                    {orderTypePill('DINE_IN', 'Balcão', UtensilsCrossed, 'border-transparent bg-amber-600 text-white shadow-md shadow-amber-600/20')}
                  </div>
                )}
              </div>

              <div className="min-h-0 flex-1 space-y-0 overflow-y-auto overscroll-contain">
                {/* Dados do cliente */}
                <section className="border-b border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
                  <button
                    type="button"
                    onClick={() => setAcc((a) => ({ ...a, customer: !a.customer }))}
                    className="flex w-full items-center gap-3 px-3 py-3 text-left sm:px-4"
                  >
                    <span className="h-10 w-1 shrink-0 rounded-full bg-blue-600" aria-hidden />
                    <span className="flex-1 text-sm font-semibold text-gray-900 dark:text-white">Dados do cliente</span>
                    {acc.customer ? (
                      <ChevronUp className="h-4 w-4 text-gray-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-gray-400" />
                    )}
                  </button>
                  {acc.customer && (
                    <div className="space-y-3 px-3 pb-4 pl-5 sm:px-4 sm:pl-6">
                      <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                        <input
                          type="checkbox"
                          checked={semCliente}
                          onChange={(e) => setSemCliente(e.target.checked)}
                          className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                        Sem cliente
                      </label>
                      <div className="relative" ref={nameSuggestBoxRef}>
                        <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Nome *</label>
                        <input
                          type="text"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          onFocus={() => setNameFieldFocused(true)}
                          disabled={semCliente}
                          autoComplete="off"
                          className="h-10 w-full rounded-xl border border-gray-200 px-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:bg-gray-100 dark:border-gray-600 dark:bg-gray-800 dark:text-white dark:disabled:bg-gray-900"
                          required={!semCliente}
                        />
                        {nameFieldFocused && (nameSuggestLoading || nameSuggestions.length > 0) && (
                          <ul
                            className="absolute left-0 right-0 top-full z-20 mt-1 max-h-48 overflow-auto rounded-xl border border-gray-200 bg-white py-1 text-sm shadow-lg dark:border-gray-600 dark:bg-gray-800"
                            role="listbox"
                          >
                            {nameSuggestLoading && (
                              <li className="px-3 py-2 text-gray-500 dark:text-gray-400">Buscando…</li>
                            )}
                            {!nameSuggestLoading &&
                              nameSuggestions.map((s) => (
                                <li key={s.phoneDigits}>
                                  <button
                                    type="button"
                                    className="flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left hover:bg-gray-100 dark:hover:bg-gray-700"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => {
                                      applyCustomerPayload(s)
                                      setNameFieldFocused(false)
                                    }}
                                  >
                                    <span className="font-medium text-gray-900 dark:text-white">{s.name || 'Cliente'}</span>
                                    <span className="text-xs text-gray-600 dark:text-gray-400">
                                      {s.phoneDisplay}
                                      {s.email ? ` · ${s.email}` : ''}
                                    </span>
                                  </button>
                                </li>
                              ))}
                            {!nameSuggestLoading && nameSuggestions.length === 0 && customerName.trim().length >= 2 && (
                              <li className="px-3 py-2 text-gray-500 dark:text-gray-400">Nenhum cliente salvo com esse nome</li>
                            )}
                          </ul>
                        )}
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Telefone</label>
                          <input
                            type="tel"
                            value={customerPhone}
                            onChange={(e) => setCustomerPhone(e.target.value)}
                            disabled={semCliente}
                            className="h-10 w-full rounded-xl border border-gray-200 px-3 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-white"
                            placeholder="(00) 00000-0000"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">E-mail</label>
                          <input
                            type="email"
                            value={customerEmail}
                            onChange={(e) => setCustomerEmail(e.target.value)}
                            disabled={semCliente}
                            className="h-10 w-full rounded-xl border border-gray-200 px-3 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-white"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </section>

                {/* Produtos selecionados */}
                <section className="border-b border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
                  <button
                    type="button"
                    onClick={() => setAcc((a) => ({ ...a, items: !a.items }))}
                    className="flex w-full items-center gap-3 px-3 py-3 text-left sm:px-4"
                  >
                    <span className="h-10 w-1 shrink-0 rounded-full bg-amber-400" aria-hidden />
                    <span className="flex-1 text-sm font-semibold text-gray-900 dark:text-white">Produtos selecionados</span>
                    {acc.items ? (
                      <ChevronUp className="h-4 w-4 text-gray-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-gray-400" />
                    )}
                  </button>
                  {acc.items && (
                    <div className="px-3 pb-4 pl-5 sm:px-4 sm:pl-6">
                      {cart.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-gray-200 py-6 text-center text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
                          Nenhum item ainda — toque em um produto à esquerda
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {cart.map((item, index) => (
                            <li
                              key={index}
                              className="rounded-xl border border-gray-100 bg-gray-50/80 p-3 dark:border-gray-700 dark:bg-gray-800/60"
                            >
                              <div className="flex justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <p className="font-semibold text-gray-900 dark:text-white">{item.productName}</p>
                                  {item.variants.length > 0 && (
                                    <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
                                      {item.variants
                                        .map((v) =>
                                          formatStoredModifierLine(formatVariantLineForUi(v.variantGroup, v.name), v.price)
                                        )
                                        .join(' · ')}
                                    </p>
                                  )}
                                  {item.extras.length > 0 && (
                                    <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
                                      + {item.extras.map((e) => formatStoredModifierLine(e.name, e.price)).join(' · ')}
                                    </p>
                                  )}
                                  <div className="mt-2 flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => updateCartQuantity(index, -1)}
                                      className="rounded-lg border border-gray-200 p-1.5 hover:bg-white dark:border-gray-600 dark:hover:bg-gray-700"
                                    >
                                      <Minus className="h-3.5 w-3.5" />
                                    </button>
                                    <span className="w-7 text-center text-sm font-semibold">{item.quantity}</span>
                                    <button
                                      type="button"
                                      onClick={() => updateCartQuantity(index, 1)}
                                      className="rounded-lg border border-gray-200 p-1.5 hover:bg-white dark:border-gray-600 dark:hover:bg-gray-700"
                                    >
                                      <Plus className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                                <div className="shrink-0 text-right">
                                  <p className="text-sm font-bold text-gray-900 dark:text-white">
                                    {formatCurrency(
                                      (item.unitPrice +
                                        item.variants.reduce((s, v) => s + v.price, 0) +
                                        item.extras.reduce((s, e) => s + e.price, 0)) *
                                        item.quantity
                                    )}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => removeFromCart(index)}
                                    className="mt-1 text-xs font-medium text-red-600 hover:underline"
                                  >
                                    Remover
                                  </button>
                                </div>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </section>

                {/* Endereço */}
                <section className="border-b border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
                  <button
                    type="button"
                    onClick={() => setAcc((a) => ({ ...a, address: !a.address }))}
                    className="flex w-full items-center gap-3 px-3 py-3 text-left sm:px-4"
                  >
                    <span className="h-10 w-1 shrink-0 rounded-full bg-violet-500" aria-hidden />
                    <span className="flex-1 text-sm font-semibold text-gray-900 dark:text-white">Endereço</span>
                    {acc.address ? (
                      <ChevronUp className="h-4 w-4 text-gray-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-gray-400" />
                    )}
                  </button>
                  {acc.address && orderType === 'DELIVERY' && (
                    <div className="space-y-3 px-3 pb-4 pl-5 sm:px-4 sm:pl-6">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Endereço *</label>
                        <input
                          type="text"
                          value={deliveryAddress}
                          onChange={(e) => setDeliveryAddress(e.target.value)}
                          className="h-10 w-full rounded-xl border border-gray-200 px-3 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-white"
                          required={orderType === 'DELIVERY'}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Cidade</label>
                          <input
                            type="text"
                            value={deliveryCity}
                            onChange={(e) => setDeliveryCity(e.target.value)}
                            className="h-10 w-full rounded-xl border border-gray-200 px-3 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">CEP</label>
                          <input
                            type="text"
                            value={deliveryZipCode}
                            onChange={(e) => setDeliveryZipCode(e.target.value)}
                            className="h-10 w-full rounded-xl border border-gray-200 px-3 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-white"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                  {acc.address && orderType !== 'DELIVERY' && (
                    <p className="px-3 pb-4 pl-5 text-sm text-gray-500 sm:px-4 sm:pl-6 dark:text-gray-400">
                      Endereço só é necessário para entrega.
                    </p>
                  )}
                </section>

                {/* Agendamento */}
                <section className="border-b border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
                  <button
                    type="button"
                    onClick={() => setAcc((a) => ({ ...a, schedule: !a.schedule }))}
                    className="flex w-full items-center gap-3 px-3 py-3 text-left sm:px-4"
                  >
                    <span className="h-10 w-1 shrink-0 rounded-full bg-blue-500" aria-hidden />
                    <span className="flex-1 text-sm font-semibold text-gray-900 dark:text-white">Agendamento</span>
                    {acc.schedule ? (
                      <ChevronUp className="h-4 w-4 text-gray-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-gray-400" />
                    )}
                  </button>
                  {acc.schedule && (
                    <div className="px-3 pb-4 pl-5 sm:px-4 sm:pl-6">
                      <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                        Entregar / retirar em (opcional)
                      </label>
                      <input
                        type="datetime-local"
                        value={scheduledForInput}
                        onChange={(e) => setScheduledForInput(e.target.value)}
                        className="h-10 w-full max-w-xs rounded-xl border border-gray-200 px-3 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-white"
                      />
                    </div>
                  )}
                </section>

                {/* Pagamento e observações */}
                <section className="bg-white dark:bg-gray-900">
                  <button
                    type="button"
                    onClick={() => setAcc((a) => ({ ...a, payment: !a.payment }))}
                    className="flex w-full items-center gap-3 px-3 py-3 text-left sm:px-4"
                  >
                    <span className="h-10 w-1 shrink-0 rounded-full bg-emerald-500" aria-hidden />
                    <span className="flex-1 text-sm font-semibold text-gray-900 dark:text-white">Pagamento e observações</span>
                    {acc.payment ? (
                      <ChevronUp className="h-4 w-4 text-gray-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-gray-400" />
                    )}
                  </button>
                  {acc.payment && (
                    <div className="space-y-3 px-3 pb-4 pl-5 sm:px-4 sm:pl-6">
                      {!isEditMode && (
                        <div>
                          <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Pagamento</label>
                          <select
                            value={paymentMethod}
                            onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                            className="h-10 w-full rounded-xl border border-gray-200 px-3 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-white"
                          >
                            <option value="CASH">Dinheiro</option>
                            <option value="PIX">PIX</option>
                            <option value="CREDIT_CARD">Cartão de crédito</option>
                            <option value="DEBIT_CARD">Cartão de débito</option>
                            <option value="ONLINE">Online</option>
                          </select>
                        </div>
                      )}
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">Observações do pedido</label>
                        <textarea
                          value={orderNotes}
                          onChange={(e) => setOrderNotes(e.target.value)}
                          placeholder={getObservationsPlaceholder(businessType)}
                          rows={3}
                          className="w-full resize-none rounded-xl border border-gray-200 px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-white"
                        />
                      </div>
                    </div>
                  )}
                </section>
              </div>

              <div className="shrink-0 border-t border-gray-200 bg-white px-4 py-3 dark:border-gray-800 dark:bg-gray-900 sm:px-5 sm:py-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Preço final do pedido</p>
                    <p className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">{formatCurrency(calculateTotal())}</p>
                    <p className="mt-0.5 text-[10px] text-gray-400 dark:text-gray-500">
                      Atalho: F2 para {isEditMode ? 'salvar' : 'criar'}
                    </p>
                  </div>
                  <Button
                    type="submit"
                    id="submit-order-btn"
                    disabled={submitting || cart.length === 0}
                    className="h-11 min-w-[10rem] rounded-xl bg-emerald-600 px-6 text-base font-semibold text-white shadow-lg shadow-emerald-600/25 hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {submitting
                      ? isEditMode
                        ? 'Salvando…'
                        : 'Criando…'
                      : isEditMode
                        ? 'Salvar pedido'
                        : 'Criar pedido'}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Product Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-800 rounded-lg w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden">
            {/* Header fixo */}
            <div className="flex justify-between items-center p-6 pb-0 flex-shrink-0">
              <h3 className="text-xl font-bold dark:text-white">{selectedProduct.name}</h3>
              <button
                onClick={closeProductModal}
                className="text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            {/* Conteúdo rolável */}
            <div className="flex-1 overflow-y-auto p-6 min-h-0">
            {selectedProduct.image && (
              <img
                src={selectedProduct.image}
                alt={selectedProduct.name}
                className="w-full h-48 object-cover rounded-lg mb-4"
              />
            )}

            <p className="text-2xl font-bold text-blue-600 mb-1">
              {formatCurrency(
                selectedProduct.isBuildYourOwn ? buildPreviewTotal : productPreviewTotal
              )}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
              Total em tempo real conforme seleção (mesma regra do cardápio).
            </p>

            {/* Variants */}
            {!selectedProduct.isBuildYourOwn && selectedProduct.variants.length > 0 && (
              <div className="mb-4">
                <h4 className="font-semibold dark:text-white mb-2">Opções</h4>
                <div className="space-y-2">
                  {Array.from(new Set(selectedProduct.variants.map((v) => v.variantGroup || 'Outros'))).map((groupName) => (
                    <div key={groupName}>
                      <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{groupName}</p>
                      <div className="flex flex-wrap gap-2">
                        {selectedProduct.variants
                          .filter((v) => (v.variantGroup || 'Outros') === groupName)
                          .map((variant) => (
                            <button
                              key={variant.id}
                              onClick={() => {
                                setSelectedVariants((prev) => {
                                  const otherGroupVariants = selectedProduct.variants
                                    .filter((v) => (v.variantGroup || 'Outros') !== groupName)
                                    .map((v) => v.id)
                                  return [
                                    ...otherGroupVariants.filter((id) => prev.includes(id)),
                                    variant.id,
                                  ]
                                })
                              }}
                              className={`px-3 py-1 rounded-full text-sm border ${
                                selectedVariants.includes(variant.id)
                                  ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-500 dark:border-blue-400 text-blue-700 dark:text-blue-300'
                                  : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300'
                              }`}
                            >
                              {variant.name} {variant.price > 0 && `(+${formatCurrency(variant.price)})`}
                            </button>
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Extras simples (fora de grupos da biblioteca) */}
            {flatExtrasForPicker.length > 0 && (
              <div className="mb-4">
                <h4 className="font-semibold dark:text-white mb-2">
                  {selectedProduct.isBuildYourOwn ? recheiosLabel : 'Adicionais'}
                </h4>
                {singleChoiceExtras && (
                  <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
                    Escolha 1 sabor.
                  </p>
                )}
                {selectedProduct.isBuildYourOwn && (
                  <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
                    Escolha no mínimo {effectiveMinRecheios} {recheiosLabelLower}(s).
                    {selectedProduct.buildYourOwnMaxRecheiosIncluded != null && selectedProduct.buildYourOwnMaxRecheiosIncluded >= 0
                      ? ` Primeiros ${selectedProduct.buildYourOwnMaxRecheiosIncluded} inclusos; após isso cobra extra.`
                      : ''}
                  </p>
                )}
                <div className="space-y-2">
                  {flatExtrasForPicker.map((extra) => (
                      selectedProduct.isBuildYourOwn ? (
                        <label key={extra.id} className="flex items-center gap-2 p-2 border rounded cursor-pointer dark:border-gray-600">
                          <input
                            type="checkbox"
                            checked={(selectedExtras[extra.id] || 0) > 0}
                            disabled={!!extra.isOutOfStock}
                            onChange={(e) =>
                              setSelectedExtras((prev) => ({
                                ...prev,
                                [extra.id]: e.target.checked ? 1 : 0,
                              }))
                            }
                          />
                          <span className="flex-1 text-sm dark:text-gray-300">
                            {extra.name}
                            {extra.isOutOfStock && <span className="ml-2 text-xs text-red-500 font-semibold">Em falta</span>}
                          </span>
                          {extra.price > 0 && <span className="text-xs dark:text-gray-300">+{formatCurrency(extra.price)}</span>}
                        </label>
                      ) : singleChoiceExtras ? (
                        <label key={extra.id} className="flex items-center gap-2 p-2 border rounded cursor-pointer dark:border-gray-600">
                          <input
                            type="radio"
                            name="single-extra-choice"
                            checked={(selectedExtras[extra.id] || 0) > 0}
                            disabled={!!extra.isOutOfStock}
                            onChange={() =>
                              setSelectedExtras(() => ({ [extra.id]: 1 }))
                            }
                          />
                          <span className="flex-1 text-sm dark:text-gray-300">
                            {extra.name}
                            {extra.isOutOfStock && <span className="ml-2 text-xs text-red-500 font-semibold">Em falta</span>}
                          </span>
                          {extra.price > 0 && <span className="text-xs dark:text-gray-300">+{formatCurrency(extra.price)}</span>}
                        </label>
                      ) : (
                        <label key={extra.id} className="flex items-center gap-2 p-2 border rounded cursor-pointer dark:border-gray-600">
                          <input
                            type="checkbox"
                            checked={(selectedExtras[extra.id] || 0) > 0}
                            disabled={!!extra.isOutOfStock}
                            onChange={(e) =>
                              setSelectedExtras((prev) => ({
                                ...prev,
                                [extra.id]: e.target.checked ? 1 : 0,
                              }))
                            }
                          />
                          <span className="flex-1 text-sm dark:text-gray-300">
                            {extra.name}
                            {extra.isOutOfStock && <span className="ml-2 text-xs text-red-500 font-semibold">Em falta</span>}
                          </span>
                          {extra.price > 0 && <span className="text-xs dark:text-gray-300">+{formatCurrency(extra.price)}</span>}
                        </label>
                      )
                  ))}
                </div>
              </div>
            )}

            {selectedProduct.isBuildYourOwn && selectedProduct.extras.some((extra) => extra.kind === 'EXTRA') && (
              <div className="mb-4">
                <h4 className="font-semibold dark:text-white mb-2">Extras/Adicionais</h4>
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
                  {selectedProduct.buildYourOwnMaxExtrasIncluded != null && selectedProduct.buildYourOwnMaxExtrasIncluded >= 0
                    ? `Primeiros ${selectedProduct.buildYourOwnMaxExtrasIncluded} inclusos; após isso cobra extra.`
                    : 'Itens opcionais.'}
                </p>
                <div className="space-y-2">
                  {selectedProduct.extras
                    .filter((extra) => extra.kind === 'EXTRA')
                    .map((extra) => (
                      <label key={extra.id} className="flex items-center gap-2 p-2 border rounded cursor-pointer dark:border-gray-600">
                        <input
                          type="checkbox"
                          checked={(selectedExtras[extra.id] || 0) > 0}
                          disabled={!!extra.isOutOfStock}
                          onChange={(e) =>
                            setSelectedExtras((prev) => ({
                              ...prev,
                              [extra.id]: e.target.checked ? 1 : 0,
                            }))
                          }
                        />
                        <span className="flex-1 text-sm dark:text-gray-300">
                          {extra.name}
                          {extra.isOutOfStock && <span className="ml-2 text-xs text-red-500 font-semibold">Em falta</span>}
                        </span>
                        {extra.price > 0 && <span className="text-xs dark:text-gray-300">+{formatCurrency(extra.price)}</span>}
                      </label>
                    ))}
                </div>
              </div>
            )}

            {(selectedProduct.isBuildYourOwn || hasComplementGroups) &&
              buildGroups.map((group) => {
                const groupExtras = selectedProduct.extras.filter(
                  (extra) =>
                    extra.kind === 'GROUP' &&
                    normalizeOptionGroupKey(extra.groupKey) === normalizeOptionGroupKey(group.key)
                )
                if (groupExtras.length === 0) return null
                return (
                  <ManualOrderGroupExtrasSection
                    key={group.key}
                    group={group}
                    extras={groupExtras}
                    selectedExtras={selectedExtras}
                    onSelectedExtrasChange={setSelectedExtras}
                  />
                )
              })}

            {(selectedProduct.isBuildYourOwn || hasComplementGroups) && (
              <div className="mb-2 p-3 rounded-lg border dark:border-gray-600 bg-blue-50 dark:bg-blue-900/20">
                <p className="text-sm font-semibold text-blue-700 dark:text-blue-300">
                  Total deste item:{' '}
                  {formatCurrency(
                    selectedProduct.isBuildYourOwn ? buildPreviewTotal : productPreviewTotal
                  )}
                </p>
              </div>
            )}

            {/* Notes */}
            <div className="mb-4">
              <label className="block text-sm font-medium dark:text-gray-300 mb-1">Observações</label>
              <textarea
                value={productNotes}
                onChange={(e) => setProductNotes(e.target.value)}
                className="w-full px-3 py-2 border dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white"
                rows={2}
                placeholder={getObservationsPlaceholder(businessType)}
              />
            </div>
            </div>

            {/* Botões fixos no rodapé */}
            <div className="p-6 pt-4 border-t dark:border-gray-700 flex-shrink-0 flex gap-3">
              <Button
                variant="outline"
                onClick={closeProductModal}
                className="flex-1"
              >
                Cancelar
              </Button>
              <Button
                onClick={handleAddToCart}
                disabled={
                  (selectedProduct.isBuildYourOwn &&
                    (!minRecheiosOk || !customGroupsMinOk || !optionGroupsMaxOk)) ||
                  (hasComplementGroups && (!complementGroupsMinOk || !optionGroupsMaxOk))
                }
                className="flex-1 bg-blue-600 hover:bg-blue-700 whitespace-nowrap text-sm"
              >
                {selectedProduct.isBuildYourOwn && !minRecheiosOk
                  ? (minRecheios != null ? `Escolha ${effectiveMinRecheios} ${recheiosLabelLower}(s)` : `Escolha ao menos um ${recheiosLabelLower}`)
                  : ((selectedProduct.isBuildYourOwn &&
                        (!customGroupsMinOk || !optionGroupsMaxOk)) ||
                      (hasComplementGroups &&
                        (!complementGroupsMinOk || !optionGroupsMaxOk)))
                  ? !optionGroupsMaxOk
                    ? 'Respeite o máximo por grupo'
                    : 'Complete os grupos obrigatórios'
                  : hasComplementGroups || selectedProduct.isBuildYourOwn
                  ? `Adicionar ${formatCurrency(
                      selectedProduct.isBuildYourOwn ? buildPreviewTotal : productPreviewTotal
                    )}`
                  : `Adicionar ${formatCurrency(productPreviewTotal)}`}
              </Button>
            </div>
          </div>
        </div>
      )}

    </>
  )
}

