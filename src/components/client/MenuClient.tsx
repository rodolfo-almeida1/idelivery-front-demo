'use client'

import Image from 'next/image'
import { useMemo, useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react'
import { useRouter } from 'next/navigation'
import {
  customerNameStorageKey,
  customerPhoneStorageKey,
  salgateriaOrderModeKey,
  sessionWaKey,
  type SalgateriaOrderMode,
} from '@/lib/constants/customer-storage'
import { extractWaFromWindow, formatBrazilPhoneForInput, normalizeDigits } from '@/lib/utils/brazil-phone'
import {
  DEFAULT_SALGATERIA_CONTACT_WINDOWS,
  isSalgateriaContactWindowActive,
  normalizeSalgateriaContactAction,
  parseSalgateriaContactWindows,
  salgateriaTelHref,
  salgateriaWhatsAppHref,
} from '@/lib/salgateria/contact-windows'
import { useCart } from '@/hooks/useCart'
import { formatCurrency } from '@/lib/utils/format'
import { resolveProductBasePrice } from '@/lib/menu/menu-product-price-display'
import { Cart } from './Cart'
import {
  Phone,
  MessageCircle,
  ShoppingCart,
  Loader2,
  Clock,
  MapPin,
  Gift,
  Package,
  Search,
  X,
  Home,
  Share2,
  Star,
  User,
  ChevronLeft,
  Minus,
  Plus,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { OperatingHoursStatus } from './OperatingHoursStatus'
import { ProductReviews } from './ProductReviews'
import { LoyaltyPoints } from './LoyaltyPoints'
import { CustomerPromosPanel } from './CustomerPromosPanel'
import { toast } from '@/hooks/useToast'
import { PizzaMenuWizard } from '@/components/client/PizzaMenuWizard'
import { ComplementOptionRowImage } from '@/components/client/ComplementOptionRowImage'
import { PizzaBrendiCustomizer } from '@/components/client/PizzaBrendiCustomizer'
import { PizzaFlavorCountModal } from '@/components/client/PizzaFlavorCountModal'
import { PublicMenuFloatingCartBar } from '@/components/client/PublicMenuFloatingCartBar'
import {
  PublicMenuBrendiCategoryTitle,
  PublicMenuBrendiMenuSurface,
  PublicMenuBrendiProductList,
  PublicMenuBrendiPromoCarousel,
  PublicMenuBrendiPromoCard,
  PublicMenuBrendiSection,
  isPromoMenuTag,
  PublicMenuBrendiRow,
  PublicMenuBrendiThemeProvider,
} from '@/components/client/PublicMenuBrendiRow'
import { PublicMenuBrendiHeader } from '@/components/client/PublicMenuBrendiHeader'
import { SalgateriaFestaBuilderModal } from '@/components/client/SalgateriaFestaBuilderModal'
import { PublicMenuWelcomePopup } from '@/components/client/PublicMenuWelcomePopup'
import { parseMenuWelcomePopupSettings } from '@/lib/menu/menu-welcome-popup'
import { ProductGalleryCarousel } from '@/components/client/ProductGalleryCarousel'
import {
  buildPizzaSizeMenuItems,
  findVariantIdForSize,
  isPizzaPublicCategory,
  needsPizzaFlavorCountModal,
  type PizzaSizeMenuItem,
} from '@/lib/menu/pizza-public-menu'
import {
  formatMenuProductCardPriceLabel,
  getMenuProductCardPrice,
} from '@/lib/menu/menu-product-price-display'
import {
  computePizzaMultiUnitPrice,
  flavorDisplayPriceAtVariantName,
  flavorUnitPriceAtVariantName,
  formatPizzaKitchenNote,
  formatPizzaMultiProductName,
  normalizePizzaPricingMode,
} from '@/lib/menu/pizza-multi-flavor'
import {
  getCatalogCompareListPrice,
  hasActiveCatalogDiscount,
} from '@/lib/menu/product-catalog-discount'
import {
  computePizzaCategoryMixSurcharge,
  formatMixSurchargeRulesHint,
  parsePizzaCategoryMixSurchargeRules,
} from '@/lib/menu/pizza-category-mix-surcharge'
import { getObservationsPlaceholder } from '@/lib/constants/business-type-copy'
import { cn } from '@/lib/utils'
import {
  getProductOptionGroups,
  mergeCategoryDefaultGroups,
  normalizeOptionGroupKey,
} from '@/lib/menu/normalize-option-groups'
import { filterCategoryDefaultsForPizzaSize } from '@/lib/menu/pizza-complement-assignments'
import {
  countSelectedUnitsInGroup,
  getGroupSelectionMaxCap,
  wouldExceedGroupMaxCap,
  tieredPriceForSelectionCount,
} from '@/lib/menu/complement-pricing'
import {
  parseQuantityFlavorLimitTiers,
  parseQuantityUnitPriceTiers,
  resolveUnitPriceForQuantity,
} from '@/lib/menu/bulk-quantity-pricing'
import {
  categorySupportsFestaBuilder,
  resolveSalgateriaFestaMinQuantity,
  resolveSalgateriaFestaQuantityStep,
  resolveBulkGroupForVariant,
  isValidBulkPartyQuantity,
  snapBulkPartyQuantity,
  type FestaBulkGroup,
} from '@/lib/menu/salgateria-festa-utils'
import { isPizzaSizeVariant } from '@/lib/menu/product-variant-groups'

/** Nomes de variação (tamanho) da pizza âncora, normalizados para cruzar com outros sabores. */
function pizzaAnchorVariantNameSet(anchor: { variants?: Array<{ name: string }> }): Set<string> {
  return new Set(
    (anchor.variants ?? [])
      .map((v) => String(v.name ?? '').trim().toLowerCase())
      .filter(Boolean)
  )
}

/** Outro sabor pode ser precificado no mesmo tamanho que a pizza aberta? */
function productCompatibleAsPizzaFlavorSlot(
  anchor: { id: string; variants?: Array<{ name: string }> },
  flavor: { id: string; isBuildYourOwn?: boolean; variants?: Array<{ name: string }> },
  /** Se definido (tamanho já escolhido), o sabor precisa ter essa variação. */
  requiredVariantName: string | null
): boolean {
  if (flavor.isBuildYourOwn || flavor.id === anchor.id) return false
  const req = requiredVariantName?.trim().toLowerCase()
  if (req) {
    return (flavor.variants ?? []).some((v) => String(v.name ?? '').trim().toLowerCase() === req)
  }
  const names = pizzaAnchorVariantNameSet(anchor)
  if (names.size === 0) return true
  return (flavor.variants ?? []).some((v) => names.has(String(v.name ?? '').trim().toLowerCase()))
}

interface MenuClientProps {
  tenant: {
    id: string
    name: string
    slug: string
    logo?: string | null
    primaryColor?: string | null
    secondaryColor?: string | null
    minOrderValue?: number | null
    menuBackgroundImage?: string | null
    menuTheme?: string | null
    menuHeaderStyle?: string | null
    menuHeaderBackgroundImage?: string | null
    menuHeaderBackgroundImageMobile?: string | null
    menuHeaderShowStoreName?: boolean | null
    buttonColor?: string | null
    businessType?: string | null
    defaultEstimatedDeliveryMinutes?: number | null
    defaultEstimatedPickupMinutes?: number | null
    loyaltyProgram?: { pointsPerReal: number } | null
    estimatedDeliveryMin?: number | null
    estimatedDeliveryMax?: number | null
    estimatedPickupMinutes?: number | null
    locationLabel?: string | null
    pizzaCategoryMixSurchargeRules?: unknown
    /** Ocultar R$ 0,00 na listagem quando o preço está no tamanho */
    menuHideZeroPrices?: boolean | null
    /** false = cardápio em lista só texto (sem fotos / sem ícone de “sem foto”) */
    menuShowProductImages?: boolean | null
    /** Pop-up de ofertas ao abrir o cardápio */
    menuWelcomePopupSettings?: unknown
    salgateriaPartyOrderingEnabled?: boolean | null
    salgateriaRetailLabel?: string | null
    salgateriaPartyLabel?: string | null
    salgateriaChoiceTitle?: string | null
    salgateriaChoiceSubtitle?: string | null
    salgateriaRetailDescription?: string | null
    salgateriaPartyDescription?: string | null
    salgateriaRetailImage?: string | null
    salgateriaPartyImage?: string | null
    salgateriaPartyMinUnits?: number | null
    salgateriaFestaMinQuantity?: number | null
    salgateriaFestaQuantityStep?: number | null
    salgateriaWholesaleWizardEnabled?: boolean | null
    salgateriaPartyPartialPaymentEnabled?: boolean | null
    salgateriaContactCardEnabled?: boolean | null
    salgateriaContactPhone?: string | null
    salgateriaContactLabel?: string | null
    salgateriaContactDescription?: string | null
    salgateriaContactAction?: string | null
    salgateriaContactWindows?: unknown
  }
  operatingHours?: Array<{
    dayOfWeek: string
    isOpen: boolean
    deliveryEnabled?: boolean
    pickupEnabled?: boolean
    openTime?: string | null
    closeTime?: string | null
  }>
  operatingStatus?: {
    isOpen: boolean
    isDeliveryOpen?: boolean
    isPickupOpen?: boolean
    message?: string
    serviceModeMessage?: string
    nextOpenTime?: string
    openTime?: string
    closeTime?: string
  }
  categories: Array<{
    id: string
    name: string
    description?: string | null
    menuTemplateKey?: string | null
    defaultOptionGroups?: unknown
    pizzaMultiFlavorEnabled?: boolean
    pizzaMultiFlavorMaxSlots?: number
    pizzaMultiFlavorPricingMode?: string | null
    pizzaMultiFlavorRestrictToSameCategory?: boolean
    salesChannel?: string | null
    products: Array<{
      id: string
      name: string
      description?: string | null
      image?: string | null
      price: number
      comparePrice?: number | null
      discountPercent?: number | null
      catalogDiscountType?: string | null
      discountFixedAmount?: number | null
      tags?: string[]
      galleryImages?: string[]
      servesUpTo?: string | null
      portionLabel?: string | null
      isFeatured?: boolean
      salesChannel?: string | null
      partyUnitCount?: number | null
      availabilityUnavailable?: boolean
      isBuildYourOwn?: boolean
      autoScrollGroups?: boolean
      buildYourOwnRecheiosLabel?: string | null
      buildYourOwnBasePrice?: number | null
      buildYourOwnMinRecheios?: number | null
      buildYourOwnMaxRecheiosIncluded?: number | null
      buildYourOwnPricePerExtraRecheio?: number | null
      buildYourOwnMaxExtrasIncluded?: number | null
      buildYourOwnPricePerExtraAdicional?: number | null
      buildYourOwnCustomGroups?: unknown
      variants: Array<{
        id: string
        name: string
        price: number
        variantGroup?: string | null
        bulkPricingGroupId?: string | null
        bulkPricingGroup?: {
          id: string
          mixFlavors: boolean
          quantityPriceTiers: unknown
          quantityFlavorLimits?: unknown
        } | null
      }>
      extras: Array<{
        id: string
        name: string
        price: number
        kind?: string | null
        groupKey?: string | null
        isOutOfStock?: boolean
        maxQuantity?: number | null
        chargeEvenIfIncluded?: boolean
      }>
      averageRating?: number
      totalReviews?: number
    }>
  }>
  isPaused?: boolean
  /** Produtos em campanhas Promotion vigentes — selo no cardápio */
  campaignPromotionProductIds?: string[]
  bulkPricingGroups?: Array<{
    id: string
    name?: string | null
    mixFlavors: boolean
    quantityPriceTiers: unknown
    quantityFlavorLimits?: unknown
  }>
}

type MenuProduct = MenuClientProps['categories'][0]['products'][0]
type MenuCategory = MenuClientProps['categories'][0]

function normalizeSalesChannel(value?: string | null): 'BOTH' | SalgateriaOrderMode {
  return value === 'RETAIL' || value === 'PARTY_PREORDER' ? value : 'BOTH'
}

function itemMatchesSalgateriaMode(
  item: { salesChannel?: string | null },
  mode: SalgateriaOrderMode | null
): boolean {
  if (!mode) return true
  const channel = normalizeSalesChannel(item.salesChannel)
  return channel === 'BOTH' || channel === mode
}

function formatCompactBulkHint(tiers: Array<{ minQuantity: number; unitPrice: number }>): string {
  if (!tiers.length) return ''
  if (tiers.length === 1) return `${formatCurrency(tiers[0].unitPrice)}/un`
  const first = tiers[0]
  const next = tiers[1]
  const nextStart = Math.max(first.minQuantity, next.minQuantity - 1)
  return `${formatCurrency(first.unitPrice)}/un (${first.minQuantity}-${nextStart}) · ${formatCurrency(next.unitPrice)}/un (${next.minQuantity}+)`
}

function formatCompactFlavorHint(tiers: Array<{ minQuantity: number; maxFlavors: number }>): string {
  if (!tiers.length) return ''
  const important = tiers.slice(0, 4)
  return important
    .map((t) => `${t.minQuantity}+ = ${t.maxFlavors} sabor${t.maxFlavors > 1 ? 'es' : ''}`)
    .join(' · ')
}

function SalgateriaChoiceCard({
  onClick,
  image,
  icon,
  accentClass,
  title,
  description,
}: {
  onClick: () => void
  image?: string | null
  icon: ReactNode
  accentClass: string
  title: string
  description: string
}) {
  const hasImage = Boolean(image && image.trim())
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative overflow-hidden rounded-2xl border border-gray-200 p-4 text-left transition dark:border-gray-700 ${
        hasImage ? 'min-h-[120px] text-white' : accentClass
      }`}
    >
      {hasImage ? (
        <>
          <span
            aria-hidden
            className="absolute inset-0 bg-cover bg-center transition-transform duration-300 group-hover:scale-105"
            style={{ backgroundImage: `url(${image})` }}
          />
          <span aria-hidden className="absolute inset-0 bg-black/70 transition-colors group-hover:bg-black/60" />
          <span
            aria-hidden
            className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/55 to-black/40"
          />
        </>
      ) : null}
      <div className={`relative flex items-start gap-3 ${hasImage ? '[text-shadow:_0_1px_4px_rgb(0_0_0_/_80%)]' : ''}`}>
        {icon}
        <div>
          <p className={`font-bold ${hasImage ? 'text-white' : 'text-gray-900 dark:text-white'}`}>
            {title}
          </p>
          <p className={`mt-1 text-sm ${hasImage ? 'text-white/95' : 'text-gray-500 dark:text-gray-400'}`}>
            {description}
          </p>
        </div>
      </div>
    </button>
  )
}

type BuildGroupConfig = {
  key: string
  name: string
  minRequired?: number | null
  maxIncluded?: number | null
  pricePerExtra?: number | null
  order?: number
  selectionType?: 'CHECKBOX' | 'RADIO' | 'QUANTITY'
  maxAllowed?: number | null
  includedCount?: number | null
  allowExtra?: boolean
  maxExtraCount?: number | null
  extraUnitPrice?: number | null
  autoAdvance?: boolean
  showPriceOnlyAfterIncluded?: boolean
  pricingMode?: 'PER_ITEM' | 'TIERED'
  priceTiers?: Array<{ count: number; price: number }>
}

/** Uma opção por etapa (radio ou máx. 1) — sempre permite trocar a escolha. */
function isSingleChoiceGroup(group: BuildGroupConfig): boolean {
  if (group.selectionType === 'RADIO') return true
  const maxInc = group.maxIncluded != null && group.maxIncluded > 0 ? Number(group.maxIncluded) : null
  const maxAll = group.maxAllowed != null && group.maxAllowed > 0 ? Number(group.maxAllowed) : null
  return maxInc === 1 || maxAll === 1
}

function parseBuildGroupsFromProduct(product: MenuProduct | null | undefined): BuildGroupConfig[] {
  if (!product) return []
  return getProductOptionGroups(product).map((g) => ({
    key: g.key,
    name: g.name,
    minRequired: g.minRequired,
    maxIncluded: g.maxIncluded ?? g.includedCount,
    pricePerExtra: g.pricePerExtra ?? g.extraUnitPrice,
    order: g.order,
    selectionType: g.selectionType,
    maxAllowed: g.maxAllowed,
    includedCount: g.includedCount,
    allowExtra: g.allowExtra,
    maxExtraCount: g.maxExtraCount,
    extraUnitPrice: g.extraUnitPrice,
    autoAdvance: g.autoAdvance,
    showPriceOnlyAfterIncluded: g.showPriceOnlyAfterIncluded,
    pricingMode: g.pricingMode,
    priceTiers: g.priceTiers,
  }))
}

function countSelectedInCustomGroup(
  group: BuildGroupConfig,
  items: Array<{ id: string; quantity?: number }>,
  isExtraSelected: (id: string) => boolean,
  selectedExtraQty: Record<string, number>
): number {
  if (group.selectionType === 'QUANTITY') {
    return items.reduce((sum, it) => sum + Math.max(0, selectedExtraQty[it.id] ?? 0), 0)
  }
  return items.filter((it) => isExtraSelected(it.id)).length
}

function priceCustomGroupForCart(
  group: BuildGroupConfig,
  items: Array<{
    id: string
    name: string
    price: number
    quantity?: number
    chargeEvenIfIncluded?: boolean
    extraGroupLabel?: string | null
  }>,
  applyIncludedRules: boolean
): Array<{ id: string; name: string; price: number; extraGroupLabel?: string | null }> {
  if (group.pricingMode === 'TIERED' && group.priceTiers && group.priceTiers.length > 0) {
    const selectedCount = items.reduce(
      (sum, it) => sum + Math.max(1, it.quantity ?? 1),
      0
    )
    const total = tieredPriceForSelectionCount(selectedCount, group.priceTiers)
    if (selectedCount <= 0) return []

    const expanded = items.flatMap((e) =>
      Array.from({ length: Math.max(1, e.quantity ?? 1) }, (_, i) => ({
        id: `${e.id}-${i}`,
        name: e.name,
        price: 0,
        chargeEvenIfIncluded: Boolean(e.chargeEvenIfIncluded),
        extraGroupLabel: group.name,
      }))
    )
    if (total > 0 && expanded.length > 0) {
      expanded[0] = { ...expanded[0], price: total }
    }
    return expanded
  }

  const expanded = items.flatMap((e) =>
    Array.from({ length: Math.max(1, e.quantity ?? 1) }, (_, i) => ({
      id: `${e.id}-${i}`,
      name: e.name,
      price: e.price || 0,
      chargeEvenIfIncluded: Boolean(e.chargeEvenIfIncluded),
      extraGroupLabel: e.extraGroupLabel?.trim() || group.name,
    }))
  )
  return applyGroupPricing(
    expanded,
    applyIncludedRules,
    group.maxIncluded,
    group.pricePerExtra
  )
}

function applyGroupPricing(
  rawExtras: Array<{
    id: string
    name: string
    price: number
    chargeEvenIfIncluded?: boolean
    extraGroupLabel?: string | null
  }>,
  applyIncludedRules: boolean,
  maxIncluded?: number | null,
  pricePerExtra?: number | null
) {
  if (!applyIncludedRules || maxIncluded == null || maxIncluded < 0) return rawExtras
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

/** Preço a exibir: mesma regra da lista e do modal (price > 0 tem prioridade sobre BYO base legado). */
function getDisplayPrice(product: MenuProduct): number {
  return resolveProductBasePrice(product)
}

/** Menor total (base + variação) entre produtos da categoria, para texto "a partir de". */
function getCategoryMinMenuUnitPrice(category: MenuClientProps['categories'][0]): number | null {
  let min = Infinity
  for (const p of category.products) {
    if (p.isBuildYourOwn) continue
    const base = getDisplayPrice(p)
    const variants = p.variants ?? []
    if (variants.length === 0) {
      if (base > 0 && base < min) min = base
      continue
    }
    for (const v of variants) {
      const total = base + Number(v.price || 0)
      if (total > 0 && total < min) min = total
    }
  }
  return min === Infinity ? null : min
}

export function MenuClient({
  tenant,
  categories,
  operatingHours,
  operatingStatus,
  isPaused = false,
  campaignPromotionProductIds = [],
  bulkPricingGroups = [],
}: MenuClientProps) {
  const router = useRouter()
  const hideZeroPricesOnMenu = tenant.menuHideZeroPrices !== false
  const showProductImagesOnMenu = tenant.menuShowProductImages !== false
  const [showCart, setShowCart] = useState(false)
  const [selectedProduct, setSelectedProduct] = useState<any>(null)
  const [pizzaSlotCount, setPizzaSlotCount] = useState(1)
  const [pizzaSlotFlavors, setPizzaSlotFlavors] = useState<Array<MenuProduct | null>>([])
  const [selectedVariants, setSelectedVariants] = useState<string[]>([])
  const [selectedExtras, setSelectedExtras] = useState<string[]>([])
  const [selectedExtraQty, setSelectedExtraQty] = useState<Record<string, number>>({})
  const [notes, setNotes] = useState('')
  const [selectedTag, setSelectedTag] = useState<string | null>(null)
  const [isAddingToCart, setIsAddingToCart] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [activeMenuSection, setActiveMenuSection] = useState<string>('')
  const [bottomNavActive, setBottomNavActive] = useState<'home' | 'menu' | 'promos' | 'cart'>('home')
  const [identityPromptFor, setIdentityPromptFor] = useState<'orders' | null>(null)
  const [promosPanelOpen, setPromosPanelOpen] = useState(false)
  const [identityName, setIdentityName] = useState('')
  const [identityPhone, setIdentityPhone] = useState('')
  const [identityError, setIdentityError] = useState('')
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const recheiosSectionRef = useRef<HTMLDivElement | null>(null)
  const adicionaisSectionRef = useRef<HTMLDivElement | null>(null)
  const customGroupSectionRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const variantsSectionRef = useRef<HTMLDivElement | null>(null)
  const footerSectionRef = useRef<HTMLDivElement | null>(null)
  const pizzaBuildSectionRef = useRef<HTMLDivElement | null>(null)
  const prevAllPizzaSlotsFilledRef = useRef(false)
  const prevPizzaSizeSelectedRef = useRef(false)
  const [pizzaFlavorCountOpen, setPizzaFlavorCountOpen] = useState(false)
  const [pizzaCustomizeSearch, setPizzaCustomizeSearch] = useState('')
  const [pizzaCustomizeQty, setPizzaCustomizeQty] = useState(1)
  const [regularModalQty, setRegularModalQty] = useState(1)
  const [bulkQtyDraft, setBulkQtyDraft] = useState('')
  const [festaBuilderCategory, setFestaBuilderCategory] = useState<MenuCategory | null>(null)
  const [pizzaPendingSize, setPizzaPendingSize] = useState<{
    category: MenuClientProps['categories'][number]
    size: PizzaSizeMenuItem
  } | null>(null)
  const [pizzaSizeEntry, setPizzaSizeEntry] = useState<{
    sizeName: string
    variantId: string
    maxFlavorSlots: number
    anchorProductId: string
  } | null>(null)

  const isSalgateria = tenant.businessType === 'SALGATERIA'
  const festaMinQty = resolveSalgateriaFestaMinQuantity(tenant.salgateriaFestaMinQuantity)
  const festaQtyStep = resolveSalgateriaFestaQuantityStep(tenant.salgateriaFestaQuantityStep)
  const salgateriaWizardEnabled = isSalgateria && tenant.salgateriaWholesaleWizardEnabled !== false
  const fallbackBulkGroups = useMemo<FestaBulkGroup[]>(
    () =>
      (isSalgateria ? bulkPricingGroups : []).map((g) => ({
        id: g.id,
        name: g.name,
        mixFlavors: g.mixFlavors,
        quantityPriceTiers: g.quantityPriceTiers,
        quantityFlavorLimits: g.quantityFlavorLimits,
      })) ?? [],
    [bulkPricingGroups, isSalgateria]
  )
  const resolveVariantBulkGroup = useCallback(
    (variant?: { name: string; bulkPricingGroupId?: string | null; bulkPricingGroup?: FestaBulkGroup | null } | null) =>
      variant ? resolveBulkGroupForVariant(variant, fallbackBulkGroups) : null,
    [fallbackBulkGroups]
  )
  const { cart, addItem, addItems, getItemCount, updateItem, removeItem, setDeliveryFee, applyCoupon, removeCoupon, clearCart } = useCart(
    tenant?.id,
    { isSalgateria }
  )
  const isClosed = operatingStatus ? !operatingStatus.isOpen : false
  const salgateriaModeEnabled = isSalgateria && tenant.salgateriaPartyOrderingEnabled !== false
  const [salgateriaOrderMode, setSalgateriaOrderMode] = useState<SalgateriaOrderMode | null>(
    salgateriaModeEnabled ? null : 'RETAIL'
  )
  const [salgateriaChoiceOpen, setSalgateriaChoiceOpen] = useState(false)
  /** Encomenda/atacado: permite montar e agendar mesmo com a loja fechada agora. */
  const allowPartyOrderWhileClosed = salgateriaModeEnabled && salgateriaOrderMode === 'PARTY_PREORDER'
  const orderingBlockedByClosedHours = isClosed && !allowPartyOrderWhileClosed
  const waCapturedRef = useRef(false)
  const prevSlugForWaRef = useRef(tenant.slug)

  useEffect(() => {
    if (!salgateriaModeEnabled) {
      setSalgateriaChoiceOpen(false)
      setSalgateriaOrderMode('RETAIL')
      return
    }
    setSalgateriaOrderMode(null)
    const t = window.setTimeout(() => setSalgateriaChoiceOpen(true), 250)
    return () => window.clearTimeout(t)
  }, [salgateriaModeEnabled, tenant.slug])

  const chooseSalgateriaMode = useCallback(
    (mode: SalgateriaOrderMode) => {
      setSalgateriaOrderMode(mode)
      setSalgateriaChoiceOpen(false)
      setSelectedTag(null)
      try {
        localStorage.setItem(salgateriaOrderModeKey(tenant.slug), mode)
      } catch {
        /* ignore */
      }
    },
    [tenant.slug]
  )

  const salgateriaContactPhone = String(tenant.salgateriaContactPhone || '').trim()
  const salgateriaContactAction = normalizeSalgateriaContactAction(tenant.salgateriaContactAction)
  const showSalgateriaContactCard =
    salgateriaModeEnabled &&
    tenant.salgateriaContactCardEnabled === true &&
    normalizeDigits(salgateriaContactPhone).length >= 10 &&
    isSalgateriaContactWindowActive(
      parseSalgateriaContactWindows(tenant.salgateriaContactWindows).length
        ? tenant.salgateriaContactWindows
        : DEFAULT_SALGATERIA_CONTACT_WINDOWS
    )

  const openSalgateriaContact = useCallback(
    (kind: 'WHATSAPP' | 'CALL') => {
      if (!salgateriaContactPhone) return
      const href =
        kind === 'CALL'
          ? salgateriaTelHref(salgateriaContactPhone)
          : salgateriaWhatsAppHref(salgateriaContactPhone)
      window.open(href, '_blank', 'noopener,noreferrer')
    },
    [salgateriaContactPhone]
  )

  const persistWaFromUrl = useCallback(() => {
    if (typeof window === 'undefined' || waCapturedRef.current) return
    const raw = extractWaFromWindow()
    if (!raw || normalizeDigits(raw).length < 10) return
    waCapturedRef.current = true
    const formatted = formatBrazilPhoneForInput(raw)
    const digits = normalizeDigits(raw)
    try {
      localStorage.setItem(customerPhoneStorageKey(tenant.slug), formatted)
      sessionStorage.setItem(sessionWaKey(tenant.slug), digits)
    } catch {
      /* ignore */
    }
    try {
      const url = new URL(window.location.href)
      url.searchParams.delete('wa')
      url.hash = ''
      const next = url.pathname + (url.search || '') + (url.hash || '')
      window.history.replaceState(null, '', next)
    } catch {
      /* ignore */
    }
  }, [tenant.slug])

  /**
   * WhatsApp envia ?wa= e #wa= (query às vezes some no app). useLayoutEffect + retry por WebView lento.
   */
  useLayoutEffect(() => {
    if (prevSlugForWaRef.current !== tenant.slug) {
      waCapturedRef.current = false
      prevSlugForWaRef.current = tenant.slug
    }
    persistWaFromUrl()
  }, [persistWaFromUrl, tenant.slug])

  useEffect(() => {
    const t = window.setTimeout(() => persistWaFromUrl(), 250)
    return () => window.clearTimeout(t)
  }, [persistWaFromUrl])
  
  // Calcula o total de itens diretamente do estado do carrinho para garantir atualização em tempo real
  const itemCount = cart.items.reduce((sum, item) => sum + item.quantity, 0)

  const selectedProductGalleryImages = useMemo(() => {
    if (!selectedProduct) return [] as string[]
    const main = selectedProduct.image ? [selectedProduct.image as string] : []
    const gallery = Array.isArray(selectedProduct.galleryImages)
      ? (selectedProduct.galleryImages as string[])
      : []
    return [...main, ...gallery.filter((url) => url && url !== selectedProduct.image)]
  }, [selectedProduct])

  const selectedProductHasGallery = selectedProductGalleryImages.length > 0

  const searchNormalized = searchTerm.trim().toLowerCase()
  const salgateriaModeFilter = salgateriaModeEnabled ? salgateriaOrderMode : null

  const pizzaSizesByCategoryId = useMemo(() => {
    const map = new Map<string, PizzaSizeMenuItem[]>()
    for (const c of categories) {
      if (isPizzaPublicCategory(c)) {
        const sizes = buildPizzaSizeMenuItems(c)
        if (sizes.length > 0) map.set(c.id, sizes)
      }
    }
    return map
  }, [categories])

  const pizzaFlavorProductIds = useMemo(() => {
    const ids = new Set<string>()
    for (const c of categories) {
      if (pizzaSizesByCategoryId.has(c.id)) {
        for (const p of c.products) ids.add(p.id)
      }
    }
    return ids
  }, [categories, pizzaSizesByCategoryId])

  // Filtra categorias: pizza por tamanhos; demais por produtos
  const filteredCategories = useMemo(() => {
    return categories
      .map((category) => {
        if (!itemMatchesSalgateriaMode(category, salgateriaModeFilter)) return null
        const pizzaSizes = pizzaSizesByCategoryId.get(category.id)
        if (pizzaSizes?.length) {
          const matchedSizes = pizzaSizes.filter((s) => {
            if (selectedTag) return false
            if (!searchNormalized) return true
            return (
              s.sizeName.toLowerCase().includes(searchNormalized) ||
              s.detailLines.some((line) => line.toLowerCase().includes(searchNormalized)) ||
              category.name.toLowerCase().includes(searchNormalized)
            )
          })
          if (matchedSizes.length === 0) return null
          return { ...category, pizzaSizes: matchedSizes, products: [] as typeof category.products }
        }
        const products = category.products.filter((product) => {
          if (!itemMatchesSalgateriaMode(product, salgateriaModeFilter)) return false
          const matchesTag = selectedTag ? product.tags?.includes(selectedTag) : true
          const matchesSearch = searchNormalized
            ? product.name.toLowerCase().includes(searchNormalized) ||
              (product.description ?? '').toLowerCase().includes(searchNormalized)
            : true
          return matchesTag && matchesSearch
        })
        if (products.length === 0) return null
        return { ...category, products }
      })
      .filter((c): c is NonNullable<typeof c> => c != null)
  }, [categories, pizzaSizesByCategoryId, salgateriaModeFilter, searchNormalized, selectedTag])

  // Produtos em destaque na faixa "Ofertas" + campanhas Promotion vigentes
  const promotions = useMemo(() => {
    const flat = categories.flatMap((cat) => cat.products)
    const byPrice = flat.filter((p) => hasActiveCatalogDiscount(p))
    const byPriceIds = new Set(byPrice.map((p) => p.id))
    const byCampaign = flat.filter(
      (p) => campaignPromotionProductIds.length > 0 && campaignPromotionProductIds.includes(p.id) && !byPriceIds.has(p.id)
    )
    return [...byPrice, ...byCampaign].slice(0, 40)
  }, [categories, campaignPromotionProductIds])

  const promotionProductIds = useMemo(() => new Set(promotions.map((p) => p.id)), [promotions])

  // Tags para filtro (sem PROMOÇÃO etc. — promoções ficam no carrossel)
  const allTags = useMemo(() => {
    const raw = Array.from(
      new Set(
        categories.flatMap((category) =>
          category.products.flatMap((product) => product.tags || [])
        )
      )
    )
    return raw.filter((tag) => {
      if (isPromoMenuTag(tag)) return false
      if (promotionProductIds.size === 0) return true
      const withTag = categories
        .flatMap((c) => c.products)
        .filter((p) => p.tags?.includes(tag))
      if (withTag.length === 0) return true
      return withTag.some((p) => !promotionProductIds.has(p.id))
    })
  }, [categories, promotionProductIds])

  const hasPromoVisual = useCallback(
    (p: MenuProduct) => {
      const dp = getDisplayPrice(p)
      const byCompare = hasActiveCatalogDiscount(p)
      const byCampaign =
        campaignPromotionProductIds.length > 0 && campaignPromotionProductIds.includes(p.id)
      return byCompare || byCampaign
    },
    [campaignPromotionProductIds]
  )

  const getProductBadges = useCallback(
    (product: MenuProduct) => {
      const badges: Array<{ label: string; tone: 'primary' | 'promo' | 'neutral' | 'warning' }> = []

      if (product.availabilityUnavailable) badges.push({ label: 'Fora do horário', tone: 'warning' })
      if (product.isFeatured) badges.push({ label: 'Mais pedido', tone: 'primary' })
      if (hasPromoVisual(product)) badges.push({ label: 'Promoção', tone: 'promo' })
      if (product.tags?.includes('Novidade')) badges.push({ label: 'Novidade', tone: 'neutral' })
      if (product.isBuildYourOwn) badges.push({ label: 'Monte do seu jeito', tone: 'neutral' })

      const servesCount = product.servesUpTo ? Number(String(product.servesUpTo).replace(/\D/g, '')) : 0
      if (servesCount > 0) {
        badges.push({
          label: servesCount === 1 ? 'Serve 1 pessoa' : `Serve ${servesCount} pessoas`,
          tone: 'neutral',
        })
      } else {
        const servesTag = product.tags?.find((tag) => /serve|pessoa|combo/i.test(tag))
        if (servesTag) badges.push({ label: servesTag, tone: 'neutral' })
      }

      return badges.slice(0, 3)
    },
    [hasPromoVisual]
  )

  /** Categoria pizza na lista filtrada vem com `products: []`; resolve a categoria completa. */
  const resolvePizzaCategory = useCallback(
    (category: MenuClientProps['categories'][number]) =>
      categories.find((c) => c.id === category.id) ?? category,
    [categories]
  )

  const beginPizzaCustomization = useCallback(
    (
      category: MenuClientProps['categories'][number],
      sizeItem: PizzaSizeMenuItem,
      slotCount: 1 | 2 | 3
    ) => {
      const fullCategory = resolvePizzaCategory(category)
      const anchor =
        fullCategory.products.find((p) => p.id === sizeItem.anchorProductId) ??
        fullCategory.products[0]
      if (!anchor) return
      const variantId =
        findVariantIdForSize(anchor, sizeItem.sizeName) || sizeItem.variantId
      const cappedSlots = Math.min(
        sizeItem.maxFlavorSlots,
        slotCount
      ) as 1 | 2 | 3
      setPizzaSizeEntry({
        sizeName: sizeItem.sizeName,
        variantId,
        maxFlavorSlots: sizeItem.maxFlavorSlots,
        anchorProductId: anchor.id,
      })
      setSelectedProduct(anchor)
      setSelectedVariants(variantId ? [variantId] : [])
      setSelectedExtras([])
      setSelectedExtraQty({})
      setNotes('')
      setPizzaSlotCount(cappedSlots)
      setPizzaSlotFlavors(Array.from({ length: cappedSlots }, () => null))
      setPizzaCustomizeSearch('')
      setPizzaCustomizeQty(1)
    },
    [resolvePizzaCategory]
  )

  const handlePizzaSizeClick = useCallback(
    (category: MenuClientProps['categories'][number], sizeItem: PizzaSizeMenuItem) => {
      if (isPaused) return
      const fullCategory = resolvePizzaCategory(category)
      if (needsPizzaFlavorCountModal(sizeItem, fullCategory)) {
        setPizzaPendingSize({ category: fullCategory, size: sizeItem })
        setPizzaFlavorCountOpen(true)
        return
      }
      beginPizzaCustomization(fullCategory, sizeItem, 1)
    },
    [beginPizzaCustomization, isPaused, resolvePizzaCategory]
  )

  const resetPizzaEntryState = useCallback(() => {
    setPizzaSizeEntry(null)
    setPizzaPendingSize(null)
    setPizzaFlavorCountOpen(false)
    setPizzaSlotCount(1)
    setPizzaSlotFlavors([])
    setPizzaCustomizeSearch('')
    setPizzaCustomizeQty(1)
    setRegularModalQty(1)
  }, [])

  const closeProductModal = useCallback(() => {
    setSelectedProduct(null)
    setSelectedVariants([])
    setSelectedExtras([])
    setSelectedExtraQty({})
    setNotes('')
    setRegularModalQty(1)
    setBulkQtyDraft('1')
    resetPizzaEntryState()
  }, [resetPizzaEntryState])

  useEffect(() => {
    if (!selectedProduct) return
    const hasBulk =
      isSalgateria &&
      (selectedProduct.variants ?? []).some((v: any) => Boolean(resolveVariantBulkGroup(v)?.id))
    setRegularModalQty(hasBulk ? festaMinQty : 1)
    setBulkQtyDraft(hasBulk ? String(festaMinQty) : '1')
  }, [selectedProduct, isSalgateria, resolveVariantBulkGroup])

  const scrollToMenuTarget = useCallback((targetId: string, activeId = targetId) => {
    if (typeof window === 'undefined') return
    const target = document.getElementById(targetId)
    if (!target) return

    setActiveMenuSection(activeId)
    setBottomNavActive(activeId === 'menu-offers-promotions' ? 'promos' : 'menu')
    const stickyHeader = document.querySelector<HTMLElement>('[data-menu-sticky-header]')
    const headerHeight = stickyHeader?.getBoundingClientRect().height ?? 0
    const targetTop = target.getBoundingClientRect().top + window.scrollY
    window.scrollTo({ top: Math.max(0, targetTop - headerHeight - 8), behavior: 'smooth' })
  }, [])

  const continueAfterIdentity = useCallback(() => {
    router.push(`/${tenant.slug}/meus-pedidos`)
  }, [router, tenant.slug])

  const openCustomerPromosPanel = useCallback(() => {
    setBottomNavActive('promos')
    setPromosPanelOpen(true)
  }, [])

  const requireCustomerIdentity = useCallback(
    (target: 'orders') => {
      if (typeof window === 'undefined') return

      const savedName = localStorage.getItem(customerNameStorageKey(tenant.slug))?.trim() || ''
      const savedPhone =
        localStorage.getItem(customerPhoneStorageKey(tenant.slug))?.trim() ||
        sessionStorage.getItem(sessionWaKey(tenant.slug))?.trim() ||
        ''
      const digits = normalizeDigits(savedPhone)

      if (savedName.length >= 2 && digits.length >= 10) {
        continueAfterIdentity()
        return
      }

      setIdentityName(savedName)
      setIdentityPhone(savedPhone ? formatBrazilPhoneForInput(savedPhone) : '')
      setIdentityError('')
      setIdentityPromptFor(target)
    },
    [continueAfterIdentity, tenant.slug]
  )

  const handleIdentitySubmit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      if (!identityPromptFor || typeof window === 'undefined') return

      const name = identityName.trim().replace(/\s+/g, ' ')
      const formattedPhone = formatBrazilPhoneForInput(identityPhone)
      const digits = normalizeDigits(formattedPhone)

      if (digits.length < 10) {
        setIdentityError('Informe um WhatsApp válido para acompanhar seus pedidos.')
        return
      }

      if (name.length < 2) {
        setIdentityError('Informe seu nome para a loja identificar você.')
        return
      }

      localStorage.setItem(customerPhoneStorageKey(tenant.slug), formattedPhone)
      localStorage.setItem(customerNameStorageKey(tenant.slug), name)
      try {
        sessionStorage.setItem(sessionWaKey(tenant.slug), digits)
      } catch {
        /* ignore */
      }

      setIdentityPromptFor(null)
      setIdentityError('')
      continueAfterIdentity()
    },
    [continueAfterIdentity, identityName, identityPhone, identityPromptFor, tenant.slug]
  )

  const handleShareMenu = useCallback(async () => {
    if (typeof window === 'undefined') return

    try {
      if (navigator.share) {
        await navigator.share({
          title: tenant.name,
          text: `Veja o cardápio de ${tenant.name}`,
          url: window.location.href,
        })
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(window.location.href)
        toast({
          title: 'Link copiado',
          description: 'O link do cardápio foi copiado.',
          variant: 'default',
        })
      }
    } catch {
      /* Compartilhamento pode ser cancelado pelo usuário. */
    }
  }, [tenant.name])

  useEffect(() => {
    const firstCategoryId = filteredCategories[0]?.id
    if (!activeMenuSection && firstCategoryId) setActiveMenuSection(firstCategoryId)
  }, [activeMenuSection, filteredCategories])

  useEffect(() => {
    if (typeof window === 'undefined') return

    const targets = [
      promotions.length > 0 ? { elementId: 'menu-offers-promotions', activeId: 'menu-offers-promotions' } : null,
      ...filteredCategories.map((category) => ({ elementId: `category-${category.id}`, activeId: category.id })),
    ].filter((target): target is { elementId: string; activeId: string } => Boolean(target))

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => Math.abs(a.boundingClientRect.top) - Math.abs(b.boundingClientRect.top))[0]
        if (!visible) return

        const match = targets.find((target) => target.elementId === visible.target.id)
        if (match) {
          setActiveMenuSection(match.activeId)
          setBottomNavActive(match.activeId === 'menu-offers-promotions' ? 'promos' : 'menu')
        }
      },
      { rootMargin: '-42% 0px -50% 0px', threshold: [0, 0.2, 0.6] }
    )

    targets.forEach((target) => {
      const element = document.getElementById(target.elementId)
      if (element) observer.observe(element)
    })

    return () => observer.disconnect()
  }, [filteredCategories, promotions.length])

  const isBuildYourOwn = selectedProduct?.isBuildYourOwn
  const selectedCategory = useMemo(() => {
    if (!selectedProduct?.id) return null
    return (
      categories.find((c) => c.products.some((p) => p.id === selectedProduct.id)) ?? null
    )
  }, [selectedProduct?.id, categories])
  const pizzaMultiFlavorMax = useMemo(() => {
    if (pizzaSizeEntry?.maxFlavorSlots != null) {
      return pizzaSizeEntry.maxFlavorSlots
    }
    const catMax = Number(selectedCategory?.pizzaMultiFlavorMaxSlots ?? 2)
    if (!selectedCategory?.pizzaMultiFlavorEnabled) return 1
    if (catMax >= 3) return 3
    if (catMax >= 2) return 2
    return 1
  }, [pizzaSizeEntry?.maxFlavorSlots, selectedCategory])
  const pizzaSizeCustomize = Boolean(pizzaSizeEntry)
  const pizzaMultiEligible =
    Boolean(selectedCategory?.pizzaMultiFlavorEnabled) &&
    !isBuildYourOwn &&
    pizzaMultiFlavorMax >= 2
  const showPizzaWizard = pizzaMultiEligible || pizzaSizeCustomize
  const pricingModeCat = normalizePizzaPricingMode(selectedCategory?.pizzaMultiFlavorPricingMode)

  const pizzaCategoryMixRules = useMemo(
    () => parsePizzaCategoryMixSurchargeRules(tenant.pizzaCategoryMixSurchargeRules),
    [tenant.pizzaCategoryMixSurchargeRules]
  )

  const productCategoryNameById = useMemo(() => {
    const map = new Map<string, string>()
    for (const cat of categories) {
      for (const p of cat.products ?? []) {
        map.set(p.id, cat.name)
      }
    }
    return map
  }, [categories])

  const resolvePizzaFlavorCategoryNames = useCallback(
    (flavors: MenuProduct[]) => {
      const anchorCategory = selectedCategory?.name ?? ''
      const anchorId = selectedProduct?.id ?? ''
      return flavors.map((f) =>
        f.id === anchorId ? anchorCategory : productCategoryNameById.get(f.id) ?? anchorCategory
      )
    },
    [productCategoryNameById, selectedCategory?.name, selectedProduct?.id]
  )

  const recheiosLabel = selectedProduct?.buildYourOwnRecheiosLabel?.trim() || 'Recheios'
  const recheiosLabelLower = recheiosLabel.toLowerCase()
  const resolvedBuildBasePrice = selectedProduct
    ? resolveProductBasePrice(selectedProduct)
    : null
  const minRecheios = selectedProduct?.buildYourOwnMinRecheios ?? null
  const maxRecheiosIncluded = selectedProduct?.buildYourOwnMaxRecheiosIncluded ?? null
  const pricePerExtraRecheio = selectedProduct?.buildYourOwnPricePerExtraRecheio ?? null
  const maxExtrasIncluded = selectedProduct?.buildYourOwnMaxExtrasIncluded ?? null
  const pricePerExtraAdicional = selectedProduct?.buildYourOwnPricePerExtraAdicional ?? null
  const recheiosDoProduto = (selectedProduct?.extras || [])
    .filter((e: any) => {
      if (isBuildYourOwn) return e.kind === 'RECHEIO' || !e.kind
      if (e.kind === 'GROUP') return false
      return true
    })
    .filter((e: any) => !e.isOutOfStock)
  const adicionaisDoProduto = (selectedProduct?.extras || [])
    .filter((e: any) => isBuildYourOwn && e.kind === 'EXTRA')
    .filter((e: any) => !e.isOutOfStock)
  const recheiosDisponiveis = recheiosDoProduto.filter((e: any) => !e.isOutOfStock)
  const adicionaisDisponiveis = adicionaisDoProduto.filter((e: any) => !e.isOutOfStock)
  // Para pizzas multi-sabor, mescla grupos do produto com os padrão da categoria (ex.: bordas)
  const customGroupConfigs = (() => {
    if ((pizzaMultiEligible || pizzaSizeCustomize) && selectedCategory?.defaultOptionGroups) {
      const complementSizeName =
        pizzaSizeEntry?.sizeName?.trim() ||
        (selectedProduct?.variants as Array<{ id: string; name: string }> | undefined)
          ?.find((v) => selectedVariants.includes(v.id))
          ?.name?.trim() ||
        null
      const categoryDefaults = filterCategoryDefaultsForPizzaSize(
        selectedCategory.defaultOptionGroups,
        complementSizeName
      )
      // mergeCategoryDefaultGroups espera NormalizedOptionGroup[] — usa getProductOptionGroups diretamente
      const productGroupsNorm = selectedProduct ? getProductOptionGroups(selectedProduct) : []
      const merged = mergeCategoryDefaultGroups(categoryDefaults, productGroupsNorm)
      return merged.map((g) => ({
        key: g.key,
        name: g.name,
        minRequired: g.minRequired,
        maxIncluded: g.maxIncluded ?? g.includedCount,
        pricePerExtra: g.pricePerExtra ?? g.extraUnitPrice,
        order: g.order,
        selectionType: g.selectionType,
        maxAllowed: g.maxAllowed,
        includedCount: g.includedCount,
        allowExtra: g.allowExtra,
        maxExtraCount: g.maxExtraCount,
        extraUnitPrice: g.extraUnitPrice,
        autoAdvance: g.autoAdvance,
        showPriceOnlyAfterIncluded: g.showPriceOnlyAfterIncluded,
        pricingMode: g.pricingMode,
        priceTiers: g.priceTiers,
      }))
    }
    return parseBuildGroupsFromProduct(selectedProduct)
  })()
  /** Grupos (ex.: borda) em pizzas com multi-sabor — sem ativar "montar do seu jeito". */
  const hasStandaloneCustomGroups = !isBuildYourOwn && customGroupConfigs.length > 0
  // Para pizzas multi-sabor, coleta extras de TODOS os produtos da categoria (bordas podem estar em qualquer produto)
  const categoryPizzaGroupItems: any[] = pizzaMultiEligible || pizzaSizeCustomize
    ? (() => {
        const seenIds = new Set<string>()
        return (selectedCategory?.products ?? []).flatMap((p: any) =>
          (p.extras || []).filter((e: any) => {
            if (e.kind !== 'GROUP' || e.isOutOfStock || seenIds.has(e.id)) return false
            seenIds.add(e.id)
            return true
          })
        )
      })()
    : []
  const customGroupsWithItems = customGroupConfigs.map((group) => {
    const groupKeyNorm = normalizeOptionGroupKey(group.key)
    const selectedIds = new Set((selectedProduct?.extras || []).map((e: any) => e.id))
    const pool = [...(selectedProduct?.extras || []), ...categoryPizzaGroupItems].filter((e: any) => {
      if (e.kind !== 'GROUP' || e.isOutOfStock || !(isBuildYourOwn || hasStandaloneCustomGroups)) return false
      return normalizeOptionGroupKey(e.groupKey) === groupKeyNorm
    })
    const byName = new Map<string, any>()
    for (const e of pool) {
      const nameKey = String(e.name || '').trim().toLowerCase()
      if (!nameKey) continue
      const prev = byName.get(nameKey)
      if (!prev) {
        byName.set(nameKey, e)
        continue
      }
      const eFromSelected = selectedIds.has(e.id)
      const prevFromSelected = selectedIds.has(prev.id)
      const ePrice = Number(e.price || 0)
      const prevPrice = Number(prev.price || 0)
      if (eFromSelected && !prevFromSelected) {
        byName.set(nameKey, e)
      } else if (!eFromSelected && prevFromSelected) {
        continue
      } else if (ePrice > prevPrice) {
        byName.set(nameKey, e)
      }
    }
    return { ...group, items: [...byName.values()] }
  })
  const customGroupsOrderedWithItems = customGroupsWithItems.filter((group) => group.items.length > 0)
  const customGroupsAvailable = customGroupsWithItems.map((group) => ({
    ...group,
    items: group.items.filter((e: any) => !e.isOutOfStock),
  }))
  const customGroupsOrderedAvailable = customGroupsAvailable.filter((group) => group.items.length > 0)
  const nonByoExtrasSectionTitle = (() => {
    if (isBuildYourOwn) return null
    if (adicionaisDoProduto.length > 0) return 'Extras'
    if (customGroupsOrderedWithItems.length === 1 && recheiosDoProduto.length === 0) {
      return customGroupsOrderedWithItems[0].name
    }
    const onlyGroupRecheios =
      recheiosDoProduto.length > 0 && recheiosDoProduto.every((e: any) => e.kind === 'GROUP')
    if (onlyGroupRecheios && adicionaisDoProduto.length === 0) {
      const key = recheiosDoProduto[0]?.groupKey as string | undefined
      const g = customGroupConfigs.find((c) => c.key === key)
      if (g?.name?.trim()) return g.name.trim()
    }
    return 'Extras'
  })()
  const isExtraSelected = (id: string) =>
    selectedExtras.includes(id) || (selectedExtraQty[id] ?? 0) > 0
  const selectedRecheioObjects = recheiosDisponiveis
    .filter((e: any) => selectedExtras.includes(e.id))
    .map((e: any) => ({ id: e.id, name: e.name, price: e.price || 0 }))
  const selectedAdicionalObjects = adicionaisDisponiveis
    .filter((e: any) => selectedExtras.includes(e.id))
    .map((e: any) => ({ id: e.id, name: e.name, price: e.price || 0 }))
  const selectedCustomGroupObjects = customGroupsAvailable.map((group) => ({
    group,
    items: group.items
      .filter((e: any) => isExtraSelected(e.id))
      .map((e: any) => ({
        id: e.id,
        name: e.name,
        price: e.price || 0,
        chargeEvenIfIncluded: Boolean(e.chargeEvenIfIncluded),
        quantity: group.selectionType === 'QUANTITY' ? Math.max(1, selectedExtraQty[e.id] ?? 0) : 1,
      })),
  }))
  const numSelected = selectedRecheioObjects.length
  const selectedAdicionaisCount = selectedAdicionalObjects.length
  /** Recheios/adicionais/grupos aplicam a regra de inclusos no total; itens premium podem cobrar sempre. */
  const basicRecheiosSelectedCount = selectedRecheioObjects.filter((e: { price: number }) => e.price === 0).length
  const basicAdicionaisSelectedCount = selectedAdicionalObjects.filter((e: { price: number }) => e.price === 0).length
  const showIncrementalRecheioPrice =
    !!isBuildYourOwn &&
    maxRecheiosIncluded != null &&
    maxRecheiosIncluded >= 1 &&
    pricePerExtraRecheio != null &&
    Number(pricePerExtraRecheio) > 0 &&
    basicRecheiosSelectedCount >= maxRecheiosIncluded
  const showIncrementalAdicionalPrice =
    !!isBuildYourOwn &&
    maxExtrasIncluded != null &&
    maxExtrasIncluded > 0 &&
    pricePerExtraAdicional != null &&
    Number(pricePerExtraAdicional) > 0 &&
    basicAdicionaisSelectedCount >= maxExtrasIncluded
  const hasBasePrice = resolvedBuildBasePrice != null && Number.isFinite(resolvedBuildBasePrice) && resolvedBuildBasePrice > 0
  const shouldApplyIncludedRules = isBuildYourOwn
  /** Só aplica teto rígido quando máximo > 0; cadastro legado com máx 0 quebrava o cardápio (mín 1, máx 0). */
  const reachedRecheiosHardLimit =
    maxRecheiosIncluded != null &&
    maxRecheiosIncluded > 0 &&
    (pricePerExtraRecheio == null || Number(pricePerExtraRecheio) <= 0) &&
    numSelected >= maxRecheiosIncluded
  const reachedAdicionaisHardLimit =
    maxExtrasIncluded != null &&
    maxExtrasIncluded > 0 &&
    (pricePerExtraAdicional == null || Number(pricePerExtraAdicional) <= 0) &&
    selectedAdicionaisCount >= maxExtrasIncluded
  // Total BYO: aplica inclusos de forma consistente para recheios, adicionais e grupos.
  const buildYourOwnTotal = (() => {
    const base = hasBasePrice ? Number(resolvedBuildBasePrice) : 0
    const pricedRecheios = applyGroupPricing(
      selectedRecheioObjects,
      shouldApplyIncludedRules,
      maxRecheiosIncluded,
      pricePerExtraRecheio
    )
    const pricedAdicionais = applyGroupPricing(
      selectedAdicionalObjects,
      shouldApplyIncludedRules,
      maxExtrasIncluded,
      pricePerExtraAdicional
    )
    const customGroupsSum = selectedCustomGroupObjects.reduce((sum: number, g: { group: BuildGroupConfig; items: Array<{ id: string; name: string; price: number; quantity?: number; chargeEvenIfIncluded?: boolean; extraGroupLabel?: string | null }> }) => {
      const priced = priceCustomGroupForCart(g.group, g.items, shouldApplyIncludedRules)
      return sum + priced.reduce((s: number, e: { price: number }) => s + e.price, 0)
    }, 0)
    return (
      base +
      pricedRecheios.reduce((s: number, e: { price: number }) => s + e.price, 0) +
      pricedAdicionais.reduce((s: number, e: { price: number }) => s + e.price, 0) +
      customGroupsSum
    )
  })()
  const effectiveMinRecheios = minRecheios == null ? Math.min(1, recheiosDisponiveis.length) : Math.min(minRecheios, recheiosDisponiveis.length)
  const minRecheiosOk = numSelected >= effectiveMinRecheios
  const customGroupsMinOk = selectedCustomGroupObjects.every(({ group, items }) => {
    const minRequired = group.minRequired != null && group.minRequired > 0 ? group.minRequired : 0
    const availableCount = customGroupsAvailable.find((g) => g.key === group.key)?.items.length ?? 0
    const effectiveMin = Math.min(minRequired, availableCount)
    const selectedCount =
      group.selectionType === 'QUANTITY'
        ? items.reduce((s: number, i: { quantity?: number }) => s + Math.max(1, i.quantity ?? 1), 0)
        : items.length
    return selectedCount >= effectiveMin
  })
  const customGroupsMaxOk = customGroupsAvailable.every((group) => {
    const maxCap = getGroupSelectionMaxCap(group)
    if (maxCap == null) return true
    const itemIds = group.items.map((it: { id: string }) => it.id)
    const total = countSelectedUnitsInGroup(group.selectionType, itemIds, (id) =>
      group.selectionType === 'QUANTITY' ? Math.max(0, selectedExtraQty[id] ?? 0) : isExtraSelected(id) ? 1 : 0
    )
    return total <= maxCap
  })
  const isAutoScrollEnabled = !!selectedProduct?.autoScrollGroups

  useEffect(() => {
    if (pizzaSizeEntry) return
    if (!selectedProduct?.id) return
    if (!pizzaMultiEligible) {
      setPizzaSlotCount(1)
      setPizzaSlotFlavors([])
      return
    }
    setPizzaSlotFlavors((prev) => {
      const count = pizzaSlotCount
      const next: Array<MenuProduct | null> = []
      for (let i = 0; i < count; i += 1) {
        if (i === 0) next.push(selectedProduct)
        else if (prev[i]?.id) next.push(prev[i] as MenuProduct)
        else next.push(null)
      }
      return next
    })
  }, [pizzaSizeEntry, selectedProduct?.id, pizzaSlotCount, pizzaMultiEligible, selectedProduct])

  useEffect(() => {
    if (pizzaSizeEntry) return
    setPizzaSlotCount(1)
  }, [pizzaSizeEntry, selectedProduct?.id])

  useEffect(() => {
    if (pizzaSizeEntry) return
    setSelectedVariants([])
  }, [pizzaSizeEntry, selectedProduct?.id])

  useEffect(() => {
    prevPizzaSizeSelectedRef.current = false
  }, [selectedProduct?.id])

  const allPizzaSlotsFilled =
    pizzaMultiEligible &&
    pizzaSlotCount > 1 &&
    pizzaSlotFlavors.length === pizzaSlotCount &&
    pizzaSlotFlavors.every(Boolean)

  const pizzaBrendiSlotsFilled =
    pizzaSizeCustomize &&
    pizzaSlotFlavors.length === pizzaSlotCount &&
    pizzaSlotFlavors.every(Boolean)

  const pizzaHasSizeVariants =
    pizzaMultiEligible && (selectedProduct?.variants?.length ?? 0) > 0

  const pizzaSizeSelected =
    Boolean(pizzaSizeEntry) ||
    !pizzaHasSizeVariants ||
    (selectedVariants.length > 0 &&
      (selectedProduct?.variants || []).some((v: { id: string }) => selectedVariants.includes(v.id)))

  const pizzaBrendiGroupsMinOk = pizzaSizeCustomize
    ? customGroupsMinOk
    : true

  /** Pizza: falta sabor, tamanho ou partes. */
  const pizzaPickingIncomplete =
    showPizzaWizard &&
    (pizzaSizeCustomize
      ? !pizzaBrendiSlotsFilled || !pizzaBrendiGroupsMinOk
      : pizzaMultiEligible &&
        pizzaSlotCount > 1 &&
        (!pizzaSizeSelected || !allPizzaSlotsFilled))

  /** Com tamanhos cadastrados, só libera meio a meio / terços depois de escolher o tamanho. */
  useEffect(() => {
    if (pizzaSizeEntry) return
    if (!pizzaMultiEligible || !pizzaHasSizeVariants || pizzaSizeSelected) return
    if (pizzaSlotCount > 1) setPizzaSlotCount(1)
  }, [pizzaSizeEntry, pizzaMultiEligible, pizzaHasSizeVariants, pizzaSizeSelected, pizzaSlotCount])

  const pizzaChosenSizeName = useMemo(() => {
    if (pizzaSizeEntry?.sizeName) return pizzaSizeEntry.sizeName
    if (!selectedProduct?.variants?.length || !selectedVariants.length) return ''
    const v = (selectedProduct.variants as Array<{ id: string; name: string }>).find((x) =>
      selectedVariants.includes(x.id)
    )
    return v?.name?.trim() ?? ''
  }, [pizzaSizeEntry?.sizeName, selectedProduct, selectedVariants])

  const pizzaVariantSectionTitle =
    pizzaMultiEligible && (selectedProduct?.variants?.length ?? 0) > 0
      ? 'Tamanho'
      : 'Variações'

  const productUsesPreparoVariants = useMemo(() => {
    const list = selectedProduct?.variants ?? []
    if (!list.length) return false
    return list.every((v: { variantGroup?: string | null; name: string }) => !isPizzaSizeVariant(v))
  }, [selectedProduct])

  const productVariantSectionTitle = productUsesPreparoVariants ? 'Preparo' : pizzaVariantSectionTitle

  const showRegularModalQuantity = Boolean(selectedProduct && !showPizzaWizard && !isBuildYourOwn)

  const isBulkFestaProduct = useMemo(() => {
    if (!selectedProduct || !isSalgateria) return false
    return (selectedProduct.variants ?? []).some((v: any) => Boolean(resolveVariantBulkGroup(v)?.id))
  }, [selectedProduct, isSalgateria, resolveVariantBulkGroup])
  const bulkQtyStep = useMemo(() => {
    if (!isBulkFestaProduct) return 1
    return festaQtyStep
  }, [isBulkFestaProduct, festaQtyStep])

  /** Sabores elegíveis para as partes 2 e 3, agrupados por categoria (mistura entre categorias com pizza multi ativo). */
  const pizzaFlavorPickGroups = useMemo(() => {
    type Cat = MenuClientProps['categories'][0]
    if (!selectedProduct || !selectedCategory) return []
    if (!pizzaMultiEligible && !pizzaSizeCustomize) return []

    const anchor = selectedProduct
    const restrict = Boolean(selectedCategory.pizzaMultiFlavorRestrictToSameCategory)
    const requiredName = pizzaSizeSelected && pizzaChosenSizeName ? pizzaChosenSizeName : null

    const excludedIds = new Set<string>()
    // Fluxo Brendi: sabores permanecem na lista com destaque; não esconder os já escolhidos.
    if (pizzaSlotCount > 1 && !pizzaSizeCustomize) {
      for (const slot of pizzaSlotFlavors) {
        if (slot?.id) excludedIds.add(slot.id)
      }
      excludedIds.add(anchor.id)
    }

    const sourceCats: Cat[] = restrict
      ? [selectedCategory]
      : categories.filter(
          (c) => Boolean(c.pizzaMultiFlavorEnabled) || pizzaSizesByCategoryId.has(c.id)
        )

    const sortProducts = (list: MenuProduct[]) =>
      [...list].sort((a, b) => {
        const byFeat = Number(!!b.isFeatured) - Number(!!a.isFeatured)
        if (byFeat !== 0) return byFeat
        return a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' })
      })

    const flavorHasSizeVariant = (p: MenuProduct, sizeName: string | null) => {
      if (!sizeName) return true
      const needle = sizeName.trim().toLowerCase()
      return (p.variants ?? []).some(
        (v) => String(v.name ?? '').trim().toLowerCase() === needle
      )
    }

    const groups: { categoryId: string; categoryName: string; products: MenuProduct[] }[] = []

    for (const cat of sourceCats) {
      const products = sortProducts(
        (cat.products ?? []).filter((p) => {
          if (p.isBuildYourOwn) return false
          // Fluxo Brendi (tamanho na listagem): todos os sabores com este tamanho, em 1 ou N partes.
          if (pizzaSizeCustomize) {
            return flavorHasSizeVariant(p, requiredName)
          }
          if (pizzaSlotCount === 1) {
            return flavorHasSizeVariant(p, requiredName)
          }
          return (
            !excludedIds.has(p.id) && productCompatibleAsPizzaFlavorSlot(anchor, p, requiredName)
          )
        })
      )
      if (products.length > 0) {
        groups.push({ categoryId: cat.id, categoryName: cat.name, products })
      }
    }

    return groups
  }, [
    selectedProduct,
    pizzaMultiEligible,
    pizzaSizeCustomize,
    pizzaSlotCount,
    selectedCategory,
    categories,
    pizzaSizesByCategoryId,
    pizzaSlotFlavors,
    pizzaSizeSelected,
    pizzaChosenSizeName,
  ])

  const pizzaModalExtrasSum = useMemo(() => {
    if (!selectedProduct || isBuildYourOwn) return 0
    const extras = (selectedProduct.extras || []).filter(
      (e: any) => !e.isOutOfStock && selectedExtras.includes(e.id)
    )
    return extras.reduce((s: number, e: any) => s + Number(e.price || 0), 0)
  }, [selectedProduct, isBuildYourOwn, selectedExtras])

  const pizzaBrendiPreviewTotal = useMemo(() => {
    if (!pizzaSizeCustomize || !selectedProduct) return null
    const sizeName = pizzaSizeEntry?.sizeName ?? pizzaChosenSizeName
    if (!sizeName) return 0

    const flavors = pizzaSlotFlavors.filter(Boolean) as MenuProduct[]
    const extrasPart = pizzaModalExtrasSum

    if (pizzaSlotCount > 1) {
      if (flavors.length === 0) return extrasPart
      const allSlotsFilled = flavors.length >= pizzaSlotCount
      let unit = 0
      if (allSlotsFilled) {
        unit =
          computePizzaMultiUnitPrice(flavors, sizeName, pricingModeCat) +
          computePizzaCategoryMixSurcharge(
            resolvePizzaFlavorCategoryNames(flavors),
            pizzaCategoryMixRules
          ).amount
      } else {
        unit = flavors.reduce(
          (sum, f) => sum + flavorDisplayPriceAtVariantName(f, sizeName, pizzaSlotCount),
          0
        )
      }
      return unit + extrasPart
    }

    if (flavors.length === 0) return extrasPart
    return flavorUnitPriceAtVariantName(flavors[0], sizeName) + extrasPart
  }, [
    pizzaSizeCustomize,
    selectedProduct,
    pizzaSlotFlavors,
    pizzaSlotCount,
    pizzaSizeEntry?.sizeName,
    pizzaChosenSizeName,
    pricingModeCat,
    pizzaModalExtrasSum,
    pizzaCategoryMixRules,
    resolvePizzaFlavorCategoryNames,
  ])

  const pizzaLinePreviewTotal = useMemo(() => {
    if (!pizzaMultiEligible || pizzaSlotCount <= 1 || !selectedProduct) return null
    if (pizzaHasSizeVariants && !pizzaSizeSelected) return null
    const flavors = pizzaSlotFlavors.filter(Boolean) as MenuProduct[]
    const vList = (selectedProduct.variants || []).filter((v: any) => selectedVariants.includes(v.id))
    const sizeName = vList[0]?.name ?? ''
    if ((selectedProduct.variants?.length ?? 0) > 0 && !sizeName) return null

    const extrasPart = pizzaModalExtrasSum
    if (flavors.length === 0) return extrasPart > 0 ? extrasPart : null

    const allSlotsFilled = flavors.length >= pizzaSlotCount
    let unit = 0
    if (allSlotsFilled) {
      unit = computePizzaMultiUnitPrice(flavors, sizeName, pricingModeCat)
      const mix = computePizzaCategoryMixSurcharge(
        resolvePizzaFlavorCategoryNames(flavors),
        pizzaCategoryMixRules
      )
      unit += mix.amount
    } else {
      unit = flavors.reduce(
        (sum, f) => sum + flavorDisplayPriceAtVariantName(f, sizeName, pizzaSlotCount),
        0
      )
    }
    return unit + extrasPart
  }, [
    pizzaMultiEligible,
    pizzaSlotCount,
    selectedProduct,
    pizzaSlotFlavors,
    selectedVariants,
    pricingModeCat,
    pizzaModalExtrasSum,
    pizzaHasSizeVariants,
    pizzaSizeSelected,
    pizzaCategoryMixRules,
    resolvePizzaFlavorCategoryNames,
  ])

  const selectedProductPreviewTotal = useMemo(() => {
    if (!selectedProduct) return null
    if (isBuildYourOwn) return buildYourOwnTotal
    if (pizzaSizeCustomize) return (pizzaBrendiPreviewTotal ?? 0) * pizzaCustomizeQty
    if (pizzaBrendiPreviewTotal != null) return pizzaBrendiPreviewTotal * pizzaCustomizeQty
    if (pizzaLinePreviewTotal != null) return pizzaLinePreviewTotal

    const variantTotal = (selectedProduct.variants || [])
      .filter((variant: any) => selectedVariants.includes(variant.id))
      .reduce((sum: number, variant: any) => sum + Number(variant.price || 0), 0)
    const nonGroupExtrasTotal = (selectedProduct.extras || [])
      .filter((extra: any) => selectedExtras.includes(extra.id) && extra.kind !== 'GROUP')
      .reduce((sum: number, extra: any) => sum + Number(extra.price || 0), 0)

    const customGroupsTierAwareTotal = customGroupsAvailable.reduce((sum: number, group) => {
      const selectedItems = group.items
        .filter((e: any) => selectedExtras.includes(e.id) || (selectedExtraQty[e.id] ?? 0) > 0)
        .map((e: any) => ({
          id: e.id,
          name: e.name,
          price: Number(e.price || 0),
          quantity:
            group.selectionType === 'QUANTITY'
              ? Math.max(1, selectedExtraQty[e.id] ?? 0)
              : 1,
          chargeEvenIfIncluded: Boolean(e.chargeEvenIfIncluded),
          extraGroupLabel: group.name,
        }))
      const priced = priceCustomGroupForCart(group, selectedItems, false)
      return sum + priced.reduce((acc: number, extra) => acc + Number(extra.price || 0), 0)
    }, 0)

    const selectedVariantRecord = (selectedProduct.variants || []).find((variant: any) =>
      selectedVariants.includes(variant.id)
    )
    const selectedVariantBulkGroup = resolveVariantBulkGroup(selectedVariantRecord)
    const bulkTiers = selectedVariantBulkGroup
      ? parseQuantityUnitPriceTiers(selectedVariantBulkGroup.quantityPriceTiers)
      : []
    const bulkUnit =
      bulkTiers.length > 0
        ? resolveUnitPriceForQuantity(
            regularModalQty,
            bulkTiers,
            Number(selectedVariantRecord?.price || 0)
          )
        : null

    const unitTotal =
      bulkUnit != null
        ? getDisplayPrice(selectedProduct) + bulkUnit
        : getDisplayPrice(selectedProduct) + variantTotal + nonGroupExtrasTotal + customGroupsTierAwareTotal

    return unitTotal * (showRegularModalQuantity ? regularModalQty : 1)
  }, [
    selectedProduct,
    isBuildYourOwn,
    buildYourOwnTotal,
    pizzaSizeCustomize,
    pizzaCustomizeQty,
    pizzaBrendiPreviewTotal,
    pizzaLinePreviewTotal,
    selectedVariants,
    selectedExtras,
    selectedExtraQty,
    customGroupsAvailable,
    regularModalQty,
    showRegularModalQuantity,
    resolveVariantBulkGroup,
  ])

  const togglePizzaBrendiFlavor = useCallback(
    (flavor: MenuProduct) => {
      setPizzaSlotFlavors((prev) => {
        const slots = Array.from(
          { length: pizzaSlotCount },
          (_, i) => prev[i] ?? null
        )
        const pickedIdx = slots.findIndex((f) => f?.id === flavor.id)
        if (pickedIdx >= 0) {
          slots[pickedIdx] = null
          return slots
        }
        if (pizzaSlotCount === 1) {
          slots[0] = flavor
          return slots
        }
        const emptyIdx = slots.findIndex((f) => !f)
        if (emptyIdx < 0) return slots
        slots[emptyIdx] = flavor
        return slots
      })
    },
    [pizzaSlotCount]
  )

  /** Detalhe do valor por parte (regra média) ou totais por sabor (maior). */
  const pizzaShareBreakdown = useMemo(() => {
    if (!pizzaMultiEligible || !selectedProduct || pizzaSlotCount <= 1) return null
    const flavors = pizzaSlotFlavors.filter(Boolean) as MenuProduct[]
    if (flavors.length !== pizzaSlotCount) return null
    const sizeName = pizzaChosenSizeName
    if ((selectedProduct.variants?.length ?? 0) > 0 && !sizeName) return null
    const n = pizzaSlotCount
    const lines = flavors.map((f) => {
      const full = flavorUnitPriceAtVariantName(f, sizeName || '')
      const share = Math.round((full / n) * 100) / 100
      return { name: f.name, fullAtSize: full, shareAtSize: share }
    })
    const base = computePizzaMultiUnitPrice(flavors, sizeName || '', pricingModeCat)
    const mix = computePizzaCategoryMixSurcharge(resolvePizzaFlavorCategoryNames(flavors), pizzaCategoryMixRules)
    return {
      lines,
      total: base + mix.amount,
      baseTotal: base,
      mixSurcharge: mix.amount,
      mixDetails: mix.details,
      pricingMode: pricingModeCat,
    }
  }, [
    pizzaMultiEligible,
    selectedProduct,
    pizzaSlotCount,
    pizzaSlotFlavors,
    pizzaChosenSizeName,
    pricingModeCat,
    pizzaCategoryMixRules,
    resolvePizzaFlavorCategoryNames,
  ])

  const scrollToSection = (ref: RefObject<HTMLDivElement | null>) => {
    if (!isAutoScrollEnabled) return
    window.setTimeout(() => {
      ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 120)
  }

  const scrollToCustomGroupByKey = (groupKey: string) => {
    if (!isAutoScrollEnabled) return
    window.setTimeout(() => {
      customGroupSectionRefs.current[groupKey]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 120)
  }

  const maybeAutoAdvanceGroup = (group: BuildGroupConfig, selectedCount: number) => {
    if (!isAutoScrollEnabled || !group.autoAdvance) return
    const target =
      group.maxAllowed != null && group.maxAllowed > 0
        ? group.maxAllowed
        : group.minRequired != null && group.minRequired > 0
          ? group.minRequired
          : 0
    if (target <= 0 || selectedCount < target) return
    const currentGroupIndex = customGroupsOrderedWithItems.findIndex((g) => g.key === group.key)
    const nextGroup = currentGroupIndex >= 0 ? customGroupsOrderedWithItems[currentGroupIndex + 1] : null
    if (nextGroup) {
      scrollToCustomGroupByKey(nextGroup.key)
    } else {
      scrollToSection(footerSectionRef)
    }
  }

  useEffect(() => {
    const becameSize =
      pizzaMultiEligible &&
      pizzaSlotCount > 1 &&
      pizzaSizeSelected &&
      !prevPizzaSizeSelectedRef.current
    prevPizzaSizeSelectedRef.current = pizzaSizeSelected
    if (!becameSize || !selectedProduct) return
    window.setTimeout(() => {
      pizzaBuildSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 200)
  }, [pizzaMultiEligible, pizzaSlotCount, pizzaSizeSelected, selectedProduct])

  useEffect(() => {
    const becameFilled =
      allPizzaSlotsFilled &&
      pizzaMultiEligible &&
      pizzaSlotCount > 1 &&
      !prevAllPizzaSlotsFilledRef.current
    prevAllPizzaSlotsFilledRef.current = allPizzaSlotsFilled
    if (!becameFilled || !selectedProduct) return
    window.setTimeout(() => {
      const hasExtrasBlock =
        recheiosDoProduto.length > 0 ||
        adicionaisDoProduto.length > 0 ||
        customGroupsWithItems.some((g) => g.items.length > 0)
      if (hasExtrasBlock) {
        recheiosSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      } else {
        footerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      }
    }, 200)
  }, [
    allPizzaSlotsFilled,
    pizzaMultiEligible,
    pizzaSlotCount,
    selectedProduct,
    recheiosDoProduto.length,
    adicionaisDoProduto.length,
    customGroupsWithItems,
  ])

  const handleAddToCart = () => {
    if (!selectedProduct || isAddingToCart) return

    if (isPaused) {
      toast({
        title: 'Loja pausada',
        description: 'Esta loja está temporariamente pausada. Não é possível adicionar itens ao carrinho no momento.',
        variant: 'destructive',
      })
      return
    }

    if (orderingBlockedByClosedHours) {
      toast({
        title: 'Loja fechada',
        description: operatingStatus?.message || 'Não é possível fazer pedidos fora do horário de funcionamento.',
        variant: 'destructive',
      })
      return
    }

    if (isBuildYourOwn && !minRecheiosOk) {
      const msg = minRecheios != null
        ? `Escolha pelo menos ${effectiveMinRecheios} ${recheiosLabelLower}(s) para continuar.`
        : `Escolha ao menos um ${recheiosLabelLower}.`
      toast({
        title: minRecheios != null ? `Faltam ${Math.max(0, effectiveMinRecheios - numSelected)} ${recheiosLabelLower}(s)` : `Escolha ao menos um ${recheiosLabelLower}`,
        description: msg,
        variant: 'destructive',
      })
      return
    }
    if (!customGroupsMaxOk) {
      const overGroup = customGroupsAvailable.find((group) => {
        const maxCap = getGroupSelectionMaxCap(group)
        if (maxCap == null) return false
        const itemIds = group.items.map((it: { id: string }) => it.id)
        const total = countSelectedUnitsInGroup(group.selectionType, itemIds, (id) =>
          group.selectionType === 'QUANTITY'
            ? Math.max(0, selectedExtraQty[id] ?? 0)
            : isExtraSelected(id)
              ? 1
              : 0
        )
        return total > maxCap
      })
      toast({
        title: 'Limite de opções',
        description: overGroup
          ? `Em "${overGroup.name}" você pode escolher no máximo ${getGroupSelectionMaxCap(overGroup)} unidade(s).`
          : 'Reduza a quantidade de complementos selecionados.',
        variant: 'destructive',
      })
      return
    }
    if (isBuildYourOwn && !customGroupsMinOk) {
      const missingGroup = selectedCustomGroupObjects.find(({ group, items }) => {
        const minRequired = group.minRequired != null && group.minRequired > 0 ? group.minRequired : 0
        const availableCount = customGroupsAvailable.find((g) => g.key === group.key)?.items.length ?? 0
        const effectiveMin = Math.min(minRequired, availableCount)
        const selectedCount =
          group.selectionType === 'QUANTITY'
            ? items.reduce((s: number, i: { quantity?: number }) => s + Math.max(1, i.quantity ?? 1), 0)
            : items.length
        return selectedCount < effectiveMin
      })
      const missingGroupAvailable = missingGroup
        ? (customGroupsAvailable.find((g) => g.key === missingGroup.group.key)?.items.length ?? 0)
        : 0
      const missingGroupEffectiveMin = missingGroup
        ? Math.min((missingGroup.group.minRequired ?? 0), missingGroupAvailable)
        : 0
      toast({
        title: 'Seleção incompleta',
        description: missingGroup ? `Escolha pelo menos ${missingGroupEffectiveMin} item(ns) em "${missingGroup.group.name}".` : 'Selecione os itens obrigatórios.',
        variant: 'destructive',
      })
      return
    }

    if (!tenant?.id) {
      toast({
        title: 'Erro',
        description: 'Erro ao identificar a loja. Recarregue a página.',
        variant: 'destructive',
      })
      return
    }

    if (pizzaPickingIncomplete) {
      toast({
        title: 'Montagem incompleta',
        description: !pizzaSizeSelected
          ? 'Escolha o tamanho da pizza. Depois preencha um sabor para cada parte.'
          : 'Escolha um sabor para cada parte da pizza. Em seguida você pode marcar os complementos.',
        variant: 'destructive',
      })
      return
    }

    if (
      !isBuildYourOwn &&
      selectedProduct.variants.length > 0 &&
      selectedVariants.length === 0
    ) {
      toast({
        title: 'Escolha o tamanho',
        description: 'Selecione uma variação (por exemplo, o tamanho) para continuar.',
        variant: 'destructive',
      })
      return
    }

    setIsAddingToCart(true)

    try {
      const variantObjects = (selectedProduct.variants || [])
        .filter((v: any) => selectedVariants.includes(v.id))
        .map((v: any) => ({
          id: v.id,
          name: v.name,
          price: v.price || 0,
          variantGroup: v.variantGroup ?? undefined,
        }))

      const rawRecheios = (selectedProduct.extras || [])
        .filter((e: any) => (e.kind === 'RECHEIO' || !e.kind) && !e.isOutOfStock && selectedExtras.includes(e.id))
        .map((e: any) => ({ id: e.id, name: e.name, price: e.price || 0 }))
      const rawAdicionais = (selectedProduct.extras || [])
        .filter((e: any) => e.kind === 'EXTRA' && !e.isOutOfStock && selectedExtras.includes(e.id))
        .map((e: any) => ({ id: e.id, name: e.name, price: e.price || 0 }))
      const rawCustomGroups = parseBuildGroupsFromProduct(selectedProduct).map((group) => ({
        group,
        items: (selectedProduct.extras || [])
          .filter(
            (e: any) =>
              e.kind === 'GROUP' &&
              normalizeOptionGroupKey(e.groupKey) === normalizeOptionGroupKey(group.key) &&
              !e.isOutOfStock &&
              isExtraSelected(e.id)
          )
          .map((e: any) => ({
            id: e.id,
            name: e.name,
            price: e.price || 0,
            chargeEvenIfIncluded: Boolean(e.chargeEvenIfIncluded),
            quantity: group.selectionType === 'QUANTITY' ? Math.max(1, selectedExtraQty[e.id] ?? 0) : 1,
            extraGroupLabel: group.name,
          })),
      }))
      const maxIncl = selectedProduct.buildYourOwnMaxRecheiosIncluded ?? null
      const pricePerExtra = selectedProduct.buildYourOwnPricePerExtraRecheio ?? 0
      const recheiosPrecificados = (isBuildYourOwn && maxIncl != null && maxIncl >= 1)
        ? applyGroupPricing(rawRecheios, shouldApplyIncludedRules, maxIncl, pricePerExtra)
        : rawRecheios
      const maxExtrasIncl = selectedProduct.buildYourOwnMaxExtrasIncluded ?? null
      const pricePerAdicional = selectedProduct.buildYourOwnPricePerExtraAdicional ?? 0
      const adicionaisPrecificados = (isBuildYourOwn && maxExtrasIncl != null && maxExtrasIncl >= 0)
        ? applyGroupPricing(rawAdicionais, shouldApplyIncludedRules, maxExtrasIncl, pricePerAdicional)
        : rawAdicionais
      const customPrecificados = rawCustomGroups.flatMap(({ group, items }) =>
        priceCustomGroupForCart(group, items, shouldApplyIncludedRules)
      )
      const extraObjects = [...recheiosPrecificados, ...adicionaisPrecificados, ...customPrecificados]

      const pizzaMultiAddReady =
        pizzaSlotCount > 1 &&
        pizzaSlotFlavors.every(Boolean) &&
        (allPizzaSlotsFilled || pizzaBrendiSlotsFilled)

      if (pizzaMultiAddReady) {
        const flavors = pizzaSlotFlavors.filter(Boolean) as MenuProduct[]
        const sizeName =
          pizzaSizeEntry?.sizeName ?? variantObjects[0]?.name ?? ''
        const mixSurcharge = computePizzaCategoryMixSurcharge(
          resolvePizzaFlavorCategoryNames(flavors),
          pizzaCategoryMixRules
        )
        const unitPrice =
          computePizzaMultiUnitPrice(flavors, sizeName, pricingModeCat) + mixSurcharge.amount
        const kitchenNote = formatPizzaKitchenNote(
          pizzaSlotCount,
          sizeName || '—',
          flavors,
          pricingModeCat,
          mixSurcharge.details
        )
        const pizzaProductLabel = selectedCategory?.pizzaMultiFlavorEnabled
          ? 'Pizza'
          : selectedCategory?.name?.trim() || 'Pizza'
        const displayName = formatPizzaMultiProductName(
          pizzaSlotCount,
          sizeName || '—',
          flavors.map((f) => f.name),
          pizzaProductLabel
        )
        const noteCombined = [kitchenNote, notes].filter(Boolean).join('\n\n')
        addItem({
          productId: selectedProduct.id,
          productName: displayName,
          productImage: flavors[0]?.image || undefined,
          price: 0,
          salesChannel: selectedProduct.salesChannel,
          partyUnitCount: selectedProduct.partyUnitCount ?? 1,
          variants: [],
          extras: extraObjects,
          notes: noteCombined || undefined,
          quantity: pizzaSizeCustomize ? pizzaCustomizeQty : 1,
          pizzaMultiFlavor: {
            slotCount: pizzaSlotCount,
            flavorProductIds: flavors.map((f) => f.id),
            sizeVariantName: sizeName || '—',
            pricingMode: pricingModeCat,
            unitPrice,
          },
        })

        resetPizzaEntryState()
        setSelectedProduct(null)
        setSelectedVariants([])
        setSelectedExtras([])
        setSelectedExtraQty({})
        setNotes('')
        setPizzaSlotCount(1)
        setPizzaSlotFlavors([])

        toast({
          title: 'Item adicionado! 🎉',
          description: `${displayName} foi adicionado ao carrinho.`,
          variant: 'default',
        })

        setTimeout(() => setIsAddingToCart(false), 300)
        return
      }

      if (pizzaSizeCustomize && pizzaBrendiSlotsFilled && pizzaSlotCount === 1) {
        const flavor = pizzaSlotFlavors[0] as MenuProduct
        const sizeName = pizzaSizeEntry?.sizeName ?? ''
        const vid =
          findVariantIdForSize(flavor, sizeName) || pizzaSizeEntry?.variantId || ''
        const variantObjectsSingle = vid
          ? [
              {
                id: vid,
                name: sizeName,
                price:
                  (flavor.variants || []).find((v) => v.id === vid)?.price ?? 0,
                variantGroup: 'tamanho' as const,
              },
            ]
          : []
        const displayName = sizeName
          ? `${selectedCategory?.name ?? 'Pizza'} (${sizeName}) — ${flavor.name}`
          : flavor.name
        addItem({
          productId: flavor.id,
          productName: displayName,
          productImage: flavor.image || undefined,
          price: Number(flavor.price || 0),
          salesChannel: flavor.salesChannel,
          partyUnitCount: flavor.partyUnitCount ?? 1,
          variants: variantObjectsSingle,
          extras: extraObjects,
          notes: notes || undefined,
          quantity: pizzaCustomizeQty,
        })
        resetPizzaEntryState()
        setSelectedProduct(null)
        setSelectedVariants([])
        setSelectedExtras([])
        setSelectedExtraQty({})
        setNotes('')
        toast({
          title: 'Item adicionado! 🎉',
          description: `${displayName} foi adicionado ao carrinho.`,
          variant: 'default',
        })
        setTimeout(() => setIsAddingToCart(false), 300)
        return
      }

      const selectedVariantRecord = (selectedProduct.variants || []).find((v: any) =>
        selectedVariants.includes(v.id)
      )
      const selectedVariantBulkGroup = resolveVariantBulkGroup(selectedVariantRecord)
      if (
        selectedVariantBulkGroup?.id &&
        isBulkFestaProduct &&
        !isValidBulkPartyQuantity(regularModalQty, festaMinQty, bulkQtyStep)
      ) {
        toast({
          title: 'Quantidade inválida',
          description: `Use no mínimo ${festaMinQty} unidades.`,
          variant: 'destructive',
        })
        setIsAddingToCart(false)
        return
      }
      const bulkPricingMeta =
        selectedVariantBulkGroup?.id
          ? {
              groupId: selectedVariantBulkGroup.id,
              mixFlavors: selectedVariantBulkGroup.mixFlavors !== false,
              tiers: parseQuantityUnitPriceTiers(
                selectedVariantBulkGroup.quantityPriceTiers
              ),
              flavorLimits: isSalgateria
                ? parseQuantityFlavorLimitTiers(
                    selectedVariantBulkGroup.quantityFlavorLimits
                  )
                : undefined,
              variantFallbackPrice: Number(selectedVariantRecord.price || 0),
            }
          : undefined

      const itemBasePrice = isBuildYourOwn
        ? (hasBasePrice ? Number(resolvedBuildBasePrice) : 0)
        : (selectedProduct.price || 0)

      const added = addItem({
        productId: selectedProduct.id,
        productName: selectedProduct.name,
        productImage: selectedProduct.image || undefined,
        price: itemBasePrice,
        salesChannel: selectedProduct.salesChannel,
        partyUnitCount: selectedVariantBulkGroup?.id ? 1 : selectedProduct.partyUnitCount ?? 1,
        bulkPricingMeta,
        variants: isBuildYourOwn ? [] : variantObjects,
        extras: extraObjects,
        notes: notes || undefined,
        quantity: showRegularModalQuantity ? regularModalQty : 1,
      })
      if (!added) {
        setIsAddingToCart(false)
        return
      }

      const productName = selectedProduct.name
      setSelectedProduct(null)
      setSelectedVariants([])
      setSelectedExtras([])
      setSelectedExtraQty({})
      setNotes('')
      setRegularModalQty(1)
      setBulkQtyDraft('1')
      setPizzaSlotCount(1)
      setPizzaSlotFlavors([])
      
      toast({
        title: 'Item adicionado! 🎉',
        description: `${productName} foi adicionado ao carrinho.`,
        variant: 'default',
      })
      
      setTimeout(() => {
        setBottomNavActive('cart')
        setIsAddingToCart(false)
      }, 300)
    } catch (error) {
      console.error('Erro ao adicionar ao carrinho:', error)
      setIsAddingToCart(false)
      toast({
        title: 'Erro ao adicionar',
        description: 'Não foi possível adicionar o item ao carrinho. Tente novamente.',
        variant: 'destructive',
      })
    }
  }

  const handleCheckout = () => {
    if (salgateriaModeEnabled && !salgateriaOrderMode) {
      setSalgateriaChoiceOpen(true)
      return
    }
    setShowCart(false)
    if (salgateriaModeEnabled && salgateriaOrderMode) {
      try {
        localStorage.setItem(salgateriaOrderModeKey(tenant.slug), salgateriaOrderMode)
      } catch {
        /* ignore */
      }
    }
    let digits = ''
    try {
      digits =
        normalizeDigits(localStorage.getItem(customerPhoneStorageKey(tenant.slug)) || '') ||
        (sessionStorage.getItem(sessionWaKey(tenant.slug)) || '') ||
        normalizeDigits(extractWaFromWindow() || '')
    } catch {
      /* ignore */
    }
    let path = `/${tenant.slug}/checkout`
    if (digits.length >= 10) {
      const enc = encodeURIComponent(digits)
      path += `?wa=${enc}#wa=${enc}`
    }
    router.push(path)
  }

  /** Em encomendas, a sacola abre para editar itens; no varejo segue direto ao checkout. */
  const handleOpenBag = () => {
    if (salgateriaModeEnabled && !salgateriaOrderMode) {
      setSalgateriaChoiceOpen(true)
      return
    }
    if (salgateriaModeEnabled && salgateriaOrderMode === 'PARTY_PREORDER') {
      setBottomNavActive('cart')
      setShowCart(true)
      return
    }
    handleCheckout()
  }

  // Tempo de entrega conforme config do lojista
  const minT = tenant.estimatedDeliveryMin ?? tenant.defaultEstimatedDeliveryMinutes
  const maxT = tenant.estimatedDeliveryMax ?? tenant.defaultEstimatedDeliveryMinutes
  const estimatedDeliveryTime =
    minT != null && maxT != null && minT !== maxT
      ? `${minT}min - ${maxT}min`
      : minT != null
        ? `${minT} min`
        : null
  const pickupMin =
    tenant.estimatedPickupMinutes ??
    tenant.defaultEstimatedPickupMinutes ??
    tenant.defaultEstimatedDeliveryMinutes
  const estimatedPickupTime = pickupMin != null ? `${pickupMin} min` : null

  // Tema do cardápio
  const theme = tenant.menuTheme || 'LIGHT'
  const isDark = theme === 'DARK'
  const isCustom = theme === 'CUSTOM'
  
  // Cores dinâmicas baseadas nas configurações do tenant
  const primaryColor = tenant.buttonColor || '#3b82f6' // Cor de destaque (botões)
  const bgColor = isDark ? '#0f0f0f' : (isCustom ? (tenant.primaryColor || '#ffffff') : '#ffffff')
  const textColor = isDark ? '#f5f5f5' : (isCustom ? (tenant.secondaryColor || '#1a1a1a') : '#1a1a1a')
  
  const cardBg = isDark ? '#1a1a1a' : '#ffffff'
  const cardBorder = isDark ? '#2a2a2a' : '#e5e5e5'
  const headerBg = isDark ? '#1a1a1a' : (isCustom ? (tenant.primaryColor || '#ffffff') : '#ffffff')
  const textPrimary = isDark ? '#f5f5f5' : (isCustom ? (tenant.secondaryColor || '#1a1a1a') : '#1a1a1a')
  const textSecondary = isDark ? '#a0a0a0' : '#6b7280'
  const borderColor = isDark ? '#2a2a2a' : '#e5e5e5'
  const bottomNavStyle = (item: 'home' | 'menu' | 'promos' | 'cart') => ({
    color: bottomNavActive === item ? primaryColor : textSecondary,
    backgroundColor: bottomNavActive === item ? `${primaryColor}14` : 'transparent',
  })

  // Estilos para o container principal
  const containerStyle = {
    backgroundColor: bgColor,
    color: textColor,
    backgroundImage: tenant.menuBackgroundImage 
      ? `url(${tenant.menuBackgroundImage})` 
      : undefined,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    backgroundAttachment: 'fixed' as const,
    backgroundRepeat: 'no-repeat' as const,
  }

  const headerCategoryTabs = useMemo(
    () =>
      filteredCategories.map((category) => ({
        id: category.id,
        name: category.name,
        count:
          'pizzaSizes' in category && category.pizzaSizes
            ? category.pizzaSizes.length
            : category.products.length,
      })),
    [filteredCategories]
  )

  const headerSearchProducts = useMemo(() => {
    if (!searchNormalized) return []
    return filteredCategories
      .flatMap((c) => c.products)
      .slice(0, 6)
      .map((p) => ({
        id: p.id,
        name: p.name,
        unavailable: p.availabilityUnavailable,
      }))
  }, [filteredCategories, searchNormalized])

  const mapProductToBrendiRow = useCallback(
    (product: MenuProduct) => {
      const priceInfo = getMenuProductCardPrice(product, hideZeroPricesOnMenu)
      const formatted = formatMenuProductCardPriceLabel(priceInfo)
      const detailLines: string[] = []
      const bulkVariant = (product.variants ?? []).find((v: any) => Boolean(resolveVariantBulkGroup(v)?.id))
      const bulkVariantGroup = resolveVariantBulkGroup(bulkVariant)
      const bulkTiers = bulkVariantGroup
        ? parseQuantityUnitPriceTiers(bulkVariantGroup.quantityPriceTiers)
        : []
      const hasBulkPricing = isSalgateria && bulkTiers.length > 0
      if (product.availabilityUnavailable) detailLines.push('Fora do horário')
      if (product.description?.trim()) {
        if (product.description.includes('\n')) {
          detailLines.push(
            ...product.description
              .split('\n')
              .map((l) => l.trim())
              .filter(Boolean)
          )
        } else {
          detailLines.push(product.description.trim())
        }
      }
      for (const badge of getProductBadges(product)) {
        if (!detailLines.includes(badge.label)) detailLines.push(badge.label)
      }
      const listPrice = getCatalogCompareListPrice(getDisplayPrice(product), product)
      if (listPrice != null && priceInfo.amount != null && listPrice > priceInfo.amount) {
        detailLines.push(`De ${formatCurrency(listPrice)}`)
      }
      if (isSalgateria && !detailLines.includes('Escolha o preparo')) {
        detailLines.push('Escolha o preparo')
      }
      if (isSalgateria && hasBulkPricing && !detailLines.includes('Monte pedido de festa')) {
        detailLines.push('Monte pedido de festa')
      }

      let priceLabel: string | undefined
      if (hasBulkPricing) {
        const minUnit = bulkTiers[0]?.unitPrice ?? 0
        priceLabel = minUnit > 0 ? `A partir de ${formatCurrency(minUnit)}/un` : 'Defina preço na aba Festa'
      } else if (priceInfo.hidden) {
        priceLabel = formatted ?? undefined
      } else {
        priceLabel = formatted ?? formatCurrency(getDisplayPrice(product))
      }
      if (priceInfo.hint === 'Monte') priceLabel = 'Monte do seu jeito'

      return {
        title: product.name,
        detailLines: detailLines.length > 0 ? detailLines : undefined,
        priceLabel: priceLabel ?? '',
        prefixFrom: priceInfo.prefixFrom,
        imageUrl: showProductImagesOnMenu ? product.image ?? null : null,
        disabled: isPaused || Boolean(product.availabilityUnavailable),
        onClick: () => {
          if (!isPaused && !product.availabilityUnavailable) setSelectedProduct(product)
        },
      }
    },
    [getProductBadges, hideZeroPricesOnMenu, isPaused, isSalgateria, showProductImagesOnMenu, resolveVariantBulkGroup]
  )

  const mapProductToPromoCard = useCallback(
    (product: MenuProduct) => {
      const row = mapProductToBrendiRow(product)
      const listPrice = getCatalogCompareListPrice(getDisplayPrice(product), product)
      const subtitle =
        product.description?.split('\n').map((l) => l.trim()).find(Boolean) ?? null
      return {
        title: product.name,
        subtitle,
        priceLabel: row.priceLabel,
        comparePriceLabel:
          listPrice != null && row.priceLabel
            ? formatCurrency(listPrice)
            : null,
        imageUrl: row.imageUrl,
        disabled: row.disabled,
        onClick: row.onClick,
      }
    },
    [mapProductToBrendiRow]
  )

  const welcomePopupSettings = useMemo(
    () => parseMenuWelcomePopupSettings(tenant.menuWelcomePopupSettings),
    [tenant.menuWelcomePopupSettings]
  )

  const welcomePopupProducts = useMemo(() => {
    if (!welcomePopupSettings.enabled || welcomePopupSettings.productIds.length === 0) return []
    const byId = new Map(categories.flatMap((c) => c.products).map((p) => [p.id, p]))
    return welcomePopupSettings.productIds
      .map((id) => byId.get(id))
      .filter((p): p is MenuProduct => Boolean(p))
      .map((product) => ({
        id: product.id,
        ...mapProductToPromoCard(product),
        onSelect: () => {
          if (!isPaused && !product.availabilityUnavailable) setSelectedProduct(product)
        },
      }))
  }, [
    welcomePopupSettings.enabled,
    welcomePopupSettings.productIds,
    categories,
    mapProductToPromoCard,
    isPaused,
  ])

  return (
    <>
      {salgateriaModeEnabled && salgateriaChoiceOpen ? (
        <div
          className="fixed inset-0 z-[1000] flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Escolha como deseja pedir"
        >
          <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl dark:bg-gray-900">
            <div className="px-5 pb-4 pt-5 text-white" style={{ backgroundColor: primaryColor }}>
              <p className="text-xs font-semibold uppercase tracking-wide text-white/80">Salgateria</p>
              <h2 className="mt-1 text-xl font-bold">
                {tenant.salgateriaChoiceTitle?.trim() || 'Como você deseja pedir?'}
              </h2>
              <p className="mt-1 text-sm text-white/90">
                {tenant.salgateriaChoiceSubtitle?.trim() ||
                  'Escolha uma opção para organizarmos o cardápio e o checkout.'}
              </p>
            </div>
            <div className="grid gap-3 p-4">
              <SalgateriaChoiceCard
                onClick={() => chooseSalgateriaMode('RETAIL')}
                image={tenant.salgateriaRetailImage}
                icon={<ShoppingCart className="mt-0.5 h-5 w-5 shrink-0 text-orange-500" />}
                accentClass="hover:border-orange-300 hover:bg-orange-50 dark:hover:border-orange-500/60 dark:hover:bg-orange-500/10"
                title={tenant.salgateriaRetailLabel?.trim() || 'Comprar agora'}
                description={
                  tenant.salgateriaRetailDescription?.trim() ||
                  'Para coxinhas, pastéis, bebidas e pedidos de pronta entrega.'
                }
              />
              <SalgateriaChoiceCard
                onClick={() => chooseSalgateriaMode('PARTY_PREORDER')}
                image={tenant.salgateriaPartyImage}
                icon={<Gift className="mt-0.5 h-5 w-5 shrink-0 text-blue-500" />}
                accentClass="hover:border-blue-300 hover:bg-blue-50 dark:hover:border-blue-500/60 dark:hover:bg-blue-500/10"
                title={tenant.salgateriaPartyLabel?.trim() || 'Encomendar para festa'}
                description={
                  tenant.salgateriaPartyDescription?.trim() ||
                  'Para mini salgados, centos, kits festa e pedidos agendados.'
                }
              />
              {showSalgateriaContactCard ? (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 dark:border-emerald-500/40 dark:bg-emerald-500/10">
                  <div className="flex items-start gap-3">
                    <Phone className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-gray-900 dark:text-white">
                        {tenant.salgateriaContactLabel?.trim() || 'Agendar por WhatsApp'}
                      </p>
                      <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
                        {tenant.salgateriaContactDescription?.trim() ||
                          'Em alguns horários, encomendas são exclusivas por este contato.'}
                      </p>
                      <p className="mt-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                        {formatBrazilPhoneForInput(salgateriaContactPhone) || salgateriaContactPhone}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {(salgateriaContactAction === 'WHATSAPP' ||
                          salgateriaContactAction === 'BOTH') && (
                          <button
                            type="button"
                            onClick={() => openSalgateriaContact('WHATSAPP')}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            WhatsApp
                          </button>
                        )}
                        {(salgateriaContactAction === 'CALL' ||
                          salgateriaContactAction === 'BOTH') && (
                          <button
                            type="button"
                            onClick={() => openSalgateriaContact('CALL')}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
                          >
                            <Phone className="h-3.5 w-3.5" />
                            Ligar
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
      <div
        className="relative min-h-screen pb-20 transition-colors duration-300 sm:pb-0"
        style={{
          ...containerStyle,
          backgroundColor: tenant.menuBackgroundImage
            ? containerStyle.backgroundColor
            : isDark
              ? '#0f172a'
              : '#f5f5f5',
        }}
      >
        {/* Overlay para legibilidade se tiver imagem de fundo */}
        {tenant.menuBackgroundImage && (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-0" />
        )}

        <div className="relative z-10">
          <PublicMenuBrendiThemeProvider isDark={isDark}>
          {categories.length > 0 && (
            <PublicMenuBrendiHeader
              tenant={tenant}
              isDark={isDark}
              primaryColor={primaryColor}
              estimatedDeliveryTime={estimatedDeliveryTime}
              estimatedPickupTime={estimatedPickupTime}
              isClosed={isClosed}
              operatingStatus={operatingStatus}
              itemCount={itemCount}
              searchOpen={searchOpen}
              onToggleSearch={() => {
                setSearchOpen(true)
                setTimeout(() => searchInputRef.current?.focus(), 50)
              }}
              searchTerm={searchTerm}
              onSearchTermChange={setSearchTerm}
              searchInputRef={searchInputRef}
              searchNormalized={searchNormalized}
              categoryTabs={headerCategoryTabs}
              showOffersTab={promotions.length > 0}
              offersCount={promotions.length}
              activeMenuSection={activeMenuSection}
              onScrollToSection={scrollToMenuTarget}
              onOffersClick={() =>
                scrollToMenuTarget('menu-offers-promotions', 'menu-offers-promotions')
              }
              onShare={handleShareMenu}
              onOpenCart={handleOpenBag}
              onLoginClick={() => requireCustomerIdentity('orders')}
              popularQuickLinks={[]}
              searchQuickCategories={headerCategoryTabs}
              searchResultProducts={headerSearchProducts}
              onSearchPickProduct={(productId) => {
                const product = categories
                  .flatMap((c) => c.products)
                  .find((p) => p.id === productId)
                if (product && !product.availabilityUnavailable) {
                  setSearchOpen(false)
                  setSearchTerm('')
                  setSelectedProduct(product)
                }
              }}
            />
          )}

          {/* Menu Principal — coluna central estilo Brendi (fundo contínuo, sem faixas entre categorias) */}
          <PublicMenuBrendiMenuSurface
            as="main"
            className="mx-auto w-full max-w-2xl pb-6"
          >
            {!isClosed && !isPaused && operatingStatus?.serviceModeMessage && (
              <div
                className="mb-6 rounded-xl border p-4 text-sm font-medium"
                style={{
                  backgroundColor: isDark ? 'rgba(30,41,59,0.7)' : 'rgba(219,234,254,0.45)',
                  borderColor: isDark ? 'rgba(96,165,250,0.35)' : 'rgba(59,130,246,0.3)',
                  color: isDark ? '#dbeafe' : '#1d4ed8',
                }}
              >
                {operatingStatus.serviceModeMessage}
              </div>
            )}
            {isClosed && allowPartyOrderWhileClosed && !isPaused && (
              <div
                className="mb-6 rounded-xl border p-4 text-sm font-medium"
                style={{
                  backgroundColor: isDark ? 'rgba(69,26,3,0.45)' : 'rgba(255,251,235,0.95)',
                  borderColor: isDark ? 'rgba(251,191,36,0.4)' : 'rgba(245,158,11,0.45)',
                  color: isDark ? '#fde68a' : '#92400e',
                }}
              >
                A loja está fechada agora, mas você pode montar a encomenda e agendar para um dia e
                horário em que estivermos abertos.
              </div>
            )}
            {/* Mensagem de Loja Pausada */}
            {isPaused && (
              <div 
                className="mb-10 border-l-8 border-yellow-400 p-6 rounded-3xl transition-colors shadow-xl backdrop-blur-md"
                style={{
                  backgroundColor: isDark ? 'rgba(254, 240, 138, 0.05)' : 'rgba(254, 240, 138, 0.3)',
                }}
              >
                <div className="flex items-center">
                  <div className="flex-shrink-0 bg-yellow-400 p-3 rounded-2xl shadow-lg">
                    <Clock className="h-6 w-6 text-yellow-900" />
                  </div>
                  <div className="ml-5">
                    <h3 className="text-lg font-black" style={{ color: isDark ? '#fef08a' : '#854d0e' }}>Loja Pausada</h3>
                    <p 
                      className="text-sm font-medium mt-1 opacity-80"
                      style={{ color: isDark ? '#fef08a' : '#854d0e' }}
                    >
                      Você pode visualizar o cardápio, mas não é possível fazer pedidos agora.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Promoções — carrossel horizontal no topo do cardápio */}
            {promotions.length > 0 && (
              <PublicMenuBrendiSection id="menu-offers-promotions">
                <PublicMenuBrendiCategoryTitle name="Promoções do dia" />
                <PublicMenuBrendiPromoCarousel>
                  {promotions.map((product) => (
                    <PublicMenuBrendiPromoCard
                      key={product.id}
                      {...mapProductToPromoCard(product)}
                    />
                  ))}
                </PublicMenuBrendiPromoCarousel>
              </PublicMenuBrendiSection>
            )}

            {/* Filtros por Tags */}
            {allTags.length > 0 && (
              <div className="mb-6 overflow-x-auto pb-2 scrollbar-hide">
                <div className="flex items-center gap-2 min-w-max">
                  <button
                    onClick={() => setSelectedTag(null)}
                    className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                      selectedTag === null
                        ? 'text-white shadow-xl scale-105'
                        : isDark
                        ? 'bg-gray-800/80 text-gray-400 hover:bg-gray-700 border border-white/5'
                        : 'bg-white text-gray-600 hover:bg-gray-50 border border-gray-100'
                    }`}
                    style={selectedTag === null ? { backgroundColor: primaryColor } : {}}
                  >
                    TUDO
                  </button>
                  {allTags.map((tag) => (
                    <button
                      key={tag}
                      onClick={() => setSelectedTag(selectedTag === tag ? null : tag)}
                      className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all uppercase ${
                        selectedTag === tag
                          ? 'text-white shadow-xl scale-105'
                          : isDark
                          ? 'bg-gray-800/80 text-gray-400 hover:bg-gray-700 border border-white/5'
                          : 'bg-white text-gray-600 hover:bg-gray-50 border border-gray-100'
                      }`}
                      style={selectedTag === tag ? { backgroundColor: primaryColor } : {}}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Categorias e Produtos */}
            {filteredCategories.length === 0 ? (
              <div className="text-center py-32 bg-white/5 backdrop-blur-sm rounded-[3rem] border-2 border-dashed border-white/10">
                <div className="max-w-md mx-auto">
                  <div className="text-9xl mb-8 animate-bounce">🍽️</div>
                  <h3 
                    className="text-3xl font-black mb-4 transition-colors"
                    style={{ color: textPrimary }}
                  >
                    Cardápio em Preparo
                  </h3>
                  <p 
                    className="text-lg font-medium opacity-60 transition-colors"
                    style={{ color: textSecondary }}
                  >
                    Estamos selecionando as melhores delícias para você. Volte em instantes!
                  </p>
                </div>
              </div>
            ) : (
              <div>
                {filteredCategories.map((category, categoryIndex) => {
                  const pizzaSizes =
                    'pizzaSizes' in category && category.pizzaSizes ? category.pizzaSizes : null
                  const showCategoryDivider = categoryIndex > 0 || promotions.length > 0

                  return (
                  <PublicMenuBrendiSection
                    key={category.id}
                    id={`category-${category.id}`}
                    showDivider={showCategoryDivider}
                  >
                    <PublicMenuBrendiCategoryTitle name={category.name} />
                    {category.description ? (
                      <p
                        className={cn(
                          '-mt-3 mb-0 px-5 pb-4 text-center text-[13px] leading-[1.35] sm:px-6',
                          isDark ? 'text-gray-400' : 'text-[#8b8b8b]'
                        )}
                      >
                        {category.description}
                      </p>
                    ) : null}

                    {salgateriaWizardEnabled &&
                    categorySupportsFestaBuilder(category.products, fallbackBulkGroups) ? (
                      <div className="px-5 pb-4 sm:px-6">
                        <button
                          type="button"
                          onClick={() => setFestaBuilderCategory(category)}
                          className="w-full rounded-2xl border-2 px-4 py-4 text-left transition-colors"
                          style={{
                            borderColor: primaryColor,
                            backgroundColor: isDark ? `${primaryColor}18` : `${primaryColor}10`,
                          }}
                        >
                          <p className="text-sm font-bold" style={{ color: primaryColor }}>
                            Montar pedido de festa
                          </p>
                          <p className="mt-1 text-xs" style={{ color: textSecondary }}>
                            Digite a quantidade (mín. {festaMinQty}), escolha Cru ou Frito e
                            distribua os sabores.
                          </p>
                        </button>
                      </div>
                    ) : null}

                    {pizzaSizes ? (
                      <PublicMenuBrendiProductList>
                        {pizzaSizes.map((sizeItem) => (
                          <PublicMenuBrendiRow
                            key={sizeItem.id}
                            title={sizeItem.sizeName}
                            detailLines={sizeItem.detailLines}
                            priceLabel={formatCurrency(sizeItem.minPrice)}
                            imageUrl={sizeItem.image}
                            disabled={isPaused}
                            onClick={() => handlePizzaSizeClick(category, sizeItem)}
                          />
                        ))}
                      </PublicMenuBrendiProductList>
                    ) : (
                      <PublicMenuBrendiProductList>
                        {category.products.map((product) => (
                          <PublicMenuBrendiRow
                            key={product.id}
                            {...mapProductToBrendiRow(product)}
                          />
                        ))}
                      </PublicMenuBrendiProductList>
                    )}
                  </PublicMenuBrendiSection>
                  )
                })}
              </div>
            )}
          </PublicMenuBrendiMenuSurface>

          {/* Footer */}
          <footer 
            className="mt-20 transition-colors border-t-2"
            style={{
              backgroundColor: isDark ? '#050505' : '#f9fafb',
              color: textPrimary,
              borderColor: borderColor
            }}
          >
            <div className="max-w-6xl mx-auto px-4 py-12 sm:py-16 text-center">
              <div className="mb-8 flex justify-center">
                {tenant.logo && (
                  <div className="relative h-16 w-16 sm:h-20 sm:w-20 rounded-full overflow-hidden shadow-xl border-2 sm:border-4 border-white/20 dark:border-gray-700/50 grayscale opacity-50 hover:grayscale-0 hover:opacity-90 transition-all duration-500">
                    <Image src={tenant.logo} alt={tenant.name} fill className="object-cover scale-105" />
                  </div>
                )}
              </div>
              <p className="text-base sm:text-lg font-bold tracking-tight uppercase opacity-80">
                {tenant.name}
              </p>
              <p className="text-sm mt-3 font-medium opacity-50">
                © {new Date().getFullYear()} • Todos os direitos reservados
              </p>
              <div 
                className="mt-8 pt-8 flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-6"
                style={{ borderColor: borderColor, borderTopWidth: 1 }}
              >
                <a 
                  href="https://wa.me/5587991206557"
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="text-xs sm:text-sm font-semibold underline underline-offset-4 opacity-90 hover:opacity-100 transition-opacity"
                  style={{ color: textPrimary }}
                >
                  R S SOLUÇÕES TECNOLÓGICAS LTDA
                </a>
                <p 
                  className="text-xs font-medium opacity-50"
                  style={{ color: textSecondary }}
                >
                  CNPJ: 65.180.729/0001-32
                </p>
              </div>
            </div>
          </footer>
          </PublicMenuBrendiThemeProvider>
        </div>
      </div>

      {welcomePopupSettings.enabled && welcomePopupProducts.length > 0 ? (
        <PublicMenuWelcomePopup
          tenantSlug={tenant.slug}
          settings={welcomePopupSettings}
          products={welcomePopupProducts}
          accentColor={tenant.buttonColor || tenant.primaryColor}
        />
      ) : null}

      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t px-3 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2 shadow-[0_-8px_24px_rgba(15,23,42,0.12)] backdrop-blur-xl sm:hidden"
        style={{
          backgroundColor: isDark ? 'rgba(15,15,15,0.95)' : 'rgba(255,255,255,0.95)',
          borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)',
        }}
      >
        <div className="mx-auto grid max-w-md grid-cols-4 gap-1">
          <button
            type="button"
            onClick={() => {
              setBottomNavActive('home')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            className="flex flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-[10px] font-semibold"
            style={bottomNavStyle('home')}
          >
            <Home className="h-5 w-5" />
            Início
          </button>
          <button
            type="button"
            onClick={() => {
              setBottomNavActive('menu')
              scrollToMenuTarget(
                filteredCategories[0]
                  ? `category-${filteredCategories[0].id}`
                  : 'menu-offers-promotions',
                filteredCategories[0]?.id ?? 'menu-offers-promotions'
              )
            }}
            className="flex flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-[10px] font-semibold"
            style={bottomNavStyle('menu')}
          >
            <Package className="h-5 w-5" />
            Cardápio
          </button>
          <button
            type="button"
            onClick={openCustomerPromosPanel}
            className="relative flex flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-[10px] font-semibold"
            style={bottomNavStyle('promos')}
          >
            <Gift className="h-5 w-5" />
            Promos
          </button>
          <button
            type="button"
            onClick={() => {
              setBottomNavActive('cart')
              handleOpenBag()
            }}
            className="relative flex flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-[10px] font-semibold"
            style={bottomNavStyle('cart')}
          >
            {itemCount > 0 && (
              <span className="absolute right-5 top-0 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-black text-white">
                {Math.min(itemCount, 9)}
              </span>
            )}
            <ShoppingCart className="h-5 w-5" />
            <span>{itemCount > 0 ? formatCurrency(cart.subtotal) : 'Carrinho'}</span>
          </button>
        </div>
      </nav>

      {identityPromptFor && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <form
            onSubmit={handleIdentitySubmit}
            className="w-full max-w-md rounded-t-3xl p-5 shadow-2xl sm:rounded-3xl sm:p-6"
            style={{ backgroundColor: cardBg, color: textPrimary }}
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <div
                  className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl"
                  style={{ backgroundColor: `${primaryColor}18`, color: primaryColor }}
                >
                  <User className="h-5 w-5" />
                </div>
                <h2 className="text-xl font-black tracking-tight">
                  Identifique-se
                </h2>
                <p className="mt-1 text-sm leading-relaxed" style={{ color: textSecondary }}>
                  Informe seus dados para localizarmos seus pedidos e enviar atualizações de status.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIdentityPromptFor(null)
                  setIdentityError('')
                }}
                className="rounded-full p-2 opacity-60 transition hover:opacity-100"
                aria-label="Fechar identificação"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-sm font-bold">Seu número de WhatsApp</span>
                <input
                  type="tel"
                  inputMode="tel"
                  value={identityPhone}
                  onChange={(event) => setIdentityPhone(formatBrazilPhoneForInput(event.target.value))}
                  placeholder="(__) _____-____"
                  className="h-12 w-full rounded-xl border px-4 text-base font-semibold outline-none transition focus:ring-2"
                  style={{
                    borderColor: identityError && normalizeDigits(identityPhone).length < 10 ? '#dc2626' : borderColor,
                    backgroundColor: isDark ? '#111827' : '#ffffff',
                    color: textPrimary,
                  }}
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-sm font-bold">Seu nome e sobrenome</span>
                <input
                  type="text"
                  value={identityName}
                  onChange={(event) => setIdentityName(event.target.value)}
                  placeholder="Nome e sobrenome"
                  className="h-12 w-full rounded-xl border px-4 text-base font-semibold outline-none transition focus:ring-2"
                  style={{
                    borderColor: identityError && identityName.trim().length < 2 ? '#dc2626' : borderColor,
                    backgroundColor: isDark ? '#111827' : '#ffffff',
                    color: textPrimary,
                  }}
                />
              </label>
            </div>

            {identityError && (
              <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
                {identityError}
              </p>
            )}

            <Button
              type="submit"
              className="mt-5 h-12 w-full rounded-xl text-base font-black text-white"
              style={{ backgroundColor: primaryColor }}
            >
              Avançar
            </Button>

            <p className="mt-4 text-center text-xs leading-relaxed" style={{ color: textSecondary }}>
              Seus dados ficam salvos apenas para esta loja e ajudam no acompanhamento dos pedidos.
            </p>
          </form>
        </div>
      )}

      <PizzaFlavorCountModal
        open={pizzaFlavorCountOpen}
        categoryName={pizzaPendingSize?.category.name ?? 'Pizza'}
        sizeName={pizzaPendingSize?.size.sizeName ?? ''}
        maxSlots={pizzaPendingSize?.size.maxFlavorSlots ?? 2}
        merchantMaxSlots={pizzaPendingSize?.category.pizzaMultiFlavorMaxSlots}
        primaryColor={primaryColor}
        isDark={isDark}
        cardBg={cardBg}
        textPrimary={textPrimary}
        textSecondary={textSecondary}
        borderColor={borderColor}
        onClose={() => {
          setPizzaFlavorCountOpen(false)
          setPizzaPendingSize(null)
        }}
        onSelect={(slotCount) => {
          if (!pizzaPendingSize) return
          const capped = Math.min(
            pizzaPendingSize.size.maxFlavorSlots,
            slotCount
          ) as 1 | 2 | 3
          beginPizzaCustomization(pizzaPendingSize.category, pizzaPendingSize.size, capped)
          setPizzaFlavorCountOpen(false)
          setPizzaPendingSize(null)
        }}
      />

      {/* Pizza — personalização tela cheia (estilo Brendi) */}
      {selectedProduct && pizzaSizeCustomize && (
        <div
          className="fixed inset-0 z-50 flex flex-col"
          style={{ backgroundColor: isDark ? '#0f172a' : '#f5f5f5' }}
        >
          <header
            className="shrink-0 border-b px-3 py-3 font-sans antialiased"
            style={{
              borderColor: isDark ? '#374151' : '#ebebeb',
              backgroundColor: cardBg,
              fontFamily:
                'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
            }}
          >
            <div className="mx-auto flex max-w-2xl items-center gap-3">
              <button
                type="button"
                onClick={closeProductModal}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors"
                style={{ borderColor, color: textPrimary, backgroundColor: isDark ? '#111827' : '#fff' }}
                aria-label="Voltar"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <div className="min-w-0 flex-1">
                <h1
                  className="truncate text-[15px] font-semibold leading-[1.25]"
                  style={{ color: isDark ? '#f5f5f5' : '#1a1a1a' }}
                >
                  {selectedCategory?.name ?? 'Pizza'}
                </h1>
                <p
                  className="truncate text-[13px] font-normal leading-[1.35]"
                  style={{ color: isDark ? '#9ca3af' : '#8b8b8b' }}
                >
                  {pizzaSizeEntry?.sizeName}
                  {pizzaSlotCount > 1
                    ? ` — ${pizzaSlotCount} sabores`
                    : pizzaSlotCount === 1
                      ? ' — 1 sabor'
                      : ''}
                </p>
              </div>
            </div>
          </header>

          <div className="mx-auto w-full max-w-2xl flex-1 overflow-y-auto">
            <PizzaBrendiCustomizer
              primaryColor={primaryColor}
              isDark={isDark}
              textPrimary={textPrimary}
              textSecondary={textSecondary}
              borderColor={borderColor}
              cardBg={cardBg}
              slotCount={pizzaSlotCount}
              chosenSizeName={pizzaSizeEntry?.sizeName ?? ''}
              flavorGroups={pizzaFlavorPickGroups}
              slotFlavors={pizzaSlotFlavors}
              onToggleFlavor={(f) => togglePizzaBrendiFlavor(f as MenuProduct)}
              optionGroups={customGroupsWithItems.filter((g) => g.items.length > 0)}
              selectedExtras={selectedExtras}
              onSelectExtra={(group, extraId, checked) => {
                const g = group as (typeof customGroupsWithItems)[0]
                if (isSingleChoiceGroup(g)) {
                  if (!checked) {
                    setSelectedExtras((prev) => prev.filter((id) => id !== extraId))
                    return
                  }
                  const groupIds = g.items.map((it: { id: string }) => it.id)
                  const cleared = selectedExtras.filter((id) => !groupIds.includes(id))
                  setSelectedExtras([...cleared, extraId])
                  return
                }
                const selectedInGroup = g.items.filter((it: { id: string }) =>
                  selectedExtras.includes(it.id)
                ).length
                const maxCap = getGroupSelectionMaxCap(g)
                if (checked && !selectedExtras.includes(extraId) && maxCap != null && selectedInGroup >= maxCap) {
                  return
                }
                setSelectedExtras((prev) =>
                  checked ? [...prev, extraId] : prev.filter((id) => id !== extraId)
                )
              }}
              isSingleChoiceGroup={(group) =>
                isSingleChoiceGroup(group as (typeof customGroupsWithItems)[0])
              }
              isExtraSelected={isExtraSelected}
              notes={notes}
              onNotesChange={setNotes}
              searchTerm={pizzaCustomizeSearch}
              onSearchTermChange={setPizzaCustomizeSearch}
              showProductImages={showProductImagesOnMenu}
            />
          </div>

          <footer
            className="shrink-0 border-t px-4 py-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)]"
            style={{ borderColor, backgroundColor: cardBg }}
          >
            <div className="mx-auto flex max-w-2xl items-center gap-3">
              <div
                className="flex shrink-0 items-center rounded-xl border"
                style={{ borderColor, backgroundColor: isDark ? '#111827' : '#fff' }}
              >
                <button
                  type="button"
                  onClick={() => setPizzaCustomizeQty((q) => Math.max(1, q - 1))}
                  className="flex h-11 w-11 items-center justify-center"
                  style={{ color: primaryColor }}
                  aria-label="Diminuir quantidade"
                >
                  <Minus className="h-5 w-5" />
                </button>
                <span
                  className="min-w-[2rem] text-center text-base font-bold tabular-nums"
                  style={{ color: textPrimary }}
                >
                  {pizzaCustomizeQty}
                </span>
                <button
                  type="button"
                  onClick={() => setPizzaCustomizeQty((q) => q + 1)}
                  className="flex h-11 w-11 items-center justify-center"
                  style={{ color: primaryColor }}
                  aria-label="Aumentar quantidade"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>
              <Button
                type="button"
                onClick={(e) => {
                  e.preventDefault()
                  void handleAddToCart()
                }}
                disabled={
                  isAddingToCart ||
                  isPaused ||
                  orderingBlockedByClosedHours ||
                  pizzaPickingIncomplete
                }
                className="h-12 min-w-0 flex-1 rounded-xl text-base font-bold text-white disabled:opacity-60"
                style={{
                  backgroundColor:
                    pizzaPickingIncomplete || isPaused || orderingBlockedByClosedHours
                      ? '#9ca3af'
                      : primaryColor,
                }}
              >
                {isAddingToCart ? (
                  <>
                    <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
                    Adicionando...
                  </>
                ) : (
                  `Adicionar ${formatCurrency(selectedProductPreviewTotal ?? 0)}`
                )}
              </Button>
            </div>
          </footer>
        </div>
      )}

      <PublicMenuFloatingCartBar
        visible={!selectedProduct && itemCount > 0}
        subtotal={cart.subtotal}
        primaryColor={primaryColor}
        onOpen={handleOpenBag}
      />

      {/* Modal de Produto — produtos normais e pizza legado */}
      {selectedProduct && !pizzaSizeCustomize && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-end justify-center p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div 
            className="w-full max-w-lg max-h-[92dvh] flex flex-col overflow-hidden rounded-t-3xl transition-all duration-300 shadow-2xl sm:max-h-[90vh] sm:rounded-2xl"
            style={{ backgroundColor: cardBg }}
          >
            {/* Cabeçalho do modal: pizza multi-sabor → sem foto, cabeçalho compacto fixo */}
            {showPizzaWizard ? (
              <div
                className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 border-b"
                style={{ borderColor, backgroundColor: cardBg }}
              >
                <div className="min-w-0 flex-1">
                  <div className="mb-0.5 flex flex-wrap gap-1">
                    {getProductBadges(selectedProduct).map((badge) => (
                      <span
                        key={badge.label}
                        className="rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wide"
                        style={{
                          backgroundColor: badge.tone === 'promo' ? 'rgba(220,38,38,0.12)' : `${primaryColor}18`,
                          color: badge.tone === 'promo' ? '#dc2626' : primaryColor,
                        }}
                      >
                        {badge.label}
                      </span>
                    ))}
                  </div>
                  <h2 className="text-lg font-black leading-tight truncate" style={{ color: textPrimary }}>
                    {pizzaSizeEntry && selectedCategory
                      ? selectedCategory.name
                      : selectedProduct.name}
                  </h2>
                  {pizzaSizeEntry ? (
                    <p className="text-sm font-medium truncate" style={{ color: textSecondary }}>
                      {pizzaSizeEntry.sizeName}
                      {pizzaSlotCount > 1 ? ` · ${pizzaSlotCount} sabores` : ''}
                    </p>
                  ) : null}
                  {selectedProductPreviewTotal != null && (
                    <p className="text-sm font-bold" style={{ color: primaryColor }}>
                      {selectedProduct.variants?.length > 0 && selectedVariants.length === 0 ? 'A partir de ' : ''}
                      {formatCurrency(selectedProductPreviewTotal)}
                    </p>
                  )}
                </div>
                <button
                  onClick={closeProductModal}
                  className="shrink-0 flex h-8 w-8 items-center justify-center rounded-full transition-colors"
                  style={{ backgroundColor: isDark ? '#374151' : '#f3f4f6', color: textSecondary }}
                  aria-label="Fechar produto"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              /* Cabeçalho padrão com foto / carrossel da galeria */
              <div className="relative shrink-0">
                {selectedProductHasGallery ? (
                  <ProductGalleryCarousel
                    images={selectedProductGalleryImages}
                    alt={selectedProduct.name}
                    overlayClassName="bg-gradient-to-t from-black/70 via-black/20 to-transparent"
                  />
                ) : (
                  <div
                    className="h-20 w-full"
                    style={{ background: isDark ? 'linear-gradient(135deg,#111827,#1f2937)' : 'linear-gradient(135deg,#fff7ed,#ffedd5)' }}
                  />
                )}
                <button
                  onClick={closeProductModal}
                  className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white shadow-lg backdrop-blur-sm transition-transform hover:scale-105"
                  aria-label="Fechar produto"
                >
                  <X className="h-5 w-5" />
                </button>
                <div className={`${selectedProductHasGallery ? 'absolute bottom-0 left-0 right-0 p-5 text-white' : 'p-5'} `}>
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {getProductBadges(selectedProduct).map((badge) => (
                      <span
                        key={badge.label}
                        className="rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wide"
                        style={{
                          backgroundColor: selectedProductHasGallery
                            ? 'rgba(255,255,255,0.18)'
                            : badge.tone === 'promo'
                              ? 'rgba(220,38,38,0.12)'
                              : `${primaryColor}18`,
                          color: selectedProductHasGallery
                            ? '#ffffff'
                            : badge.tone === 'promo'
                              ? '#dc2626'
                              : primaryColor,
                        }}
                      >
                        {badge.label}
                      </span>
                    ))}
                  </div>
                  <h2 className="text-2xl font-black leading-tight tracking-tight sm:text-3xl">
                    {selectedProduct.name}
                  </h2>
                  {selectedProductPreviewTotal != null && (
                    <p className="mt-1 text-lg font-black" style={{ color: selectedProductHasGallery ? '#ffffff' : primaryColor }}>
                      {selectedProduct.variants?.length > 0 && selectedVariants.length === 0 ? 'A partir de ' : ''}
                      {formatCurrency(selectedProductPreviewTotal)}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* ── PIZZA MULTI-SABOR: wizard ocupa toda a altura, sem scroll externo ── */}
            {showPizzaWizard && selectedProduct && !pizzaSizeCustomize && (
              <PizzaMenuWizard
                key={`${selectedProduct.id}-${pizzaSizeEntry?.sizeName ?? ''}-${pizzaSlotCount}`}
                variant="fullscreen"
                primaryColor={primaryColor}
                borderColor={borderColor}
                textPrimary={textPrimary}
                textSecondary={textSecondary}
                isDark={isDark}
                anchorProduct={selectedProduct}
                pizzaFlavorPickGroups={pizzaFlavorPickGroups}
                pricingMode={pricingModeCat}
                maxSlots={pizzaMultiFlavorMax}
                slotCount={pizzaSlotCount}
                onSlotCountChange={(n) => setPizzaSlotCount(n)}
                slotFlavors={pizzaSlotFlavors}
                onSlotFlavorChange={(slotIndex, flavor) => {
                  if (pizzaSizeEntry && slotIndex === 0 && flavor) {
                    const vid =
                      findVariantIdForSize(flavor as MenuProduct, pizzaSizeEntry.sizeName) ||
                      pizzaSizeEntry.variantId
                    setSelectedProduct(flavor)
                    if (vid) setSelectedVariants([vid])
                    setPizzaSlotFlavors([flavor as MenuProduct])
                    return
                  }
                  setPizzaSlotFlavors((prev) => {
                    const next: Array<MenuProduct | null> = []
                    for (let i = 0; i < pizzaSlotCount; i += 1) {
                      if (i === 0) next.push(selectedProduct)
                      else if (i === slotIndex) next.push(flavor as MenuProduct)
                      else next.push(prev[i] ?? null)
                    }
                    return next
                  })
                }}
                chosenSizeName={pizzaSizeEntry?.sizeName || pizzaChosenSizeName}
                hasSizeVariants={pizzaHasSizeVariants && !pizzaSizeEntry}
                sizeSelected={pizzaSizeSelected}
                selectedVariantIds={selectedVariants}
                onSelectVariant={(variantId) => setSelectedVariants([variantId])}
                onWizardComplete={() => { /* fullscreen: nada a fazer, footer já está visível */ }}
                skipPartsStep={Boolean(pizzaSizeEntry)}
                singleFlavorPick={Boolean(pizzaSizeEntry && pizzaSlotCount === 1)}
                brendiStyle={Boolean(pizzaSizeEntry)}
                wizardTitle={selectedCategory?.name}
                hasExtrasStep={customGroupsWithItems.some((g) => g.items.length > 0)}
                renderExtrasContent={() => (
                  <div className="space-y-2">
                    {customGroupsWithItems.filter((g) => g.items.length > 0).map((group) => (
                      <div key={group.key}>
                        <p className="text-sm font-bold mb-2" style={{ color: textPrimary }}>
                          {group.name}
                        </p>
                        {(group.minRequired && group.minRequired > 0) ||
                        getGroupSelectionMaxCap(group) != null ? (
                          <p className="text-xs mb-2 uppercase tracking-wide" style={{ color: textSecondary }}>
                            {group.minRequired && group.minRequired > 0 ? `Mínimo ${group.minRequired}. ` : ''}
                            {(() => {
                              const cap = getGroupSelectionMaxCap(group)
                              if (cap == null) return null
                              if (
                                group.maxIncluded != null &&
                                group.maxIncluded > 0 &&
                                group.pricePerExtra != null &&
                                Number(group.pricePerExtra) > 0 &&
                                cap === group.maxIncluded
                              ) {
                                return `Primeiros ${group.maxIncluded} inclusos`
                              }
                              return `Máximo ${cap}`
                            })()}
                          </p>
                        ) : null}
                        <div className="space-y-2">
                          {group.items.map((extra: any) => {
                            const isSelected = isExtraSelected(extra.id)
                            const selectedInWizardGroup = group.items.filter((it: any) =>
                              isExtraSelected(it.id)
                            ).length
                            const wizardMaxCap = getGroupSelectionMaxCap(group)
                            const wizardAtMax =
                              !isSingleChoiceGroup(group) &&
                              wizardMaxCap != null &&
                              selectedInWizardGroup >= wizardMaxCap &&
                              !isSelected
                            return (
                              <label
                                key={extra.id}
                                className={`flex items-center gap-3 rounded-xl border-2 px-4 py-3 transition-colors ${
                                  wizardAtMax ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
                                }`}
                                style={{
                                  borderColor: isSelected ? primaryColor : borderColor,
                                  backgroundColor: isSelected ? `${primaryColor}15` : isDark ? '#0f172a' : '#fff',
                                }}
                                onClick={(e) => {
                                  if (!isSingleChoiceGroup(group) || !isSelected) return
                                  e.preventDefault()
                                  setSelectedExtras((prev: string[]) =>
                                    prev.filter((id: string) => id !== extra.id)
                                  )
                                }}
                              >
                                <input
                                  type={isSingleChoiceGroup(group) ? 'radio' : 'checkbox'}
                                  name={`group-${group.key}`}
                                  checked={isSelected}
                                  disabled={wizardAtMax}
                                  onChange={(e) => {
                                    if (isSingleChoiceGroup(group)) {
                                      if (!e.target.checked) {
                                        setSelectedExtras((prev: string[]) =>
                                          prev.filter((id: string) => id !== extra.id)
                                        )
                                        return
                                      }
                                      const groupIds = group.items.map((it: any) => it.id)
                                      const cleared = selectedExtras.filter((id: string) => !groupIds.includes(id))
                                      setSelectedExtras([...cleared, extra.id])
                                    } else {
                                      if (e.target.checked && wizardAtMax) return
                                      setSelectedExtras((prev: string[]) =>
                                        e.target.checked ? [...prev, extra.id] : prev.filter((id: string) => id !== extra.id)
                                      )
                                    }
                                  }}
                                  className="accent-current"
                                  style={{ accentColor: primaryColor }}
                                />
                                <ComplementOptionRowImage imageUrl={extra.imageUrl} />
                                <span className="flex-1 font-semibold" style={{ color: textPrimary }}>
                                  {extra.name}
                                </span>
                                <span className="text-sm font-bold tabular-nums shrink-0" style={{ color: primaryColor }}>
                                  {extra.price > 0.009
                                    ? `+${formatCurrency(extra.price)}`
                                    : 'Grátis'}
                                </span>
                              </label>
                            )
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                renderDoneContent={() => (
                  pizzaShareBreakdown ? (
                    <div
                      className="rounded-lg border px-3 py-2 text-xs space-y-1"
                      style={{ borderColor, color: textPrimary, backgroundColor: isDark ? '#111827' : '#f0f0f0' }}
                    >
                      <p className="font-semibold mb-1" style={{ color: textPrimary }}>
                        Resumo{pizzaChosenSizeName ? ` — ${pizzaChosenSizeName}` : ''}
                      </p>
                      {pizzaShareBreakdown.lines.map((line) => (
                        <div key={line.name} className="flex justify-between gap-2 opacity-80">
                          <span>{line.name}</span>
                          <span className="tabular-nums">
                            {formatCurrency(pizzaShareBreakdown.pricingMode === 'AVERAGE' ? line.shareAtSize : line.fullAtSize)}
                          </span>
                        </div>
                      ))}
                      <div className="flex justify-between gap-2 pt-1 border-t font-bold" style={{ borderColor }}>
                        <span>{pizzaShareBreakdown.pricingMode === 'AVERAGE' ? 'Subtotal' : 'Cobrança (maior)'}</span>
                        <span style={{ color: primaryColor }}>{formatCurrency(pizzaShareBreakdown.total)}</span>
                      </div>
                    </div>
                  ) : null
                )}
              />
            )}

            {/* ── PRODUTOS REGULARES: área rolável com tudo ── */}
            {!showPizzaWizard && (
            <div className="flex-1 overflow-y-auto p-5 sm:p-6">

              {selectedProduct.description && (
                <p 
                  className="mb-4 text-sm leading-relaxed transition-colors sm:text-base"
                  style={{ color: textSecondary }}
                >
                  {selectedProduct.description}
                </p>
              )}

              {(selectedProduct.portionLabel || selectedProduct.servesUpTo) && (
                <p className="mb-4 text-xs font-medium" style={{ color: textSecondary }}>
                  {[
                    selectedProduct.portionLabel,
                    selectedProduct.servesUpTo
                      ? `Serve ${selectedProduct.servesUpTo} ${
                          Number(String(selectedProduct.servesUpTo).replace(/\D/g, '')) === 1
                            ? 'pessoa'
                            : 'pessoas'
                        }`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}

              {!isBuildYourOwn &&
                selectedProduct.variants.length > 0 && (
                <div className="mb-4" ref={variantsSectionRef}>
                  <h3
                    className="font-semibold mb-2 transition-colors"
                    style={{ color: textPrimary }}
                  >
                    {productVariantSectionTitle}
                  </h3>
                  <div className="space-y-2">
                    {selectedProduct.variants.map((variant: any) => {
                      const base = Number(selectedProduct.price || 0)
                      const totalThisSize = base + Number(variant.price || 0)
                      const variantBulkGroup = resolveVariantBulkGroup(variant)
                      const bulkTiers = variantBulkGroup
                        ? parseQuantityUnitPriceTiers(variantBulkGroup.quantityPriceTiers)
                        : []
                      const flavorLimitTiers =
                        isSalgateria && variantBulkGroup
                          ? parseQuantityFlavorLimitTiers(
                              variantBulkGroup.quantityFlavorLimits
                            )
                          : []
                      const bulkHint =
                        !salgateriaWizardEnabled && bulkTiers.length > 0
                          ? formatCompactBulkHint(bulkTiers)
                          : ''
                      const flavorHint =
                        !salgateriaWizardEnabled && flavorLimitTiers.length > 0
                          ? formatCompactFlavorHint(flavorLimitTiers)
                          : ''
                      return (
                        <label
                          key={variant.id}
                          className="flex items-center gap-2 p-2 border rounded cursor-pointer transition-colors"
                          style={{
                            borderColor: borderColor,
                            backgroundColor: isDark ? 'transparent' : '',
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = isDark ? '#2a2a2a' : '#f9fafb'
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = isDark ? 'transparent' : ''
                          }}
                        >
                          <input
                            type="radio"
                            name="variant"
                            checked={selectedVariants.includes(variant.id)}
                            onChange={() => {
                              setSelectedVariants([variant.id])
                              const hasExtrasAfterVariant =
                                recheiosDisponiveis.length > 0 ||
                                adicionaisDisponiveis.length > 0 ||
                                customGroupsAvailable.some((g) => g.items.length > 0)
                              if (hasExtrasAfterVariant) {
                                scrollToSection(recheiosSectionRef)
                              } else {
                                scrollToSection(footerSectionRef)
                              }
                            }}
                          />
                          <span className="flex-1 transition-colors" style={{ color: textPrimary }}>
                            <span className="block">{variant.name}</span>
                            {bulkHint ? (
                              <span className="mt-0.5 block text-[11px] font-normal text-emerald-700 dark:text-emerald-300">
                                {bulkHint}
                                {variantBulkGroup?.mixFlavors !== false
                                  ? ' · sabores somam no pedido'
                                  : ''}
                                {flavorHint ? ` · ${flavorHint}` : ''}
                              </span>
                            ) : flavorHint ? (
                              <span className="mt-0.5 block text-[11px] font-normal text-violet-700 dark:text-violet-300">
                                {flavorHint}
                              </span>
                            ) : null}
                          </span>
                          <span className="text-sm font-bold tabular-nums" style={{ color: primaryColor }}>
                            {bulkTiers.length > 0
                              ? `a partir de ${formatCurrency(base + bulkTiers[0].unitPrice)}`
                              : formatCurrency(totalThisSize)}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              )}

              {(recheiosDoProduto.length > 0 || adicionaisDoProduto.length > 0 || customGroupsWithItems.some((g) => g.items.length > 0)) && (
                <div className="mb-4" ref={recheiosSectionRef}>
                  <h3 
                    className="font-semibold mb-2 transition-colors"
                    style={{ color: textPrimary }}
                  >
                    {isBuildYourOwn
                      ? (recheiosDoProduto.length > 0 ? `Escolha seus ${recheiosLabelLower}` : 'Escolha suas opções')
                      : nonByoExtrasSectionTitle}
                  </h3>
                  {isBuildYourOwn && (
                    <p 
                      className="text-sm mb-2 transition-colors"
                      style={{ color: textSecondary }}
                    >
                      {recheiosDoProduto.length === 0
                        ? 'Selecione as opções dos grupos abaixo. O total é atualizado automaticamente.'
                        : minRecheios != null
                        ? `Escolha pelo menos ${minRecheios} ${recheiosLabelLower}(s). ${
                            hasBasePrice && maxRecheiosIncluded != null
                              ? (pricePerExtraRecheio != null && Number(pricePerExtraRecheio) > 0
                                  ? `Primeiros ${maxRecheiosIncluded} inclusos; além disso, cada um soma ao total.`
                                  : `Máximo de ${maxRecheiosIncluded} ${recheiosLabelLower}(s), sem excedente.`)
                              : hasBasePrice
                                ? 'O total é atualizado abaixo.'
                                : `O total é a soma dos ${recheiosLabelLower}.`
                          }`
                        : `Selecione os ${recheiosLabelLower} que deseja. O total é atualizado abaixo.`}
                    </p>
                  )}
                  <div className="space-y-2">
                    {recheiosDoProduto.map((extra: any) => (
                      <label
                        key={extra.id}
                        className="flex items-center gap-2 p-2 border rounded cursor-pointer transition-colors"
                        style={{
                          borderColor: borderColor,
                          backgroundColor: isDark ? 'transparent' : '',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = isDark ? '#2a2a2a' : '#f9fafb'
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = isDark ? 'transparent' : ''
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={selectedExtras.includes(extra.id)}
                          disabled={!selectedExtras.includes(extra.id) && reachedRecheiosHardLimit}
                          onChange={(e) => {
                            if (e.target.checked && !selectedExtras.includes(extra.id) && reachedRecheiosHardLimit)
                              return
                            const nextSelectedExtras = e.target.checked
                              ? [...selectedExtras, extra.id]
                              : selectedExtras.filter((id) => id !== extra.id)
                            setSelectedExtras(nextSelectedExtras)

                            if (!e.target.checked) return

                            const nextRecheiosCount = recheiosDisponiveis
                              .filter((r: any) => nextSelectedExtras.includes(r.id))
                              .length
                            const recheioTarget = maxRecheiosIncluded != null && maxRecheiosIncluded > 0
                              ? maxRecheiosIncluded
                              : (minRecheios ?? 1)
                            if (nextRecheiosCount >= recheioTarget) {
                              if (isBuildYourOwn && adicionaisDisponiveis.length > 0) {
                                scrollToSection(adicionaisSectionRef)
                              } else if (isBuildYourOwn && customGroupsOrderedAvailable.length > 0) {
                                scrollToCustomGroupByKey(customGroupsOrderedAvailable[0].key)
                              } else {
                                scrollToSection(footerSectionRef)
                              }
                            }
                          }}
                        />
                        <ComplementOptionRowImage imageUrl={extra.imageUrl} />
                        <span 
                          className="flex-1 transition-colors"
                          style={{ color: textPrimary }}
                        >
                          {extra.name}
                        </span>
                        {(() => {
                          const isSel = selectedExtras.includes(extra.id)
                          const showPrice =
                            extra.price > 0 || (!isSel && showIncrementalRecheioPrice)
                          if (!showPrice) return null
                          return (
                            <span
                              className="text-sm font-medium transition-colors"
                              style={{ color: textPrimary }}
                            >
                              +
                              {formatCurrency(extra.price > 0 ? extra.price : Number(pricePerExtraRecheio))}
                            </span>
                          )
                        })()}
                      </label>
                    ))}
                  </div>
                  {isBuildYourOwn && adicionaisDoProduto.length > 0 && (
                    <div ref={adicionaisSectionRef}>
                      <h3 className="font-semibold mb-2 mt-4 transition-colors" style={{ color: textPrimary }}>
                        Extras/Adicionais
                      </h3>
                      <div className="space-y-2">
                        {adicionaisDoProduto.map((extra: any) => (
                          <label
                            key={extra.id}
                            className="flex items-center gap-2 p-2 border rounded cursor-pointer transition-colors"
                            style={{ borderColor: borderColor, backgroundColor: isDark ? 'transparent' : '' }}
                          >
                            <input
                              type="checkbox"
                              checked={selectedExtras.includes(extra.id)}
                              disabled={!selectedExtras.includes(extra.id) && reachedAdicionaisHardLimit}
                              onChange={(e) => {
                                if (e.target.checked && !selectedExtras.includes(extra.id) && reachedAdicionaisHardLimit)
                                  return
                                const nextSelectedExtras = e.target.checked
                                  ? [...selectedExtras, extra.id]
                                  : selectedExtras.filter((id) => id !== extra.id)
                                setSelectedExtras(nextSelectedExtras)
                                if (!e.target.checked) return

                                const nextAdicionaisCount = adicionaisDoProduto
                                  .filter((a: any) => nextSelectedExtras.includes(a.id))
                                  .length
                                const adicionalTarget = maxExtrasIncluded != null && maxExtrasIncluded >= 0
                                  ? Math.max(1, maxExtrasIncluded)
                                  : 1
                                if (nextAdicionaisCount >= adicionalTarget) {
                                  if (customGroupsOrderedAvailable.length > 0) {
                                    scrollToCustomGroupByKey(customGroupsOrderedAvailable[0].key)
                                  } else {
                                    scrollToSection(footerSectionRef)
                                  }
                                }
                              }}
                            />
                            <span className="flex-1 transition-colors" style={{ color: textPrimary }}>
                              {extra.name}
                            </span>
                            {(() => {
                              const isSel = selectedExtras.includes(extra.id)
                              const showPrice =
                                extra.price > 0 || (!isSel && showIncrementalAdicionalPrice)
                              if (!showPrice) return null
                              return (
                                <span className="text-sm font-medium transition-colors" style={{ color: textPrimary }}>
                                  +
                                  {formatCurrency(extra.price > 0 ? extra.price : Number(pricePerExtraAdicional))}
                                </span>
                              )
                            })()}
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {(isBuildYourOwn || hasStandaloneCustomGroups) &&
                    customGroupsWithItems.map((group) => group.items.length > 0 ? (
                    <div key={group.key} className="mt-4">
                      <div ref={(el) => {
                        customGroupSectionRefs.current[group.key] = el
                      }} />
                      {/* Só mostra título interno quando isBuildYourOwn (vários grupos) OU quando a seção
                          externa não já foi nomeada com este grupo (caso único standalone) */}
                      {(isBuildYourOwn || customGroupsOrderedWithItems.length > 1) && (
                        <h3 className="font-semibold mb-2 transition-colors" style={{ color: textPrimary }}>
                          {group.name}
                        </h3>
                      )}
                      <p className="text-xs mb-2 transition-colors" style={{ color: textSecondary }}>
                        {group.pricingMode === 'TIERED' ? (
                          <>
                            {group.minRequired && group.minRequired > 0
                              ? `Mínimo ${group.minRequired}`
                              : ''}
                            {group.minRequired && group.minRequired > 0 &&
                            group.maxAllowed != null &&
                            group.maxAllowed > 0
                              ? ' · '
                              : ''}
                            {group.maxAllowed != null && group.maxAllowed > 0
                              ? `Máximo ${group.maxAllowed}`
                              : ''}
                            {!group.minRequired &&
                            (group.maxAllowed == null || group.maxAllowed <= 0)
                              ? 'Escolha as opções desejadas.'
                              : ''}
                          </>
                        ) : (
                          <>
                            {group.minRequired && group.minRequired > 0 ? `Mínimo ${group.minRequired}. ` : ''}
                            {(() => {
                              const cap = getGroupSelectionMaxCap(group)
                              if (cap == null) {
                                return group.minRequired && group.minRequired > 0
                                  ? 'Escolha as opções indicadas.'
                                  : 'Itens opcionais.'
                              }
                              if (
                                group.maxIncluded != null &&
                                group.maxIncluded > 0 &&
                                group.pricePerExtra != null &&
                                Number(group.pricePerExtra) > 0 &&
                                cap === group.maxIncluded
                              ) {
                                return `Primeiros ${group.maxIncluded} inclusos; além disso usa preço por extra do grupo.`
                              }
                              return `Máximo de ${cap} ${cap === 1 ? 'opção' : 'opções'}.`
                            })()}
                          </>
                        )}
                      </p>
                      <div className="space-y-2">
                        {(() => {
                          const groupItemIds = group.items.map((it: { id: string }) => it.id)
                          const selectedInGroupCount = countSelectedUnitsInGroup(
                            group.selectionType,
                            groupItemIds,
                            (id) =>
                              group.selectionType === 'QUANTITY'
                                ? Math.max(0, selectedExtraQty[id] ?? 0)
                                : isExtraSelected(id)
                                  ? 1
                                  : 0
                          )
                          const basicSelectedInGroup = group.items.reduce((sum: number, it: any) => {
                            if (it.chargeEvenIfIncluded) return sum
                            const qty =
                              group.selectionType === 'QUANTITY'
                                ? Math.max(0, selectedExtraQty[it.id] ?? 0)
                                : isExtraSelected(it.id)
                                  ? 1
                                  : 0
                            return sum + qty
                          }, 0)
                          const includedCap =
                            group.maxIncluded != null && Number(group.maxIncluded) > 0
                              ? Number(group.maxIncluded)
                              : null
                          const selectionMaxCap = getGroupSelectionMaxCap(group)
                          const showIncrementalGroupPrice =
                            includedCap != null &&
                            group.pricePerExtra != null &&
                            Number(group.pricePerExtra) > 0 &&
                            basicSelectedInGroup >= includedCap
                          const singleChoice = isSingleChoiceGroup(group)
                          const reachedGroupHardLimit =
                            !singleChoice &&
                            selectionMaxCap != null &&
                            selectedInGroupCount >= selectionMaxCap
                          const quantityPlusDisabled =
                            group.selectionType === 'QUANTITY' && reachedGroupHardLimit

                          const applySingleChoiceInGroup = (extraId: string) => {
                            const groupIds = group.items.map((it: any) => it.id)
                            const cleared = selectedExtras.filter((id) => !groupIds.includes(id))
                            const nextSelectedExtras = [...cleared, extraId]
                            setSelectedExtras(nextSelectedExtras)
                            setSelectedExtraQty((prev) => {
                              const next = { ...prev }
                              for (const id of groupIds) delete next[id]
                              next[extraId] = 1
                              return next
                            })
                            maybeAutoAdvanceGroup(group, 1)
                          }

                          return group.items.map((extra: any) => {
                            const currentQty = Math.max(0, selectedExtraQty[extra.id] ?? 0)
                            const checkboxRowAtMaxForItem =
                              group.selectionType !== 'QUANTITY' &&
                              reachedGroupHardLimit &&
                              !isExtraSelected(extra.id)
                            return (
                            <label
                              key={extra.id}
                              className={`flex items-center gap-2 p-2 border rounded transition-colors ${
                                checkboxRowAtMaxForItem ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
                              }`}
                              style={{ borderColor: borderColor, backgroundColor: isDark ? 'transparent' : '' }}
                            >
                              {group.selectionType === 'QUANTITY' ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    className="h-7 w-7 rounded border text-sm font-bold"
                                    style={{ borderColor: borderColor, color: textPrimary }}
                                    onClick={(e) => {
                                      e.preventDefault()
                                      const current = Math.max(0, selectedExtraQty[extra.id] ?? 0)
                                      if (current <= 0) return
                                      const next = current - 1
                                      setSelectedExtraQty((prev) => ({ ...prev, [extra.id]: next }))
                                      if (next <= 0) {
                                        setSelectedExtras((prev) => prev.filter((id) => id !== extra.id))
                                      }
                                    }}
                                  >
                                    -
                                  </button>
                                  <span className="min-w-[18px] text-center text-xs" style={{ color: textPrimary }}>
                                    {Math.max(0, selectedExtraQty[extra.id] ?? 0)}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={quantityPlusDisabled}
                                    className="h-7 w-7 rounded border text-sm font-bold disabled:opacity-40"
                                    style={{ borderColor: borderColor, color: textPrimary }}
                                    onClick={(e) => {
                                      e.preventDefault()
                                      const current = currentQty
                                      const next = current + 1
                                      if (
                                        wouldExceedGroupMaxCap(
                                          selectionMaxCap,
                                          selectedInGroupCount,
                                          current,
                                          next
                                        )
                                      ) {
                                        return
                                      }
                                      setSelectedExtraQty((prev) => ({ ...prev, [extra.id]: next }))
                                      if (!selectedExtras.includes(extra.id)) {
                                        setSelectedExtras((prev) => [...prev, extra.id])
                                      }
                                      maybeAutoAdvanceGroup(group, selectedInGroupCount - current + next)
                                    }}
                                  >
                                    +
                                  </button>
                                </div>
                              ) : (
                                <input
                                  type={singleChoice ? 'radio' : 'checkbox'}
                                  name={`group-${group.key}`}
                                  checked={isExtraSelected(extra.id)}
                                  disabled={checkboxRowAtMaxForItem}
                                  onChange={(e) => {
                                    if (singleChoice) {
                                      if (!e.target.checked) return
                                      applySingleChoiceInGroup(extra.id)
                                      return
                                    }
                                    if (e.target.checked && !isExtraSelected(extra.id) && reachedGroupHardLimit) return
                                    const nextSelectedExtras = e.target.checked
                                      ? [...selectedExtras, extra.id]
                                      : selectedExtras.filter((id) => id !== extra.id)
                                    setSelectedExtras(nextSelectedExtras)
                                    if (!e.target.checked) {
                                      setSelectedExtraQty((prev) => {
                                        const next = { ...prev }
                                        delete next[extra.id]
                                        return next
                                      })
                                    } else {
                                      setSelectedExtraQty((prev) => ({ ...prev, [extra.id]: Math.max(1, prev[extra.id] ?? 1) }))
                                      const nextSelectedInGroup = group.items.filter((item: any) =>
                                        item.id === extra.id ? true : isExtraSelected(item.id)
                                      ).length
                                      maybeAutoAdvanceGroup(group, nextSelectedInGroup)
                                    }
                                  }}
                                />
                              )}
                              <ComplementOptionRowImage imageUrl={extra.imageUrl} />
                              <span className="flex-1 transition-colors" style={{ color: textPrimary }}>
                                {extra.name}
                              </span>
                              {group.pricingMode === 'TIERED' ? null : (() => {
                                const forceCharge = Boolean(extra.chargeEvenIfIncluded)
                                const displayPrice = forceCharge
                                  ? (extra.price || Number(group.pricePerExtra) || 0)
                                  : ((extra.price || 0) > 0 ? extra.price : Number(group.pricePerExtra) || 0)
                                if (displayPrice <= 0) return null
                                const waitForIncludedThreshold =
                                  Boolean(group.showPriceOnlyAfterIncluded) &&
                                  includedCap != null
                                const showPrice =
                                  forceCharge || !waitForIncludedThreshold || showIncrementalGroupPrice
                                if (!showPrice) return null
                                return (
                                  <span className="text-sm font-medium transition-colors" style={{ color: textPrimary }}>
                                    +
                                    {formatCurrency(displayPrice)}
                                  </span>
                                )
                              })()}
                            </label>
                          )})
                        })()}
                      </div>
                    </div>
                  ) : null)}
                </div>
              )}

              <div className="mb-4">
                <label 
                  className="block text-sm font-medium mb-2 transition-colors"
                  style={{ color: textPrimary }}
                >
                  Observações
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full min-h-[80px] rounded-md border px-3 py-2 text-sm transition-colors"
                  style={{
                    borderColor: borderColor,
                    backgroundColor: isDark ? '#1a1a1a' : '#ffffff',
                    color: textPrimary,
                  }}
                  placeholder={getObservationsPlaceholder(tenant.businessType)}
                />
              </div>
            </div>
            )}
            {/* fim do bloco produtos regulares */}

            {/* Rodapé fixo: Total e botões sempre visíveis */}
            <div
              className="flex-shrink-0 border-t p-4 shadow-[0_-8px_24px_rgba(15,23,42,0.08)]"
              ref={footerSectionRef}
              style={{ borderColor: borderColor, backgroundColor: cardBg }}
            >
              {/* Para pizza: campo de observações compacto no rodapé */}
              {showPizzaWizard && (
                <div className="mb-3">
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={1}
                    className="w-full rounded-xl border px-3 py-2 text-sm transition-colors resize-none"
                    style={{
                      borderColor: borderColor,
                      backgroundColor: isDark ? '#1f2937' : '#f9fafb',
                      color: textPrimary,
                    }}
                    placeholder="Observações (opcional)"
                    onFocus={(e) => { e.currentTarget.rows = 3 }}
                    onBlur={(e) => { if (!e.currentTarget.value) e.currentTarget.rows = 1 }}
                  />
                </div>
              )}

              {selectedProductPreviewTotal != null && (
                <div
                  className="mb-3 flex items-center justify-between rounded-2xl border px-4 py-3"
                  style={{
                    borderColor: borderColor,
                    color: textPrimary,
                    backgroundColor: isDark ? `${primaryColor}20` : `${primaryColor}15`,
                  }}
                >
                  <div>
                    <p className="text-[11px] font-black uppercase tracking-wide opacity-60">Total deste item</p>
                    <p className="text-xs opacity-70" style={{ color: textSecondary }}>
                      {showRegularModalQuantity && regularModalQty > 1
                        ? `${regularModalQty} un · revise antes de adicionar`
                        : 'Revise as opções antes de adicionar'}
                    </p>
                  </div>
                  <span className="text-xl font-black" style={{ color: primaryColor }}>{formatCurrency(selectedProductPreviewTotal)}</span>
                </div>
              )}

              {showRegularModalQuantity ? (
                <div className="mb-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium" style={{ color: textSecondary }}>
                      Quantidade
                    </span>
                    {isBulkFestaProduct ? (
                      <div
                        className="flex shrink-0 items-center rounded-xl border"
                        style={{ borderColor, backgroundColor: isDark ? '#111827' : '#fff' }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            const next = Math.max(
                              festaMinQty,
                              regularModalQty - bulkQtyStep
                            )
                            setRegularModalQty(next)
                            setBulkQtyDraft(String(next))
                          }}
                          className="flex h-11 w-11 items-center justify-center"
                          style={{ color: primaryColor }}
                          aria-label="Diminuir quantidade"
                        >
                          <Minus className="h-5 w-5" />
                        </button>
                        <Input
                          type="number"
                          min={festaMinQty}
                          step={1}
                          value={bulkQtyDraft}
                          onChange={(e) => setBulkQtyDraft(e.target.value)}
                          onBlur={() => {
                            const parsed = Math.floor(Number(bulkQtyDraft))
                            const snapped = snapBulkPartyQuantity(
                              parsed,
                              festaMinQty,
                              bulkQtyStep
                            )
                            setRegularModalQty(snapped)
                            setBulkQtyDraft(String(snapped))
                          }}
                          className="h-11 w-[6.5rem] border-0 bg-transparent px-0 text-center text-base font-bold tabular-nums focus-visible:ring-0"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = regularModalQty + bulkQtyStep
                            setRegularModalQty(next)
                            setBulkQtyDraft(String(next))
                          }}
                          className="flex h-11 w-11 items-center justify-center"
                          style={{ color: primaryColor }}
                          aria-label="Aumentar quantidade"
                        >
                          <Plus className="h-5 w-5" />
                        </button>
                      </div>
                    ) : (
                      <div
                        className="flex shrink-0 items-center rounded-xl border"
                        style={{ borderColor, backgroundColor: isDark ? '#111827' : '#fff' }}
                      >
                        <button
                          type="button"
                          onClick={() => setRegularModalQty((q) => Math.max(1, q - 1))}
                          className="flex h-11 w-11 items-center justify-center"
                          style={{ color: primaryColor }}
                          aria-label="Diminuir quantidade"
                        >
                          <Minus className="h-5 w-5" />
                        </button>
                        <span
                          className="min-w-[2.5rem] text-center text-base font-bold tabular-nums"
                          style={{ color: textPrimary }}
                        >
                          {regularModalQty}
                        </span>
                        <button
                          type="button"
                          onClick={() => setRegularModalQty((q) => q + 1)}
                          className="flex h-11 w-11 items-center justify-center"
                          style={{ color: primaryColor }}
                          aria-label="Aumentar quantidade"
                        >
                          <Plus className="h-5 w-5" />
                        </button>
                      </div>
                    )}
                  </div>
                  {isBulkFestaProduct ? (
                    <p className="mt-1 text-xs" style={{ color: textSecondary }}>
                      Mínimo de {festaMinQty} unidades (pode digitar qualquer quantidade a partir
                      disso). Os botões +/− ajustam de {bulkQtyStep} em {bulkQtyStep}. Para misturar
                      sabores, use &quot;Montar pedido de festa&quot; na categoria.
                    </p>
                  ) : null}
                </div>
              ) : null}

              {pizzaPickingIncomplete && (
                <p
                  className="mb-3 text-center text-xs font-medium leading-relaxed px-1"
                  style={{ color: textSecondary }}
                >
                  {pizzaSizeCustomize && pizzaSlotCount === 1
                    ? 'Escolha o sabor da pizza. Depois você pode marcar massa e borda.'
                    : !pizzaSizeSelected
                      ? 'Escolha o tamanho da pizza acima. Depois defina se quer uma, duas ou três partes e monte os sabores.'
                      : 'Escolha um sabor para cada parte que falta. Em seguida você pode marcar os complementos.'}
                </p>
              )}

              <div className="flex gap-3 flex-wrap sm:flex-nowrap">
                <Button
                  variant="outline"
                  onClick={closeProductModal}
                  className="flex-1 min-w-[100px] border-2 rounded-xl font-bold shrink-0"
                  style={{
                    backgroundColor: isDark ? '#374151' : '#e5e7eb',
                    borderColor: isDark ? '#4b5563' : '#d1d5db',
                    color: isDark ? '#f9fafb' : '#1f2937',
                  }}
                >
                  Cancelar
                </Button>
                <Button
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    handleAddToCart()
                  }}
                  disabled={
                    isAddingToCart ||
                    isPaused ||
                    orderingBlockedByClosedHours ||
                    !customGroupsMaxOk ||
                    (isBuildYourOwn && (!minRecheiosOk || !customGroupsMinOk)) ||
                    pizzaPickingIncomplete ||
                    (!isBuildYourOwn &&
                      selectedProduct.variants.length > 0 &&
                      selectedVariants.length === 0)
                  }
                  className="flex-1 min-w-[100px] sm:min-w-[140px] rounded-xl font-bold disabled:opacity-50 disabled:cursor-not-allowed px-2 py-3 sm:px-4 text-center text-[11px] leading-tight tracking-tight sm:text-sm sm:leading-normal sm:tracking-normal overflow-hidden"
                  style={{
                    backgroundColor: (isPaused || orderingBlockedByClosedHours) ? '#6b7280' : (primaryColor || '#3b82f6'),
                    color: '#ffffff',
                    textShadow: '0 1px 2px rgba(0,0,0,0.25)',
                  }}
                >
                  <span className="block w-full truncate whitespace-nowrap">
                    {isPaused ? (
                      'Loja Pausada'
                    ) : orderingBlockedByClosedHours ? (
                      'Loja Fechada'
                    ) : isAddingToCart ? (
                      <>
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin inline-block align-middle sm:mr-2 sm:h-4 sm:w-4" />
                        Adicionando...
                      </>
                    ) : pizzaPickingIncomplete ? (
                      !pizzaSizeSelected ? 'Escolha o tamanho' : 'Complete os sabores'
                    ) : !isBuildYourOwn &&
                      selectedProduct.variants.length > 0 &&
                      selectedVariants.length === 0 ? (
                      productUsesPreparoVariants ? 'Escolha Cru ou Frito' : 'Escolha o tamanho'
                    ) : selectedProductPreviewTotal != null && showRegularModalQuantity ? (
                      `Adicionar · ${formatCurrency(selectedProductPreviewTotal)}`
                    ) : pizzaBrendiPreviewTotal != null ? (
                      `Adicionar · ${formatCurrency((pizzaBrendiPreviewTotal ?? 0) * pizzaCustomizeQty)}`
                    ) : pizzaLinePreviewTotal != null ? (
                      `Adicionar · ${formatCurrency(pizzaLinePreviewTotal)}`
                    ) : isBuildYourOwn && !minRecheiosOk ? (
                      minRecheios != null
                        ? `Escolha ${effectiveMinRecheios} ${recheiosLabelLower}(s)`
                        : `Escolha ao menos um ${recheiosLabelLower}`
                    ) : isBuildYourOwn && !customGroupsMinOk ? (
                      'Complete as opções'
                    ) : isBuildYourOwn ? (
                      `Adicionar · ${formatCurrency(buildYourOwnTotal)}`
                    ) : (
                      'Adicionar ao Carrinho'
                    )}
                  </span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      <SalgateriaFestaBuilderModal
        open={festaBuilderCategory != null}
        onClose={() => setFestaBuilderCategory(null)}
        categoryName={festaBuilderCategory?.name ?? 'Salgados'}
        products={festaBuilderCategory?.products ?? []}
        fallbackBulkGroups={fallbackBulkGroups}
        primaryColor={primaryColor}
        textPrimary={textPrimary}
        textSecondary={textSecondary}
        borderColor={borderColor}
        isDark={isDark}
        minQuantity={festaMinQty}
        onAddItems={(items) => {
          const ok = addItems(items)
          if (ok) {
            toast({
              title: 'Adicionado ao carrinho',
              description: `${items.length} sabor(es) no pedido de festa.`,
              variant: 'success',
            })
          }
          return ok
        }}
      />

      <CustomerPromosPanel
        open={promosPanelOpen}
        tenantSlug={tenant.slug}
        primaryColor={primaryColor}
        cardBg={cardBg}
        textPrimary={textPrimary}
        textSecondary={textSecondary}
        borderColor={borderColor}
        isDark={isDark}
        onClose={() => setPromosPanelOpen(false)}
        onGoToCheckout={handleCheckout}
      />

      {/* Componente de Fidelidade */}
      <LoyaltyPoints tenantSlug={tenant.slug} />

      {/* Carrinho */}
      {showCart && (
        <Cart
          tenantId={tenant.id}
          cart={cart}
          updateItem={updateItem}
          removeItem={removeItem}
          getItemCount={getItemCount}
          applyCoupon={applyCoupon}
          removeCoupon={removeCoupon}
          onCheckout={handleCheckout}
          onClose={() => {
            setShowCart(false)
            setBottomNavActive(activeMenuSection === 'menu-offers-promotions' ? 'promos' : activeMenuSection ? 'menu' : 'home')
          }}
          primaryColor={primaryColor}
        />
      )}
    </>
  )
}
