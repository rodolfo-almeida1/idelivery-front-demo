'use client'

import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { ShoppingCart, ArrowLeft } from 'lucide-react'
import { formatCurrency } from '@/lib/utils/format'
import { resolveDeliveryFee } from '@/lib/delivery/resolve-delivery-fee'
import { buildAddressGeocodeQuery } from '@/lib/delivery/build-geocode-query'
import { bairroMatches, normalizeForMatch } from '@/lib/delivery/normalize-delivery-text'
import { createOrder } from '@/server/actions/order'
import { toast } from '@/hooks/useToast'
import {
  customerNameStorageKey,
  customerPhoneStorageKey,
  menuRedeemLoyaltyFlagKey,
  salgateriaOrderModeKey,
  sessionWaKey,
  type SalgateriaOrderMode,
} from '@/lib/constants/customer-storage'
import { extractWaFromWindow, formatBrazilPhoneForInput } from '@/lib/utils/brazil-phone'
import { CheckoutBrendiView } from '@/components/checkout/brendi/CheckoutBrendiView'
import { CheckoutPartyBrendiView } from '@/components/checkout/brendi/CheckoutPartyBrendiView'
import { resolvePublicMenuTheme, publicMenuThemePageStyle } from '@/lib/menu/public-menu-theme'
import type { SavedAddress } from '@/components/checkout/brendi/CheckoutAddressStep'
import type { CheckoutPaymentMethod } from '@/components/checkout/brendi/CheckoutPaymentStep'
import { calcCartItemTotal, saveCheckoutCart, CART_KEY_PREFIX } from '@/lib/checkout/cart-display'
import { cartSubtotalWithBulkPricing, validateCartBulkFlavorLimits } from '@/lib/menu/bulk-quantity-pricing'
import { countPartyOrderUnits, resolveSalgateriaFestaMinQuantity } from '@/lib/menu/salgateria-festa-utils'
import { calculateLoyaltyRewardDiscount } from '@/lib/loyalty/loyalty-reward-config'
import { preloadCheckoutMapsLibraries } from '@/lib/maps/load-google-maps'
import type { CartItem } from '@/hooks/useCart'
import { isPartyScheduleValid, normalizePartyMinLeadMinutes } from '@/lib/salgateria/party-schedule'
import { isScheduleWithinOperatingHours } from '@/lib/salgateria/operating-hours-schedule'

interface LastOrderSuggestion {
  orderNumber: string
  createdAt: string
  total: number
  items: CartItem[]
}

interface DeliveryArea {
  id: string
  type?: string
  name: string
  city?: string
  state?: string
  neighborhoods: string[]
  deliveryFee: number
  minOrderValue?: number | null
  estimatedTime?: number | null
}

function calcItemTotal(item: CartItem, items: CartItem[], index: number): number {
  return calcCartItemTotal(item, { items, index })
}

type CardCheckoutMode = 'online' | 'terminal'

export default function CheckoutPage() {
  const params = useParams()
  const router = useRouter()
  const searchParams = useSearchParams()
  const slug = params.slug as string
  const [tenant, setTenant] = useState<any>(null)
  const [areas, setAreas] = useState<DeliveryArea[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [cartItems, setCartItems] = useState<CartItem[]>([])
  const [cartDiscount, setCartDiscount] = useState(0)
  const [cartCouponCode, setCartCouponCode] = useState<string | null>(null)
  const [step, setStep] = useState(1)
  const [addressFormOpen, setAddressFormOpen] = useState(false)
  const [cityModalOpen, setCityModalOpen] = useState(false)
  const [changeModalOpen, setChangeModalOpen] = useState(false)
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null)
  const [deliveryComplement, setDeliveryComplement] = useState('')
  const [deliveryReference, setDeliveryReference] = useState('')
  const [addressNickname, setAddressNickname] = useState('')
  const [addressIsDefault, setAddressIsDefault] = useState(true)

  const [orderType, setOrderType] = useState<'DELIVERY' | 'PICKUP'>('DELIVERY')
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [deliveryNumber, setDeliveryNumber] = useState('')
  const [deliveryCity, setDeliveryCity] = useState('')
  const [deliveryNeighborhood, setDeliveryNeighborhood] = useState('')
  const [deliveryLat, setDeliveryLat] = useState<number | null>(null)
  const [deliveryLng, setDeliveryLng] = useState<number | null>(null)
  const [cityNeighborhoods, setCityNeighborhoods] = useState<string[]>([])
  const [loadingNeighborhoods, setLoadingNeighborhoods] = useState(false)
  const [neighborhoodSuggestionsOpen, setNeighborhoodSuggestionsOpen] = useState(false)
  const [neighborhoodPickerOpen, setNeighborhoodPickerOpen] = useState(false)
  const neighborhoodFieldRef = useRef<HTMLDivElement>(null)
  const [paymentMethod, setPaymentMethod] = useState<CheckoutPaymentMethod>('PIX')
  const [cardCheckoutMode, setCardCheckoutMode] = useState<CardCheckoutMode>('online')
  const [needsChange, setNeedsChange] = useState(false)
  const [changeForInput, setChangeForInput] = useState('')
  const [isScheduled, setIsScheduled] = useState(false)
  const [scheduledDate, setScheduledDate] = useState('')
  const [scheduledTime, setScheduledTime] = useState('')
  const [salgateriaOrderMode, setSalgateriaOrderMode] = useState<SalgateriaOrderMode>('RETAIL')
  const [notes, setNotes] = useState('')
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null)
  const [zoneDeliveryFee, setZoneDeliveryFee] = useState(0)
  const [cartFreeDeliveryPromo, setCartFreeDeliveryPromo] = useState(false)
  const [deliveryExcluded, setDeliveryExcluded] = useState(false)
  const [lastOrderSuggestion, setLastOrderSuggestion] = useState<LastOrderSuggestion | null>(null)
  const [loadingLastOrder, setLoadingLastOrder] = useState(false)
  const [cashbackInfo, setCashbackInfo] = useState<{
    enabled: boolean
    balance: number
    cashbackPercent: number
    cashbackMinOrderValue: number
  } | null>(null)
  const [loyaltyInfo, setLoyaltyInfo] = useState<{
    enabled: boolean
    requiredOrders: number
    reward: string
    rewardType: 'MONEY' | 'PRODUCT' | null
    rewardAmount: number
    rewardProductId: string | null
    rewardProductName: string | null
    minOrderValue: number
    progressInCurrentCycle: number
    remainingOrders: number
    hasRewardAvailable: boolean
  } | null>(null)
  const [useCashback, setUseCashback] = useState(false)
  const [useLoyaltyReward, setUseLoyaltyReward] = useState(false)
  const [pixModalOpen, setPixModalOpen] = useState(false)
  const [cardModalOpen, setCardModalOpen] = useState(false)
  const [cardOrderId, setCardOrderId] = useState<string | null>(null)
  const [cardPublicKey, setCardPublicKey] = useState<string>('')
  const [aiCartTokenUsed, setAiCartTokenUsed] = useState<string | null>(null)
  const [pixPaymentData, setPixPaymentData] = useState<{
    qrCode: string
    qrCodeBase64: string
    ticketUrl?: string | null
  } | null>(null)
  // Cidade da loja (entrega só na mesma cidade) - definida pelo lojista nas áreas
  const storeCity = useMemo(() => {
    for (const a of areas) {
      if (a.city?.trim()) return a.city.trim()
    }
    return ''
  }, [areas])

  useEffect(() => {
    if (storeCity) setDeliveryCity(storeCity)
  }, [storeCity])

  useEffect(() => {
    if (step === 2 && orderType === 'DELIVERY' && tenant?.checkoutAddressMapEnabled !== false) {
      preloadCheckoutMapsLibraries()
    }
  }, [step, orderType, tenant?.checkoutAddressMapEnabled])

  useEffect(() => {
    if (orderType !== 'DELIVERY') return
    const city = deliveryCity.trim()
    if (city.length < 2) {
      setCityNeighborhoods([])
      return
    }
    setLoadingNeighborhoods(true)
    fetch(`/api/neighborhoods-by-city?city=${encodeURIComponent(city)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('erro ao buscar bairros'))))
      .then((data: { neighborhoods?: string[] }) => {
        setCityNeighborhoods(Array.isArray(data?.neighborhoods) ? data.neighborhoods : [])
      })
      .catch(() => {
        setCityNeighborhoods([])
      })
      .finally(() => setLoadingNeighborhoods(false))
  }, [orderType, deliveryCity])

  useEffect(() => {
    const onClickOutside = (event: MouseEvent) => {
      if (!neighborhoodFieldRef.current?.contains(event.target as Node)) {
        setNeighborhoodSuggestionsOpen(false)
      }
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  const fetchCustomerByPhone = useCallback(async (phone: string) => {
    const digits = phone.replace(/\D/g, '')
    if (digits.length < 10 || !slug) return
    try {
      const res = await fetch(`/api/checkout/customer?slug=${encodeURIComponent(slug)}&phone=${encodeURIComponent(phone)}`)
      if (!res.ok) return
      const data = await res.json()
      if (data?.name) setCustomerName(data.name)
      if (data?.deliveryNeighborhood) setDeliveryNeighborhood(data.deliveryNeighborhood)
      if (data?.deliveryAddress) {
        const addr = data.deliveryAddress
        const lastComma = addr.lastIndexOf(',')
        if (lastComma > 0) {
          const maybeNumber = addr.slice(lastComma + 1).trim()
          if (maybeNumber && /^[\dA-Za-z\/\-]+$/.test(maybeNumber)) {
            setDeliveryAddress(addr.slice(0, lastComma).trim())
            setDeliveryNumber(maybeNumber)
            return
          }
        }
        setDeliveryAddress(addr)
        setDeliveryNumber('')
      }
    } catch {}
  }, [slug])

  const fetchLastOrderByPhone = useCallback(async (phone: string) => {
    const digits = phone.replace(/\D/g, '')
    if (digits.length < 10 || !slug) {
      setLastOrderSuggestion(null)
      return
    }
    setLoadingLastOrder(true)
    try {
      const res = await fetch(`/api/checkout/last-order?slug=${encodeURIComponent(slug)}&phone=${encodeURIComponent(phone)}`)
      if (!res.ok) {
        setLastOrderSuggestion(null)
        return
      }
      const data = await res.json()
      if (!data?.hasLastOrder || !Array.isArray(data?.order?.items) || data.order.items.length === 0) {
        setLastOrderSuggestion(null)
        return
      }
      setLastOrderSuggestion({
        orderNumber: String(data.order.orderNumber || ''),
        createdAt: String(data.order.createdAt || ''),
        total: Number(data.order.total || 0),
        items: data.order.items,
      })
    } catch {
      setLastOrderSuggestion(null)
    } finally {
      setLoadingLastOrder(false)
    }
  }, [slug])

  const fetchCashbackByPhone = useCallback(async (phone: string) => {
    const digits = phone.replace(/\D/g, '')
    if (digits.length < 10 || !slug) {
      setCashbackInfo(null)
      return
    }
    try {
      const res = await fetch(
        `/api/cashback/balance?tenantSlug=${encodeURIComponent(slug)}&phone=${encodeURIComponent(phone)}`
      )
      if (!res.ok) return
      const data = await res.json()
      setCashbackInfo({
        enabled: Boolean(data.enabled),
        balance: Number(data.balance || 0),
        cashbackPercent: Number(data.cashbackPercent || 0),
        cashbackMinOrderValue: Number(data.cashbackMinOrderValue || 0),
      })
    } catch {
      setCashbackInfo(null)
    }
  }, [slug])

  const fetchLoyaltyByPhone = useCallback(async (phone: string) => {
    const digits = phone.replace(/\D/g, '')
    if (digits.length < 10 || !slug) {
      setLoyaltyInfo(null)
      return
    }
    try {
      const res = await fetch(
        `/api/loyalty-card/status?tenantSlug=${encodeURIComponent(slug)}&phone=${encodeURIComponent(phone)}`
      )
      if (!res.ok) return
      const data = await res.json()
      setLoyaltyInfo({
        enabled: Boolean(data.enabled),
        requiredOrders: Number(data.requiredOrders || 10),
        reward: String(data.reward || ''),
        rewardType:
          data.rewardType === 'MONEY' || data.rewardType === 'PRODUCT' ? data.rewardType : null,
        rewardAmount: Number(data.rewardAmount || 0),
        rewardProductId: data.rewardProductId ? String(data.rewardProductId) : null,
        rewardProductName: data.rewardProductName ? String(data.rewardProductName) : null,
        minOrderValue: Number(data.minOrderValue || 0),
        progressInCurrentCycle: Number(data.progressInCurrentCycle || 0),
        remainingOrders: Number(data.remainingOrders || 0),
        hasRewardAvailable: Boolean(data.hasRewardAvailable),
      })
    } catch {
      setLoyaltyInfo(null)
    }
  }, [slug])

  const handleRepeatLastOrder = () => {
    if (!lastOrderSuggestion || !tenant) return
    if (cartItems.length > 0) {
      const confirmed = window.confirm('Isso irá substituir os itens atuais do carrinho pelo último pedido. Deseja continuar?')
      if (!confirmed) return
    }
    setCartItems(lastOrderSuggestion.items)
    setCartDiscount(0)
    setCartCouponCode(null)
    const cartKey = CART_KEY_PREFIX + tenant.id
    if (typeof window !== 'undefined') {
      localStorage.setItem(cartKey, JSON.stringify(lastOrderSuggestion.items))
    }
    toast({
      title: 'Último pedido aplicado',
      description: `Pedido #${lastOrderSuggestion.orderNumber} carregado no carrinho.`,
      variant: 'success',
    })
  }

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/tenant-by-slug?slug=${slug}`)
        if (!res.ok) {
          router.replace(`/${slug}`)
          return
        }
        const data = await res.json()
        if (data?.storePaused || data?.isBlocked || data?.status !== 'ACTIVE') {
          router.replace(`/${slug}`)
          return
        }
        setTenant(data)
        if (data?.businessType === 'SALGATERIA' && data?.salgateriaPartyOrderingEnabled !== false) {
          try {
            const storedMode = localStorage.getItem(salgateriaOrderModeKey(slug))
            if (storedMode === 'PARTY_PREORDER' || storedMode === 'RETAIL') {
              setSalgateriaOrderMode(storedMode)
              if (storedMode === 'PARTY_PREORDER') setIsScheduled(true)
            }
          } catch {
            /* ignore */
          }
        }

        const cartKey = CART_KEY_PREFIX + data.id
        const stored = typeof window !== 'undefined' ? localStorage.getItem(cartKey) : null
        if (stored) {
          try {
            const parsed = JSON.parse(stored)
            setCartItems(Array.isArray(parsed) ? parsed : parsed?.items || [])
            setCartDiscount(parsed?.discount ?? 0)
            setCartCouponCode(parsed?.couponCode ?? null)
          } catch {
            setCartItems([])
          }
        } else {
          setCartItems([])
        }

        const aiCartToken = searchParams.get('aiCartToken')
        let phonePrefillFromAi: string | null = null
        const waParam = searchParams.get('wa')
        let phonePrefillFromWa: string | null = null
        if (typeof waParam === 'string' && waParam.replace(/\D/g, '').length >= 10) {
          phonePrefillFromWa = formatBrazilPhoneForInput(waParam)
        }
        if (!phonePrefillFromWa && typeof window !== 'undefined') {
          const fromHashOrWindow = extractWaFromWindow()
          if (fromHashOrWindow) phonePrefillFromWa = formatBrazilPhoneForInput(fromHashOrWindow)
        }
        if (!phonePrefillFromWa && typeof window !== 'undefined') {
          try {
            const sd = sessionStorage.getItem(sessionWaKey(slug))?.trim()
            if (sd && sd.replace(/\D/g, '').length >= 10) {
              phonePrefillFromWa = formatBrazilPhoneForInput(sd)
            }
          } catch {
            /* ignore */
          }
        }
        if (aiCartToken) {
          const aiRes = await fetch(
            `/api/checkout/ai-cart?token=${encodeURIComponent(aiCartToken)}&slug=${encodeURIComponent(slug)}`
          )
          if (aiRes.ok) {
            const aiData = await aiRes.json()
            const aiItems = Array.isArray(aiData?.data?.items) ? aiData.data.items : []
            const rawPrefill = aiData?.data?.prefillPhone
            if (typeof rawPrefill === 'string' && rawPrefill.replace(/\D/g, '').length >= 10) {
              phonePrefillFromAi = rawPrefill
            }
            if (aiItems.length > 0) {
              setCartItems(aiItems)
              setCartDiscount(0)
              setCartCouponCode(null)
              if (typeof window !== 'undefined') {
                localStorage.setItem(cartKey, JSON.stringify(aiItems))
              }
              toast({
                title: 'Carrinho preenchido pelo WhatsApp',
                description: 'Confira os itens e finalize seu pedido.',
                variant: 'success',
              })
            }
          } else {
            const aiErr = await aiRes.json().catch(() => ({}))
            if (aiRes.status === 409) {
              toast({
                title: 'Link de checkout já utilizado',
                description: aiErr?.error || 'Peça um novo link no WhatsApp para continuar.',
                variant: 'destructive',
              })
            }
          }
        }

        const areasRes = await fetch(`/api/delivery-areas/public?slug=${slug}`)
        if (areasRes.ok) {
          const ad = await areasRes.json()
          setAreas(ad.areas || [])
        }

        const savedCustomerName =
          typeof window !== 'undefined' ? localStorage.getItem(customerNameStorageKey(slug))?.trim() || '' : ''
        if (savedCustomerName) setCustomerName(savedCustomerName)

        const phoneToApply =
          phonePrefillFromAi ||
          phonePrefillFromWa ||
          (typeof window !== 'undefined'
            ? localStorage.getItem(customerPhoneStorageKey(slug))?.trim() || null
            : null)
        if (phoneToApply && phoneToApply.replace(/\D/g, '').length >= 10) {
          setCustomerPhone(phoneToApply)
          if (typeof window !== 'undefined' && (phonePrefillFromAi || phonePrefillFromWa)) {
            localStorage.setItem(customerPhoneStorageKey(slug), phoneToApply)
            try {
              sessionStorage.setItem(sessionWaKey(slug), phoneToApply.replace(/\D/g, ''))
            } catch {
              /* ignore */
            }
          }
          void fetchCustomerByPhone(phoneToApply)
          void fetchLastOrderByPhone(phoneToApply)
          void fetchCashbackByPhone(phoneToApply)
          void fetchLoyaltyByPhone(phoneToApply)
        }
        if (typeof window !== 'undefined' && (searchParams.get('wa') || window.location.hash.includes('wa='))) {
          try {
            const url = new URL(window.location.href)
            url.searchParams.delete('wa')
            url.hash = ''
            window.history.replaceState(null, '', url.pathname + (url.search || '') + (url.hash || ''))
          } catch {
            /* ignore */
          }
        }
      } catch {
        router.replace(`/${slug}`)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [slug, router, searchParams, fetchCustomerByPhone, fetchLastOrderByPhone, fetchCashbackByPhone, fetchLoyaltyByPhone])

  useEffect(() => {
    if (typeof window === 'undefined' || !slug) return
    const flagged = sessionStorage.getItem(menuRedeemLoyaltyFlagKey(slug))
    if (flagged === '1') {
      setUseLoyaltyReward(true)
      sessionStorage.removeItem(menuRedeemLoyaltyFlagKey(slug))
    }
  }, [slug])

  const subtotal = cartSubtotalWithBulkPricing(cartItems)
  const cartProductIds = useMemo(
    () => [...new Set(cartItems.map((i) => i.productId).filter(Boolean))],
    [cartItems]
  )

  useEffect(() => {
    if (orderType !== 'DELIVERY' || cartProductIds.length === 0) {
      setCartFreeDeliveryPromo(false)
      return
    }
    const controller = new AbortController()
    fetch('/api/delivery/free-delivery-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tenantSlug: slug, productIds: cartProductIds }),
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => setCartFreeDeliveryPromo(Boolean(data?.qualifies)))
      .catch(() => {})
    return () => controller.abort()
  }, [orderType, slug, cartProductIds])

  // Geocodifica endereço digitado (sem mapa) para áreas personalizadas / raio
  useEffect(() => {
    if (orderType !== 'DELIVERY') return
    if (deliveryLat != null && deliveryLng != null) return

    const query = buildAddressGeocodeQuery({
      street: deliveryAddress,
      number: deliveryNumber,
      neighborhood: deliveryNeighborhood,
      city: deliveryCity,
    })
    if (!query || query.length < 8) return

    const controller = new AbortController()
    fetch(`/api/delivery/geocode?address=${encodeURIComponent(query)}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.found && typeof data.lat === 'number' && typeof data.lng === 'number') {
          setDeliveryLat(data.lat)
          setDeliveryLng(data.lng)
        }
      })
      .catch(() => {})
    return () => controller.abort()
  }, [
    orderType,
    deliveryAddress,
    deliveryNumber,
    deliveryNeighborhood,
    deliveryCity,
    deliveryLat,
    deliveryLng,
  ])

  // Recalcula frete quando endereço ou modo de cálculo muda
  useEffect(() => {
    if (orderType !== 'DELIVERY' || areas.length === 0) {
      setSelectedZoneId(null)
      setZoneDeliveryFee(0)
      return
    }

    const calcMode = tenant?.deliveryCalculationMode ?? 'NEIGHBORHOOD'

    const hasCoords = deliveryLat != null && deliveryLng != null
    const hasNeighborhood = deliveryNeighborhood.trim().length > 0
    const hasStreet = deliveryAddress.trim().length >= 3
    const hasAddressForCalc = hasCoords || hasNeighborhood || hasStreet
    const hasCustomZones = areas.some((a) => a.type === 'CUSTOM')

    // Raio, ou qualquer loja com áreas personalizadas: motor server-side (geocode + polígono)
    if (
      hasAddressForCalc &&
      (calcMode === 'RADIUS_STRAIGHT' || calcMode === 'RADIUS_ROUTE' || hasCustomZones)
    ) {
      const controller = new AbortController()
      fetch('/api/delivery/calc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantSlug: slug,
          neighborhood: deliveryNeighborhood,
          city: deliveryCity,
          street: deliveryAddress,
          number: deliveryNumber,
          lat: deliveryLat ?? undefined,
          lng: deliveryLng ?? undefined,
          subtotal,
          productIds: cartProductIds,
        }),
        signal: controller.signal,
      })
        .then((r) => r.json())
        .then((data) => {
          if (data.excluded) {
            setDeliveryExcluded(true)
            setSelectedZoneId(null)
            setZoneDeliveryFee(0)
          } else if (data.found) {
            setDeliveryExcluded(false)
            setSelectedZoneId(data.zone?.id ?? null)
            setZoneDeliveryFee(data.fee ?? 0)
          } else {
            setDeliveryExcluded(false)
            setSelectedZoneId(null)
            setZoneDeliveryFee(0)
          }
        })
        .catch(() => {})
      return () => controller.abort()
    }

    // Modo por bairro (matching local) + fallback nome de zona CUSTOM
    const cityNorm = normalizeForMatch(deliveryCity)
    const nTyped = normalizeForMatch(deliveryNeighborhood)
    for (const a of areas) {
      if (a.type === 'CUSTOM') {
        if (nTyped && a.name && bairroMatches(nTyped, [a.name])) {
          setSelectedZoneId(a.id)
          setZoneDeliveryFee(a.deliveryFee || 0)
          return
        }
        if (nTyped && bairroMatches(nTyped, a.neighborhoods || [])) {
          setSelectedZoneId(a.id)
          setZoneDeliveryFee(a.deliveryFee || 0)
          return
        }
        continue
      }
      if ((a.neighborhoods || []).length === 0) {
        if (cityNorm && a.city && normalizeForMatch(a.city) === cityNorm) {
          setSelectedZoneId(a.id)
          setZoneDeliveryFee(a.deliveryFee || 0)
          return
        }
      } else if (nTyped) {
        if (a.city && cityNorm && normalizeForMatch(a.city) !== cityNorm) {
          continue
        }
        if (bairroMatches(nTyped, a.neighborhoods || [])) {
          setSelectedZoneId(a.id)
          setZoneDeliveryFee(a.deliveryFee || 0)
          return
        }
      }
    }
    setSelectedZoneId(null)
    setZoneDeliveryFee(0)
  }, [
    orderType,
    deliveryCity,
    deliveryNeighborhood,
    deliveryAddress,
    deliveryNumber,
    deliveryLat,
    deliveryLng,
    areas,
    tenant?.deliveryCalculationMode,
    subtotal,
    slug,
    cartProductIds,
  ])

  useEffect(() => {
    if (paymentMethod !== 'CASH') {
      setNeedsChange(false)
      setChangeForInput('')
    }
  }, [paymentMethod])

  const allowCardOnline = tenant?.cardPaymentAtDelivery !== true
  const allowCardTerminal = tenant?.cardPaymentAtDelivery !== false

  useEffect(() => {
    if ((paymentMethod === 'CREDIT_CARD' || paymentMethod === 'DEBIT_CARD') && !allowCardOnline) {
      setCardCheckoutMode('terminal')
    } else if ((paymentMethod === 'CREDIT_CARD' || paymentMethod === 'DEBIT_CARD') && !allowCardTerminal) {
      setCardCheckoutMode('online')
    }
  }, [paymentMethod, allowCardOnline, allowCardTerminal])

  const isSalgateriaPartyOrder =
    tenant?.businessType === 'SALGATERIA' &&
    tenant?.salgateriaPartyOrderingEnabled !== false &&
    salgateriaOrderMode === 'PARTY_PREORDER'
  const isSalgateriaWholesaleCheckout =
    isSalgateriaPartyOrder && cartItems.some((item) => Boolean(item.bulkPricingMeta?.groupId))
  const partyUnits = useMemo(() => countPartyOrderUnits(cartItems), [cartItems])
  const festaMinQuantity = resolveSalgateriaFestaMinQuantity(tenant?.salgateriaFestaMinQuantity)
  const showScheduleOption =
    tenant?.businessType === 'SALGATERIA'
      ? isSalgateriaPartyOrder
      : tenant?.menuShowScheduleOption !== false
  const checkoutAddressMapEnabled = tenant?.checkoutAddressMapEnabled !== false

  useEffect(() => {
    if (!showScheduleOption) {
      setIsScheduled(false)
      setScheduledDate('')
      setScheduledTime('')
    }
  }, [showScheduleOption])

  useEffect(() => {
    if (isSalgateriaPartyOrder) {
      setIsScheduled(true)
    }
  }, [isSalgateriaPartyOrder])

  const deliveryFeeResolved = useMemo(
    () =>
      resolveDeliveryFee({
        orderType,
        subtotal,
        baseFee: zoneDeliveryFee,
        freeDeliveryMinOrderValue: tenant?.freeDeliveryMinOrderValue,
        cartQualifiesForItemFreeDelivery: cartFreeDeliveryPromo,
      }),
    [
      orderType,
      subtotal,
      zoneDeliveryFee,
      tenant?.freeDeliveryMinOrderValue,
      cartFreeDeliveryPromo,
    ]
  )
  const deliveryFee = deliveryFeeResolved.fee
  const loyaltyDiscount = useMemo(() => {
    if (!useLoyaltyReward || !loyaltyInfo?.hasRewardAvailable) return 0
    const calc = calculateLoyaltyRewardDiscount({
      config: {
        type: loyaltyInfo.rewardType,
        amount: loyaltyInfo.rewardAmount,
        productId: loyaltyInfo.rewardProductId,
        productName: loyaltyInfo.rewardProductName,
        legacyLabel: loyaltyInfo.reward,
      },
      hasRewardAvailable: true,
      orderLines: cartItems.map((i) => ({
        productId: i.productId,
        unitPrice:
          i.pizzaMultiFlavor?.unitPrice != null && i.pizzaMultiFlavor.slotCount > 1
            ? i.pizzaMultiFlavor.unitPrice
            : i.price,
        quantity: i.quantity,
      })),
      maxDiscountBase: Math.max(0, subtotal + deliveryFee - cartDiscount),
    })
    return calc.ok ? calc.discount : 0
  }, [
    useLoyaltyReward,
    loyaltyInfo,
    cartItems,
    subtotal,
    deliveryFee,
    cartDiscount,
  ])
  const loyaltyProductMissing =
    loyaltyInfo?.rewardType === 'PRODUCT' &&
    loyaltyInfo.rewardProductId &&
    !cartItems.some((i) => i.productId === loyaltyInfo.rewardProductId)
  const cashbackDiscount = useCashback
    ? Math.min(
        cashbackInfo?.balance || 0,
        Math.max(0, subtotal + deliveryFee - cartDiscount - loyaltyDiscount)
      )
    : 0
  const total = Math.max(0, subtotal + deliveryFee - cartDiscount - loyaltyDiscount - cashbackDiscount)
  const partialPaymentEnabled =
    isSalgateriaPartyOrder &&
    isScheduled &&
    tenant?.salgateriaPartyPartialPaymentEnabled === true
  const upfrontAmount = partialPaymentEnabled ? Math.round(total * 0.5 * 100) / 100 : total
  const remainingAmount = partialPaymentEnabled ? Math.max(0, total - upfrontAmount) : 0
  const changeFor = Math.max(0, Number(changeForInput || 0))
  const changeValid = !needsChange || changeFor >= upfrontAmount
  const scheduledForDateTime = isScheduled && scheduledDate && scheduledTime
    ? new Date(`${scheduledDate}T${scheduledTime}:00`)
    : null
  const partyMinLeadMinutes = normalizePartyMinLeadMinutes(tenant?.salgateriaPartyMinLeadMinutes ?? 30)
  const scheduleWithinHours =
    !isSalgateriaPartyOrder ||
    isScheduleWithinOperatingHours({
      scheduledDate,
      scheduledTime,
      orderType,
      operatingHours: tenant?.operatingHours || [],
    })
  const scheduleValid = isSalgateriaPartyOrder
    ? isPartyScheduleValid({
        scheduledDate,
        scheduledTime,
        minLeadMinutes: partyMinLeadMinutes,
      }) && scheduleWithinHours
    : !isScheduled ||
      (!!scheduledForDateTime &&
        !Number.isNaN(scheduledForDateTime.getTime()) &&
        scheduledForDateTime.getTime() > Date.now())
  const selectedZone = useMemo(
    () => areas.find((a) => a.id === selectedZoneId),
    [areas, selectedZoneId]
  )
  const minOrder = Math.max(
    tenant?.minOrderValue ?? 0,
    selectedZone?.minOrderValue ?? 0
  )

  const hasWholeCityAreas = areas.some((a) => (a.neighborhoods || []).length === 0)
  const registeredNeighborhoods = useMemo(() => {
    const set = new Set<string>()
    for (const area of areas) {
      for (const bairro of area.neighborhoods || []) {
        const trimmed = (bairro || '').trim()
        if (trimmed) set.add(trimmed)
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [areas])
  const totalSteps = 4

  useEffect(() => {
    if (!cashbackInfo?.enabled || cashbackInfo.balance <= 0) {
      setUseCashback(false)
    }
  }, [cashbackInfo?.enabled, cashbackInfo?.balance])

  const canGoNext = useMemo(() => {
    if (isSalgateriaWholesaleCheckout) {
      if (step === 1) {
        return (
          customerName.trim().length >= 2 &&
          customerPhone.trim().length >= 10 &&
          scheduleValid
        )
      }
      if (step === 2 && orderType === 'DELIVERY') {
        const nOk = deliveryNeighborhood.trim().length >= 1
        const addrOk = deliveryAddress.trim().length >= 5
        const zoneOk = areas.length === 0 || !!selectedZoneId
        return nOk && addrOk && zoneOk
      }
      if (step === 2 && orderType === 'PICKUP') return true
      if (step === 3) return true
      return true
    }
    if (step === 1) return cartItems.length > 0
    if (step === 2 && orderType === 'DELIVERY') {
      const phoneOk = customerPhone.trim().length >= 10
      const nameOk = customerName.trim().length >= 2
      const nOk = deliveryNeighborhood.trim().length >= 1
      const addrOk = deliveryAddress.trim().length >= 5
      const zoneOk = areas.length === 0 || !!selectedZoneId
      return phoneOk && nameOk && nOk && addrOk && zoneOk
    }
    if (step === 2 && orderType === 'PICKUP') {
      return customerName.trim().length >= 2 && customerPhone.trim().length >= 10
    }
    if (step === 3) {
      return true
    }
    if (step === 4) return scheduleValid
    return true
  }, [
    step,
    orderType,
    deliveryNeighborhood,
    deliveryAddress,
    selectedZoneId,
    areas.length,
    customerName,
    customerPhone,
    scheduleValid,
    cartItems.length,
    isSalgateriaWholesaleCheckout,
  ])

  const canSubmit =
    cartItems.length > 0 &&
    total >= minOrder &&
    changeValid &&
    scheduleValid &&
    (!isSalgateriaPartyOrder || partyUnits >= festaMinQuantity) &&
    customerName.trim().length >= 2 &&
    customerPhone.trim().length >= 10 &&
    (orderType === 'PICKUP' ||
        (deliveryAddress.trim().length >= 5 &&
        deliveryNeighborhood.trim().length >= 1 &&
        (areas.length === 0 || !!selectedZoneId)))

  const neighborhoodSuggestions = useMemo(() => {
    const query = normalizeForMatch(deliveryNeighborhood)
    if (query.length < 2) return []
    const mergedNeighborhoods = Array.from(
      new Set([...registeredNeighborhoods, ...cityNeighborhoods].map((name) => name.trim()).filter(Boolean))
    )
    return mergedNeighborhoods
      .filter((name) => normalizeForMatch(name).includes(query))
      .filter((name) => normalizeForMatch(name) !== query)
      .slice(0, 8)
  }, [cityNeighborhoods, registeredNeighborhoods, deliveryNeighborhood])

  useEffect(() => {
    if (hasWholeCityAreas || registeredNeighborhoods.length === 0) {
      setNeighborhoodPickerOpen(false)
    }
  }, [hasWholeCityAreas, registeredNeighborhoods.length])

  const checkoutCities = useMemo(() => {
    const map = new Map<string, { city: string; state?: string; label: string }>()
    for (const a of areas) {
      if (!a.city?.trim()) continue
      const key = `${a.city}|${a.state || ''}`
      if (!map.has(key)) {
        map.set(key, {
          city: a.city.trim(),
          state: a.state?.trim(),
          label: a.state?.trim() ? `${a.city.trim()} - ${a.state.trim()}` : a.city.trim(),
        })
      }
    }
    return Array.from(map.values())
  }, [areas])

  const savedAddress = useMemo((): SavedAddress | null => {
    if (!deliveryAddress.trim() && !deliveryNeighborhood.trim()) return null
    return {
      id: 'primary',
      street: deliveryAddress.trim(),
      number: deliveryNumber.trim(),
      neighborhood: deliveryNeighborhood.trim(),
      city: deliveryCity.trim(),
      complement: deliveryComplement.trim() || undefined,
      nickname: addressNickname.trim() || undefined,
    }
  }, [deliveryAddress, deliveryNumber, deliveryNeighborhood, deliveryCity, deliveryComplement, addressNickname])

  useEffect(() => {
    if (savedAddress) setSelectedAddressId(savedAddress.id)
  }, [savedAddress])

  const deliveryTimeLabel = useMemo(() => {
    if (isSalgateriaPartyOrder || orderType !== 'DELIVERY') return null
    const zone = areas.find((a) => a.id === selectedZoneId)
    const minT = zone?.estimatedTime ?? tenant?.estimatedDeliveryMin ?? tenant?.defaultEstimatedDeliveryMinutes
    const maxT = tenant?.estimatedDeliveryMax ?? tenant?.defaultEstimatedDeliveryMinutes
    if (minT != null && maxT != null && minT !== maxT) return `${minT}-${maxT} min`
    if (minT != null) return `${minT} min`
    return null
  }, [isSalgateriaPartyOrder, orderType, areas, selectedZoneId, tenant])

  const zoneWarning = deliveryExcluded
    ? 'Este endereço está em uma região sem entrega. Escolha outro endereço ou retirada no local.'
    : areas.length > 0 && !selectedZoneId && deliveryNeighborhood.trim()
      ? 'Bairro não encontrado na área de entrega. Verifique o bairro ou entre em contato com a loja.'
      : null

  const persistCartItems = useCallback(
    (items: CartItem[]) => {
      setCartItems(items)
      if (tenant) {
        saveCheckoutCart(tenant.id, items, { discount: cartDiscount, couponCode: cartCouponCode })
      }
    },
    [tenant, cartDiscount, cartCouponCode]
  )

  const handleClearCart = () => {
    if (!window.confirm('Deseja limpar todos os itens da sacola?')) return
    persistCartItems([])
    setCartDiscount(0)
    setCartCouponCode(null)
  }

  const handleUpdateCartQuantity = (index: number, delta: number) => {
    const item = cartItems[index]
    if (!item) return
    const newQty = item.quantity + delta
    const next =
      newQty <= 0
        ? cartItems.filter((_, i) => i !== index)
        : cartItems.map((it, i) => (i === index ? { ...it, quantity: newQty } : it))

    if (isSalgateriaPartyOrder) {
      const flavorCheck = validateCartBulkFlavorLimits(next, { isSalgateria: true })
      if (!flavorCheck.ok) {
        toast({ title: 'Limite de sabores', description: flavorCheck.message, variant: 'destructive' })
        return
      }
    }

    persistCartItems(next)
  }

  const handleRemoveCartItem = (index: number) => {
    const next = cartItems.filter((_, i) => i !== index)
    if (isSalgateriaPartyOrder) {
      const flavorCheck = validateCartBulkFlavorLimits(next, { isSalgateria: true })
      if (!flavorCheck.ok) {
        toast({ title: 'Limite de sabores', description: flavorCheck.message, variant: 'destructive' })
        return
      }
    }
    persistCartItems(next)
  }

  const handleApplyCoupon = async (code: string) => {
    if (!tenant) return
    try {
      const res = await fetch(
        `/api/coupons/validate?code=${encodeURIComponent(code)}&orderTotal=${subtotal}&deliveryFee=${deliveryFee}&tenantId=${tenant.id}`
      )
      const data = await res.json()
      if (res.ok && data.valid && data.discount != null) {
        setCartCouponCode(code)
        setCartDiscount(data.discount)
        saveCheckoutCart(tenant.id, cartItems, { discount: data.discount, couponCode: code })
        toast({ title: 'Cupom aplicado!', description: `Desconto de ${formatCurrency(data.discount)}`, variant: 'success' })
      } else {
        setCartCouponCode(null)
        setCartDiscount(0)
        toast({ title: 'Cupom inválido', description: data.error || 'Tente outro cupom.', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erro ao validar cupom', variant: 'destructive' })
    }
  }

  const handleRemoveCoupon = () => {
    setCartCouponCode(null)
    setCartDiscount(0)
    if (tenant) saveCheckoutCart(tenant.id, cartItems, { discount: 0, couponCode: null })
  }

  const handleOpenAddAddress = () => {
    if (checkoutCities.length > 1) {
      setCityModalOpen(true)
      return
    }
    setAddressFormOpen(true)
  }

  const storeMapCenter = useMemo(() => {
    const lat = tenant?.storeLatitude
    const lng = tenant?.storeLongitude
    if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
      return { lat, lng }
    }
    return null
  }, [tenant?.storeLatitude, tenant?.storeLongitude])

  const customerMapPosition = useMemo(() => {
    if (deliveryLat != null && deliveryLng != null) {
      return { lat: deliveryLat, lng: deliveryLng }
    }
    return null
  }, [deliveryLat, deliveryLng])

  const handleMapResolved = useCallback(
    (
      data: {
        lat: number
        lng: number
        street: string
        number: string
        neighborhood: string
        city: string
      },
      options?: { updateStreet?: boolean }
    ) => {
      const coordEpsilon = 1e-5
      setDeliveryLat((prev) =>
        prev != null && Math.abs(prev - data.lat) < coordEpsilon ? prev : data.lat
      )
      setDeliveryLng((prev) =>
        prev != null && Math.abs(prev - data.lng) < coordEpsilon ? prev : data.lng
      )
      const shouldUpdateStreet = options?.updateStreet !== false
      if (shouldUpdateStreet && data.street) setDeliveryAddress(data.street)
      if (data.number) setDeliveryNumber(data.number)
      if (data.neighborhood) setDeliveryNeighborhood(data.neighborhood)
      if (data.city && storeCity && data.city.toLowerCase().includes(storeCity.toLowerCase().slice(0, 4))) {
        setDeliveryCity(storeCity)
      }
    },
    [storeCity]
  )

  const handleSaveAddress = () => {
    setAddressFormOpen(false)
    setSelectedAddressId('primary')
  }

  const handleStepNext = () => {
    if (!canGoNext) return
    if (isSalgateriaWholesaleCheckout) {
      if (step === 3 && paymentMethod === 'CASH') {
        setChangeModalOpen(true)
        return
      }
      setStep((s) => Math.min(3, s + 1))
      return
    }
    if (step === 3 && paymentMethod === 'CASH') {
      setChangeModalOpen(true)
      return
    }
    setStep((s) => Math.min(4, s + 1))
  }

  const handlePaymentMethodChange = (method: CheckoutPaymentMethod, cardMode?: CardCheckoutMode) => {
    setPaymentMethod(method)
    if (cardMode) setCardCheckoutMode(cardMode)
    else if (method === 'PIX') setCardCheckoutMode('online')
  }

  const lastOrderBlock =
    !loadingLastOrder && lastOrderSuggestion ? (
      <div className="rounded-2xl border border-blue-200 bg-blue-50/80 p-3 dark:border-blue-800 dark:bg-blue-900/20">
        <p className="text-sm font-semibold text-blue-800 dark:text-blue-300">Repetir último pedido</p>
        <p className="mt-1 text-xs text-blue-700 dark:text-blue-400">
          Pedido #{lastOrderSuggestion.orderNumber} · {lastOrderSuggestion.items.length} item(ns) ·{' '}
          {formatCurrency(lastOrderSuggestion.total)}
        </p>
        <button
          type="button"
          onClick={handleRepeatLastOrder}
          className="mt-2 rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
          style={{ backgroundColor: tenant?.buttonColor || '#3b82f6' }}
        >
          Usar último pedido
        </button>
      </div>
    ) : null

  const cashbackBlock =
    cashbackInfo?.enabled && step >= 2 ? (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3 dark:border-emerald-800 dark:bg-emerald-900/20">
        <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
          Cashback disponível: {formatCurrency(cashbackInfo.balance)}
        </p>
        {step === 3 && cashbackInfo.balance > 0 && (
          <label className="mt-2 flex items-start gap-2 text-xs text-emerald-800 dark:text-emerald-200">
            <input
              type="checkbox"
              checked={useCashback}
              onChange={(e) => setUseCashback(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded"
            />
            Usar cashback nesta compra (
            {formatCurrency(Math.min(cashbackInfo.balance, Math.max(0, subtotal + deliveryFee - cartDiscount)))})
          </label>
        )}
      </div>
    ) : null

  const loyaltyEligibleSubtotal = Math.max(0, subtotal - cartDiscount)
  const loyaltyStampOnDelivery =
    loyaltyInfo?.enabled &&
    loyaltyEligibleSubtotal >= (loyaltyInfo.minOrderValue || 0) &&
    !loyaltyInfo.hasRewardAvailable
  const loyaltyProgressAfterDelivery = loyaltyStampOnDelivery
    ? Math.min(loyaltyInfo!.requiredOrders, loyaltyInfo!.progressInCurrentCycle + 1)
    : loyaltyInfo?.progressInCurrentCycle ?? 0
  const loyaltyRemainingAfterDelivery = loyaltyStampOnDelivery
    ? Math.max(0, loyaltyInfo!.requiredOrders - loyaltyProgressAfterDelivery)
    : loyaltyInfo?.remainingOrders ?? 0

  const loyaltyBlock =
    loyaltyInfo?.enabled && step >= 2 ? (
      <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3 dark:border-amber-800 dark:bg-amber-900/20">
        <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">Programa fidelidade</p>
        <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
          {loyaltyInfo.hasRewardAvailable
            ? `Recompensa disponível: ${loyaltyInfo.reward}.`
            : `${loyaltyInfo.progressInCurrentCycle}/${loyaltyInfo.requiredOrders} carimbos. Faltam ${loyaltyInfo.remainingOrders} para: ${loyaltyInfo.reward}.`}
        </p>
        {loyaltyStampOnDelivery && (
          <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">
            Ao receber este pedido: +1 carimbo ({loyaltyProgressAfterDelivery}/{loyaltyInfo.requiredOrders}
            {loyaltyRemainingAfterDelivery > 0
              ? ` — faltam ${loyaltyRemainingAfterDelivery}`
              : ' — você completa o cartão!'}
            ).
          </p>
        )}
        {step === 3 && loyaltyInfo.hasRewardAvailable && (
          <>
            {loyaltyInfo.rewardType === 'PRODUCT' && loyaltyProductMissing && (
              <p className="mt-2 text-xs text-amber-900 dark:text-amber-200">
                Adicione &quot;{loyaltyInfo.rewardProductName || loyaltyInfo.reward}&quot; ao carrinho
                para resgatar.
              </p>
            )}
            <label className="mt-2 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
              <input
                type="checkbox"
                checked={useLoyaltyReward}
                onChange={(e) => setUseLoyaltyReward(e.target.checked)}
                disabled={Boolean(loyaltyProductMissing)}
                className="mt-0.5 h-4 w-4 rounded"
              />
              Resgatar recompensa neste pedido ({loyaltyInfo.reward}
              {loyaltyDiscount > 0 ? ` — ${formatCurrency(loyaltyDiscount)}` : ''})
            </label>
          </>
        )}
      </div>
    ) : null

  const handleSubmit = async () => {
    if (!canSubmit || !tenant || submitting) return

    if (tenant.businessType === 'SALGATERIA') {
      const flavorCheck = validateCartBulkFlavorLimits(cartItems, { isSalgateria: true })
      if (!flavorCheck.ok) {
        toast({ title: 'Limite de sabores', description: flavorCheck.message, variant: 'destructive' })
        return
      }
    }

    setSubmitting(true)
    try {
      const items = cartItems.map((i, index) => ({
        productId: i.productId,
        quantity: i.quantity,
        unitPrice:
          i.pizzaMultiFlavor?.unitPrice != null && i.pizzaMultiFlavor.slotCount > 1
            ? i.pizzaMultiFlavor.unitPrice
            : calcItemTotal(i, cartItems, index) / Math.max(1, i.quantity),
        totalPrice: calcItemTotal(i, cartItems, index),
        variants: (i.variants || []).map((v) => ({
          variantId: v.id || (v as { variantId?: string }).variantId,
          name: v.name,
          price: v.price ?? 0,
        })),
        extras: (i.extras || []).map((e) => ({ extraId: e.id || e.name, name: e.name, price: e.price })),
        notes: i.notes,
        ...(i.pizzaMultiFlavor?.slotCount != null &&
          i.pizzaMultiFlavor.slotCount > 1 && {
            lineDisplayName: i.productName,
          }),
        ...(i.bulkPricingMeta?.groupId && {
          bulkPricingMeta: i.bulkPricingMeta,
        }),
      }))
      const waParamForOrder = searchParams.get('wa')
      const result = await createOrder({
        tenantId: tenant.id,
        type: orderType,
        paymentMethod,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        commercialType: isSalgateriaPartyOrder ? 'PARTY_PREORDER' : 'RETAIL',
        partialPaymentEnabled,
        ...(typeof waParamForOrder === 'string' &&
        waParamForOrder.replace(/\D/g, '').length >= 10 && {
          sourceWhatsAppContactId: waParamForOrder,
        }),
        notes: notes.trim() || undefined,
        couponCode: cartCouponCode || undefined,
        ...(paymentMethod === 'CASH' && {
          needsChange,
          changeFor: needsChange ? changeFor : undefined,
        }),
        ...((paymentMethod === 'CREDIT_CARD' || paymentMethod === 'DEBIT_CARD') && {
          cardCheckoutMode,
        }),
        ...(showScheduleOption &&
          isScheduled &&
          scheduledForDateTime && {
          scheduledFor: scheduledForDateTime.toISOString(),
        }),
        ...(searchParams.get('aiCartToken') && {
          aiCartToken: searchParams.get('aiCartToken') || undefined,
        }),
        ...(cashbackDiscount > 0 && {
          cashbackRedeemAmount: cashbackDiscount,
        }),
        ...(useLoyaltyReward && {
          redeemLoyaltyReward: true,
        }),
        items,
        ...(orderType === 'DELIVERY' && {
          deliveryAddress: deliveryAddress.trim() + (deliveryNumber.trim() ? `, ${deliveryNumber.trim()}` : ''),
          deliveryCity: deliveryCity.trim() || undefined,
          deliveryNeighborhood: deliveryNeighborhood.trim() || undefined,
          deliveryZoneId: selectedZoneId || undefined,
          deliveryFee,
          ...(deliveryLat != null &&
            deliveryLng != null && {
              deliveryLatitude: deliveryLat,
              deliveryLongitude: deliveryLng,
            }),
        }),
      })
      if (result && 'error' in result) {
        if (/link de checkout já foi utilizado/i.test(String(result.error || ''))) {
          setAiCartTokenUsed(searchParams.get('aiCartToken') || null)
        }
        toast({ title: 'Erro ao finalizar pedido', description: result.error, variant: 'destructive' })
        setSubmitting(false)
        return
      }
      const orderId = result?.data?.id
      const isOnlineCardPayment =
        (paymentMethod === 'CREDIT_CARD' || paymentMethod === 'DEBIT_CARD') && cardCheckoutMode === 'online'
      const isOnlinePayment = paymentMethod === 'PIX' || isOnlineCardPayment

      if (orderId && isOnlinePayment) {
        const intentRes = await fetch('/api/payment/create-intent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId,
            paymentMethod,
            cardCheckoutMode,
          }),
        })
        const intentData = await intentRes.json().catch(() => ({}))
        if (!intentRes.ok || !intentData?.paymentIntent) {
          toast({
            title: 'Pedido criado em análise',
            description:
              intentData?.error ||
              'Não foi possível abrir o pagamento automaticamente. Acompanhe em Meus Pedidos.',
            variant: 'destructive',
          })
        } else {
          const cartKey = CART_KEY_PREFIX + tenant.id
          if (typeof window !== 'undefined') {
            localStorage.removeItem(cartKey)
            localStorage.setItem(customerPhoneStorageKey(slug), customerPhone.trim())
            localStorage.setItem(customerNameStorageKey(slug), customerName.trim())
          }
          if (paymentMethod === 'PIX' && intentData.paymentIntent.type === 'PIX') {
            if (!intentData.paymentIntent.qrCode || !intentData.paymentIntent.qrCodeBase64) {
              toast({
                title: 'Pedido criado em análise',
                description: 'Não foi possível carregar o QR Code PIX. Acompanhe em Meus Pedidos.',
                variant: 'destructive',
              })
            } else {
              setPixPaymentData({
                qrCode: intentData.paymentIntent.qrCode,
                qrCodeBase64: intentData.paymentIntent.qrCodeBase64,
                ticketUrl: intentData.paymentIntent.ticketUrl || null,
              })
              setPixModalOpen(true)
              toast({
                title: 'Pedido em análise',
                description: 'Use o QR Code PIX para concluir o pagamento.',
                variant: 'success',
              })
              setSubmitting(false)
              return
            }
          }
          if (isOnlineCardPayment && intentData.paymentIntent.type === 'CARD') {
            setCardOrderId(orderId)
            setCardPublicKey(String(intentData.paymentIntent.publicKey || ''))
            setCardModalOpen(true)
            toast({
              title: 'Continue com o pagamento',
              description: 'Preencha os dados do cartão para concluir.',
              variant: 'default',
            })
            setSubmitting(false)
            return
          }
        }
      }

      const cartKey = CART_KEY_PREFIX + tenant.id
      if (typeof window !== 'undefined') {
        localStorage.removeItem(cartKey)
        localStorage.setItem(customerPhoneStorageKey(slug), customerPhone.trim())
        localStorage.setItem(customerNameStorageKey(slug), customerName.trim())
      }
      toast({ title: 'Pedido realizado!', description: 'Em breve você receberá a confirmação.', variant: 'success' })
      router.push(`/${slug}/meus-pedidos`)
    } catch {
      toast({ title: 'Erro ao finalizar pedido', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  const handleChangeModalContinue = () => {
    setChangeModalOpen(false)
    if (isSalgateriaWholesaleCheckout) {
      void handleSubmit()
      return
    }
    setStep(4)
  }

  const menuTheme = resolvePublicMenuTheme(tenant)

  if (loading || !tenant) {
    const loadingTheme = resolvePublicMenuTheme(null)
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: loadingTheme.pageBg }}>
        <div className="animate-spin rounded-full h-12 w-12 border-b-2" style={{ borderColor: loadingTheme.accentColor }} />
      </div>
    )
  }

  if (!cartItems.length) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4" style={publicMenuThemePageStyle(menuTheme)}>
        <div
          className="rounded-3xl shadow-xl p-8 max-w-md w-full text-center"
          style={{ backgroundColor: menuTheme.cardBg, border: `1px solid ${menuTheme.cardBorder}` }}
        >
          <ShoppingCart className="h-16 w-16 mx-auto mb-4" style={{ color: menuTheme.textMuted }} />
          <h1 className="text-xl font-bold mb-2" style={{ color: menuTheme.textPrimary }}>Carrinho vazio</h1>
          <p className="mb-6" style={{ color: menuTheme.textSecondary }}>Adicione itens ao carrinho no cardápio para finalizar.</p>
          <Link
            href={`/${slug}`}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[48px] text-white rounded-2xl font-semibold transition-opacity hover:opacity-90 whitespace-nowrap"
            style={{ backgroundColor: menuTheme.accentColor }}
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            Voltar ao cardápio
          </Link>
        </div>
      </div>
    )
  }

  if (aiCartTokenUsed) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4" style={publicMenuThemePageStyle(menuTheme)}>
        <div
          className="rounded-3xl shadow-xl p-8 max-w-md w-full text-center"
          style={{ backgroundColor: menuTheme.cardBg, border: `1px solid ${menuTheme.cardBorder}` }}
        >
          <h1 className="text-xl font-bold mb-2" style={{ color: menuTheme.textPrimary }}>Link já utilizado</h1>
          <p className="mb-6" style={{ color: menuTheme.textSecondary }}>
            Esse checkout já foi concluído. Peça um novo link no WhatsApp para gerar outro carrinho.
          </p>
          <Link
            href={`/${slug}`}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[48px] text-white rounded-2xl font-semibold transition-opacity hover:opacity-90 whitespace-nowrap"
            style={{ backgroundColor: menuTheme.accentColor }}
          >
            Voltar ao cardápio
          </Link>
        </div>
      </div>
    )
  }

  const CheckoutView = isSalgateriaWholesaleCheckout ? CheckoutPartyBrendiView : CheckoutBrendiView

  return (
    <CheckoutView
      slug={slug}
      step={step}
      theme={menuTheme}
      cartItems={cartItems}
      subtotal={subtotal}
      deliveryFee={deliveryFee}
      deliveryFeeWaived={deliveryFeeResolved.waived}
      zoneDeliveryFee={zoneDeliveryFee}
      cartDiscount={cartDiscount}
      cartCouponCode={cartCouponCode}
      total={total}
      partialPaymentEnabled={partialPaymentEnabled}
      upfrontAmount={upfrontAmount}
      remainingAmount={remainingAmount}
      orderType={orderType}
      customerName={customerName}
      customerPhone={customerPhone}
      deliveryAddress={deliveryAddress}
      deliveryNumber={deliveryNumber}
      deliveryCity={deliveryCity}
      deliveryNeighborhood={deliveryNeighborhood}
      deliveryComplement={deliveryComplement}
      deliveryReference={deliveryReference}
      addressNickname={addressNickname}
      paymentMethod={paymentMethod}
      cardCheckoutMode={cardCheckoutMode}
      needsChange={needsChange}
      changeForInput={changeForInput}
      notes={notes}
      isScheduled={isScheduled}
      scheduledDate={scheduledDate}
      scheduledTime={scheduledTime}
      showScheduleOption={showScheduleOption}
      checkoutAddressMapEnabled={checkoutAddressMapEnabled}
      scheduleValid={scheduleValid}
      minOrder={minOrder}
      canGoNext={canGoNext}
      canSubmit={canSubmit}
      submitting={submitting}
      allowCardOnline={allowCardOnline}
      allowCardTerminal={allowCardTerminal}
      savedAddress={savedAddress}
      selectedAddressId={selectedAddressId}
      deliveryTimeLabel={deliveryTimeLabel}
      neighborhoodSuggestions={neighborhoodSuggestions}
      loadingNeighborhoods={loadingNeighborhoods}
      zoneWarning={zoneWarning}
      cities={checkoutCities}
      addressFormOpen={addressFormOpen}
      cityModalOpen={cityModalOpen}
      changeModalOpen={changeModalOpen}
      businessType={tenant.businessType}
      isSalgateriaPartyOrder={isSalgateriaPartyOrder}
      partyUnits={partyUnits}
      festaMinQuantity={festaMinQuantity}
      partyMinLeadMinutes={partyMinLeadMinutes}
      cashbackDiscount={cashbackDiscount}
      loyaltyDiscount={loyaltyDiscount}
      cashbackBlock={cashbackBlock}
      loyaltyBlock={loyaltyBlock}
      lastOrderBlock={lastOrderBlock}
      pixModalOpen={pixModalOpen}
      pixPaymentData={pixPaymentData}
      cardModalOpen={cardModalOpen}
      cardOrderId={cardOrderId}
      cardPublicKey={cardPublicKey}
      onStepBack={() => setStep((s) => Math.max(1, s - 1))}
      onStepNext={handleStepNext}
      onSubmit={handleSubmit}
      onClearCart={handleClearCart}
      onUpdateCartQuantity={handleUpdateCartQuantity}
      onRemoveCartItem={handleRemoveCartItem}
      onApplyCoupon={handleApplyCoupon}
      onRemoveCoupon={handleRemoveCoupon}
      onOrderTypeChange={setOrderType}
      onCustomerNameChange={setCustomerName}
      onCustomerPhoneChange={setCustomerPhone}
      onCustomerPhoneBlur={() => {
        fetchCustomerByPhone(customerPhone)
        fetchLastOrderByPhone(customerPhone)
        fetchCashbackByPhone(customerPhone)
        fetchLoyaltyByPhone(customerPhone)
      }}
      onSelectAddress={setSelectedAddressId}
      onOpenAddAddress={handleOpenAddAddress}
      onOpenEditAddress={() => setAddressFormOpen(true)}
      onCloseAddressForm={() => setAddressFormOpen(false)}
      mapCenter={storeMapCenter}
      mapPosition={customerMapPosition}
      onMapResolved={handleMapResolved}
      onSaveAddress={handleSaveAddress}
      onStreetChange={setDeliveryAddress}
      onNumberChange={setDeliveryNumber}
      onComplementChange={setDeliveryComplement}
      onNeighborhoodChange={setDeliveryNeighborhood}
      onReferenceChange={setDeliveryReference}
      onNicknameChange={setAddressNickname}
      onDefaultAddressChange={setAddressIsDefault}
      addressIsDefault={addressIsDefault}
      onOpenCityModal={() => setCityModalOpen(true)}
      onCloseCityModal={() => setCityModalOpen(false)}
      onSelectCity={(city, state) => {
        setDeliveryCity(city)
        if (state) {
          /* state stored on areas only */
        }
        setAddressFormOpen(true)
      }}
      onPaymentMethodChange={handlePaymentMethodChange}
      onNeedsChangeChange={setNeedsChange}
      onChangeForChange={setChangeForInput}
      onCloseChangeModal={() => setChangeModalOpen(false)}
      onChangeModalContinue={handleChangeModalContinue}
      onNotesChange={setNotes}
      onScheduledChange={(value) => setIsScheduled(isSalgateriaPartyOrder ? true : value)}
      onScheduledDateChange={setScheduledDate}
      onScheduledTimeChange={setScheduledTime}
      onClosePixModal={() => {
        setPixModalOpen(false)
        router.push(`/${slug}/meus-pedidos`)
      }}
      onCopyPix={async () => {
        if (pixPaymentData?.qrCode) {
          await navigator.clipboard.writeText(pixPaymentData.qrCode)
          toast({ title: 'Código PIX copiado!', variant: 'success' })
        }
      }}
      onCloseCardModal={() => {
        setCardModalOpen(false)
        router.push(`/${slug}/meus-pedidos`)
      }}
      onCardPaid={() => {
        setCardModalOpen(false)
        toast({
          title: 'Pagamento aprovado!',
          description: 'Seu pedido foi confirmado com sucesso.',
          variant: 'success',
        })
        router.push(`/${slug}/meus-pedidos`)
      }}
    />
  )
}
