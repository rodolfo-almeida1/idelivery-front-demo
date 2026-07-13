'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MenuEditorImageUpload } from './MenuEditorImageUpload'
import { MenuEditorComplementPickerModal } from './MenuEditorComplementPickerModal'
import { MenuEditorAvailabilitySection } from './MenuEditorAvailabilitySection'
import { MenuEditorMoneyInput } from './MenuEditorMoneyInput'
import type { AvailabilityScheduleRow } from '@/components/tenant/AvailabilityScheduleEditor'
import {
  DEFAULT_MONEY_MASK,
  formatNumberToMoneyMask,
  parseMoneyMaskDisplay,
} from '@/lib/utils/currency-input-mask'
import { toast } from '@/hooks/useToast'
import { useTenantBusinessType } from '@/hooks/useTenantBusinessType'
import { VARIANT_GROUP_PREPARO } from '@/lib/menu/product-variant-groups'
import {
  ArrowLeft,
  Copy,
  Info,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import type { MenuEditorCategoryMeta } from '@/lib/menu/menu-editor-tabs'
import { isPizzaMenuCategory } from '@/lib/menu/menu-editor-tabs'
import {
  inferMenuTemplateFromCategory,
  MENU_TEMPLATES,
  type MenuTemplateKey,
} from '@/lib/menu/menu-templates'
import { activePizzaSizeNames, parsePizzaSizesFromGroups } from '@/lib/menu/pizza-size-config'
import {
  buildProductTagsWithMeta,
  parseProductEditorMeta,
  PORTION_UNITS,
  stripProductEditorMetaTags,
  type PortionUnit,
  type ProductHighlightLabel,
} from '@/lib/menu/product-editor-meta'
import type { MenuComplementLibraryGroup } from '@/lib/menu/menu-complement-library'
import {
  loadProductDiscountEditorState,
  resolveProductDiscountSave,
  type CatalogDiscountType,
} from '@/lib/menu/product-catalog-discount'
import { ProductCatalogDiscountFields } from '@/components/tenant/ProductCatalogDiscountFields'
import { MenuEditorRecipeSection } from './MenuEditorRecipeSection'
import { cn } from '@/lib/utils'
import {
  MENU_CATALOG_VISIBILITY_OPTIONS,
  normalizeMenuCatalogVisibility,
  type MenuCatalogVisibility,
} from '@/lib/menu/menu-catalog-visibility'

/** Campos alinhados ao card do editor (evita preto puro no dark mode). */
const itemFieldClass = cn(
  'border-gray-300 !bg-white text-gray-900 placeholder:text-gray-400',
  'dark:border-gray-600 dark:!bg-gray-800 dark:text-white dark:placeholder:text-gray-500'
)

// ─── Tipos ────────────────────────────────────────────────────────────────────

type ItemStatus = 'ACTIVE' | 'INACTIVE' | 'OUT_OF_STOCK'

type VariantRow = {
  id?: string
  name: string
  price: string
  variantGroup?: string
  bulkPricingGroupId?: string | null
}

type BulkPricingGroupOption = {
  id: string
  name: string
}

type ProductData = {
  id?: string
  name: string
  description?: string | null
  image?: string | null
  price: number
  comparePrice?: number | null
  discountPercent?: number | null
  catalogDiscountType?: string | null
  discountFixedAmount?: number | null
  isActive: boolean
  isFeatured?: boolean
  tags?: string[]
  variants?: VariantRow[]
  categoryId: string
  menuVisibility?: string | null
  salesChannel?: string | null
  partyUnitCount?: number | null
  availabilityEnabled?: boolean
  availabilitySchedule?: AvailabilityScheduleRow[]
  availabilityMode?: 'INHERIT' | 'HIDE' | 'UNAVAILABLE'
  freeDelivery?: boolean
  extras?: { kind?: string; groupKey?: string | null }[]
}

type Props = {
  category: MenuEditorCategoryMeta
  categories?: MenuEditorCategoryMeta[]
  /** null = novo item */
  productId: string | null
  onBack: () => void
  onSaved: (id: string) => void
}

const HIGHLIGHT_OPTIONS: { value: ProductHighlightLabel; label: string }[] = [
  { value: '', label: 'Sem rótulo' },
  { value: 'novidade', label: 'Novidade' },
  { value: 'recomendado', label: 'Recomendado' },
]

const GALLERY_EXTRA_SLOT_COUNT = 3

function galleryImagesToSlots(images: string[]): (string | null)[] {
  return Array.from({ length: GALLERY_EXTRA_SLOT_COUNT }, (_, i) => images[i] ?? null)
}

function gallerySlotsToImages(slots: (string | null)[]): string[] {
  return slots.filter((url): url is string => Boolean(url))
}

// ─── Tags disponíveis ─────────────────────────────────────────────────────────

const FOOD_TAGS: { key: string; label: string; emoji: string; group: string }[] = [
  { key: 'Vegano', label: 'Vegano', emoji: '🌱', group: 'Restrições' },
  { key: 'Vegetariano', label: 'Vegetariano', emoji: '🥗', group: 'Restrições' },
  { key: 'Zero Lactose', label: 'Zero Lactose', emoji: '🥛', group: 'Restrições' },
  { key: 'Zero Açúcar', label: 'Zero Açúcar', emoji: '🍬', group: 'Restrições' },
  { key: 'Sem Glúten', label: 'Sem Glúten', emoji: '🌾', group: 'Restrições' },
  { key: 'Orgânico', label: 'Orgânico', emoji: '♻️', group: 'Restrições' },
  { key: 'Bebida Gelada', label: 'Bebida Gelada', emoji: '🧊', group: 'Bebidas' },
  { key: 'Bebida Alcoólica', label: 'Bebida Alcoólica', emoji: '🍺', group: 'Bebidas' },
  { key: 'Natural', label: 'Natural', emoji: '🍃', group: 'Bebidas' },
]

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatMoney(val: number | string): string {
  const n = typeof val === 'number' ? val : parseMoneyMaskDisplay(String(val))
  if (!Number.isFinite(n)) return DEFAULT_MONEY_MASK
  return formatNumberToMoneyMask(n)
}

function parseMoney(raw: string): number {
  return parseMoneyMaskDisplay(raw)
}

function userTagsFromRaw(tags: string[]): string[] {
  return stripProductEditorMetaTags(tags).filter((t) => t !== '__out_of_stock__')
}

function statusFromProduct(p: ProductData): ItemStatus {
  if (!p.isActive) return 'INACTIVE'
  if (p.tags?.includes('__out_of_stock__')) return 'OUT_OF_STOCK'
  return 'ACTIVE'
}

// ─── Sugested sizes from template ────────────────────────────────────────────

function getSuggestedSizes(category: MenuEditorCategoryMeta): string[] {
  const configured = parsePizzaSizesFromGroups(category.defaultOptionGroups, { category })
  const fromConfig = activePizzaSizeNames(configured)
  if (fromConfig.length > 0) return fromConfig

  const key =
    (category.menuTemplateKey as MenuTemplateKey | null) ||
    inferMenuTemplateFromCategory(category)
  const tpl = MENU_TEMPLATES.find((t) => t.key === key)
  return tpl?.suggestedSizeVariants ?? ['Pequena', 'Média', 'Grande']
}

// ─── Component ────────────────────────────────────────────────────────────────

export function MenuEditorItemForm({
  category,
  categories = [],
  productId,
  onBack,
  onSaved,
}: Props) {
  const isPizza = isPizzaMenuCategory(category)
  const isNew = productId === null
  const { isSalgateria } = useTenantBusinessType()

  const [loading, setLoading] = useState(!isNew)
  const [saving, setSaving] = useState(false)
  const [duplicating, setDuplicating] = useState(false)

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [image, setImage] = useState<string | null>(null)
  const [price, setPrice] = useState('0,00')
  const [status, setStatus] = useState<ItemStatus>('ACTIVE')
  const [tags, setTags] = useState<string[]>([])
  const [variants, setVariants] = useState<VariantRow[]>([])
  const [bulkPricingGroups, setBulkPricingGroups] = useState<BulkPricingGroupOption[]>([])

  const [selectedCategoryId, setSelectedCategoryId] = useState(category.id)
  const [highlightLabel, setHighlightLabel] = useState<ProductHighlightLabel>('')
  const [pdvCode, setPdvCode] = useState('')
  const [portionSize, setPortionSize] = useState('')
  const [portionUnit, setPortionUnit] = useState<PortionUnit>('un')
  const [servesUpTo, setServesUpTo] = useState('')
  const [discountEnabled, setDiscountEnabled] = useState(false)
  const [discountType, setDiscountType] = useState<CatalogDiscountType>('PERCENTAGE')
  const [discountPercent, setDiscountPercent] = useState('')
  const [discountFixedAmount, setDiscountFixedAmount] = useState('')
  const [gallerySlots, setGallerySlots] = useState<(string | null)[]>(
    () => Array(GALLERY_EXTRA_SLOT_COUNT).fill(null)
  )
  const [complementGroupIds, setComplementGroupIds] = useState<string[]>([])
  const [complementLibrary, setComplementLibrary] = useState<MenuComplementLibraryGroup[]>([])
  const [complementPickerOpen, setComplementPickerOpen] = useState(false)
  const [availabilitySchedule, setAvailabilitySchedule] = useState<AvailabilityScheduleRow[]>([])
  const [availabilityMode, setAvailabilityMode] = useState<'HIDE' | 'UNAVAILABLE'>('HIDE')
  const [menuVisibility, setMenuVisibility] = useState<MenuCatalogVisibility>('BOTH')
  const [salesChannel, setSalesChannel] = useState<'BOTH' | 'RETAIL' | 'PARTY_PREORDER'>('BOTH')
  const [partyUnitCount, setPartyUnitCount] = useState(1)
  const [freeDelivery, setFreeDelivery] = useState(false)
  const suggestedSizes = getSuggestedSizes(category)
  const categoryOptions = useMemo(() => {
    const list = categories.length > 0 ? categories : [category]
    return list.filter((c) => !isPizzaMenuCategory(c))
  }, [categories, category])

  useEffect(() => {
    if (isPizza) return
    if (categoryOptions.length === 0) return
    const current = categoryOptions.find((c) => c.id === selectedCategoryId)
    if (!current) {
      const fallback =
        categoryOptions.find((c) => c.id === category.id) ?? categoryOptions[0]
      setSelectedCategoryId(fallback.id)
    }
  }, [isPizza, categoryOptions, category.id, selectedCategoryId])

  useEffect(() => {
    if (isPizza) return
    void fetch('/api/menu-editor/complements')
      .then((r) => r.json())
      .then((data) => {
        setComplementLibrary(Array.isArray(data.groups) ? data.groups : [])
      })
      .catch(() => setComplementLibrary([]))
  }, [isPizza])

  useEffect(() => {
    if (isPizza) return
    void fetch('/api/menu-editor/bulk-pricing-groups', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        setBulkPricingGroups(
          Array.isArray(data.groups)
            ? data.groups.map((g: { id: string; name: string }) => ({ id: g.id, name: g.name }))
            : []
        )
      })
      .catch(() => setBulkPricingGroups([]))
  }, [isPizza])

  // ── Load existing product ──────────────────────────────────────────────────

  useEffect(() => {
    if (isNew) {
      setLoading(false)
      // For new pizza flavor, pre-populate variants with category sizes
      if (isPizza && suggestedSizes.length > 0) {
        setVariants(suggestedSizes.map((s) => ({ name: s, price: '0,00' })))
      } else {
        setVariants([])
      }
      setName('')
      setDescription('')
      setImage(null)
      setPrice('0,00')
      setStatus('ACTIVE')
      setTags([])
      setSelectedCategoryId(category.id)
      setHighlightLabel('')
      setPdvCode('')
      setPortionSize('')
      setPortionUnit('un')
      setServesUpTo('')
      setDiscountEnabled(false)
      setDiscountPercent('')
      setGallerySlots(Array(GALLERY_EXTRA_SLOT_COUNT).fill(null))
      setComplementGroupIds([])
      setAvailabilitySchedule([])
      setAvailabilityMode('HIDE')
      setMenuVisibility('BOTH')
      setSalesChannel('BOTH')
      setPartyUnitCount(1)
      setFreeDelivery(false)
      return
    }
    setLoading(true)
    fetch(`/api/products/${productId}`)
      .then((r) => r.json())
      .then(async (data) => {
        const p: ProductData = data.product
        if (!p) throw new Error('Produto não encontrado')
        setName(p.name)
        setDescription(p.description ?? '')
        setImage(p.image ?? null)
        setPrice(formatMoney(p.price))
        setStatus(statusFromProduct(p))
        const meta = parseProductEditorMeta(p.tags ?? [], Boolean(p.isFeatured))
        setTags(userTagsFromRaw(p.tags ?? []))
        setSelectedCategoryId(p.categoryId)
        setHighlightLabel(meta.highlightLabel)
        setPdvCode(meta.pdvCode)
        setPortionSize(meta.portionSize)
        setPortionUnit(meta.portionUnit)
        setServesUpTo(meta.servesUpTo)
        setGallerySlots(galleryImagesToSlots(meta.galleryImages))
        let complementIds = meta.complementGroupIds
        if (complementIds.length === 0 && Array.isArray(p.extras) && p.extras.length > 0) {
          const keys = new Set(
            p.extras
              .filter((e) => e.kind === 'GROUP' && e.groupKey)
              .map((e) => e.groupKey as string)
          )
          if (keys.size > 0) {
            try {
              const libRes = await fetch('/api/menu-editor/complements')
              const libData = await libRes.json().catch(() => ({}))
              const groups = Array.isArray(libData.groups) ? libData.groups : []
              complementIds = groups
                .filter((g: { key: string; id: string }) => keys.has(g.key))
                .map((g: { id: string }) => g.id)
            } catch {
              /* mantém vazio */
            }
          }
        }
        setComplementGroupIds(complementIds)
        setAvailabilitySchedule(
          Array.isArray(p.availabilitySchedule)
            ? p.availabilitySchedule.map((row) => ({
                days: Array.isArray(row.days) ? [...row.days] : [],
                start: row.start ?? '00:00',
                end: row.end ?? '23:59',
              }))
            : []
        )
        setAvailabilityMode(
          p.availabilityMode === 'UNAVAILABLE' ? 'UNAVAILABLE' : 'HIDE'
        )
        setMenuVisibility(normalizeMenuCatalogVisibility(p.menuVisibility))
        setSalesChannel(
          p.salesChannel === 'RETAIL' || p.salesChannel === 'PARTY_PREORDER' ? p.salesChannel : 'BOTH'
        )
        setPartyUnitCount(Math.max(1, Number(p.partyUnitCount || 1)))
        setFreeDelivery(Boolean(p.freeDelivery))
        const discountState = loadProductDiscountEditorState(p)
        setDiscountEnabled(discountState.discountEnabled)
        setDiscountType(discountState.discountType)
        setDiscountPercent(discountState.discountPercent)
        setDiscountFixedAmount(discountState.discountFixedAmount)
        setPrice(formatMoney(discountState.listPrice))

        // variants
        if (Array.isArray(p.variants) && p.variants.length > 0) {
          setVariants(
            (p.variants as Array<VariantRow & { price: number; bulkPricingGroupId?: string | null }>).map(
              (v) => ({
                id: v.id,
                name: v.name,
                price: formatMoney(v.price),
                variantGroup: v.variantGroup,
                bulkPricingGroupId: v.bulkPricingGroupId ?? null,
              })
            )
          )
        } else if (isPizza && suggestedSizes.length > 0) {
          setVariants(suggestedSizes.map((s) => ({ name: s, price: '0,00' })))
        } else {
          setVariants([])
        }
      })
      .catch((e) => {
        toast({ title: e.message || 'Erro ao carregar', variant: 'destructive' })
        onBack()
      })
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, isNew])

  // ── Variant helpers ────────────────────────────────────────────────────────

  const updateVariant = (idx: number, field: keyof VariantRow, value: string) => {
    setVariants((prev) => prev.map((v, i) => (i === idx ? { ...v, [field]: value } : v)))
  }

  const updateVariantBulkGroup = (idx: number, bulkPricingGroupId: string) => {
    setVariants((prev) =>
      prev.map((v, i) =>
        i === idx ? { ...v, bulkPricingGroupId: bulkPricingGroupId || null } : v
      )
    )
  }

  const addVariant = () => {
    setVariants((prev) => [
      ...prev,
      { name: '', price: '0,00', variantGroup: isSalgateria ? VARIANT_GROUP_PREPARO : undefined },
    ])
  }

  const removeVariant = (idx: number) => {
    setVariants((prev) => prev.filter((_, i) => i !== idx))
  }

  const toggleTag = (key: string) => {
    setTags((prev) => (prev.includes(key) ? prev.filter((t) => t !== key) : [...prev, key]))
  }

  // ── Build payload ──────────────────────────────────────────────────────────

  const buildPayload = useCallback(
    (overrideId?: string | null) => {
      const metaBuilt = !isPizza
        ? buildProductTagsWithMeta(tags, {
            pdvCode,
            portionSize,
            portionUnit,
            servesUpTo,
            galleryImages: gallerySlotsToImages(gallerySlots),
            complementGroupIds,
            highlightLabel,
          })
        : null

      const finalTags = isPizza
        ? tags.filter((t) => t !== '__out_of_stock__')
        : status === 'OUT_OF_STOCK'
          ? Array.from(new Set([...(metaBuilt?.tags ?? []), '__out_of_stock__']))
          : (metaBuilt?.tags ?? []).filter((t) => t !== '__out_of_stock__')

      const listPrice = isPizza && variants.length > 0 ? 0 : parseMoney(price)
      const discountSave =
        !isPizza && discountEnabled
          ? resolveProductDiscountSave(
              listPrice,
              true,
              discountType,
              discountType === 'FIXED' ? discountFixedAmount : discountPercent
            )
          : resolveProductDiscountSave(listPrice, false, discountType, '')

      return {
        id: overrideId !== undefined ? overrideId : productId,
        categoryId: isPizza ? category.id : selectedCategoryId,
        name: name.trim(),
        description: description.trim() || null,
        image,
        price: discountSave.price,
        comparePrice: discountSave.comparePrice,
        discountPercent: discountSave.discountPercent,
        catalogDiscountType: discountSave.catalogDiscountType,
        discountFixedAmount: discountSave.discountFixedAmount,
        status,
        tags: finalTags,
        isFeatured: isPizza ? undefined : metaBuilt?.isFeatured ?? false,
        complementGroupIds: isPizza ? undefined : complementGroupIds,
        menuVisibility: isPizza ? 'BOTH' : menuVisibility,
        salesChannel,
        partyUnitCount,
        freeDelivery: isPizza ? undefined : freeDelivery,
        ...(isPizza
          ? {}
          : {
              availabilityEnabled: availabilitySchedule.length > 0,
              availabilitySchedule,
              availabilityMode: availabilitySchedule.length > 0 ? availabilityMode : undefined,
            }),
        variants: isPizza
          ? variants.map((v) => ({
              id: v.id,
              name: v.name.trim(),
              price: parseMoney(v.price),
              variantGroup: 'Tamanho',
            }))
          : variants
              .filter((v) => v.name.trim())
              .map((v) => ({
                id: v.id,
                name: v.name.trim(),
                price: parseMoney(v.price),
                variantGroup: v.variantGroup || (isSalgateria ? VARIANT_GROUP_PREPARO : undefined),
                bulkPricingGroupId: v.bulkPricingGroupId || null,
              })),
      }
    },
    [
      productId,
      category.id,
      selectedCategoryId,
      name,
      description,
      image,
      price,
      discountEnabled,
      discountType,
      discountPercent,
      discountFixedAmount,
      status,
      tags,
      variants,
      isPizza,
      pdvCode,
      portionSize,
      portionUnit,
      servesUpTo,
      gallerySlots,
      complementGroupIds,
      availabilitySchedule,
      availabilityMode,
      menuVisibility,
      salesChannel,
      partyUnitCount,
      freeDelivery,
      highlightLabel,
    ]
  )

  // ── Save ──────────────────────────────────────────────────────────────────

  const save = async () => {
    if (!name.trim()) {
      toast({ title: 'Informe o nome do item', variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/menu-editor/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload()),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar')
      toast({ title: isNew ? 'Item criado!' : 'Salvo!' })
      onSaved(data.product.id)
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  // ── Duplicate ─────────────────────────────────────────────────────────────

  const duplicate = async () => {
    if (!name.trim()) return
    setDuplicating(true)
    try {
      const res = await fetch('/api/menu-editor/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...buildPayload(null), name: `${name.trim()} (cópia)` }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao duplicar')
      toast({ title: 'Duplicado! Editando a cópia.' })
      onSaved(data.product.id)
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    } finally {
      setDuplicating(false)
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    )
  }

  const saveLabel = isPizza ? 'Salvar sabor' : 'Salvar produto'

  const saveActions = (
    className?: string,
    opts?: { showCancel?: boolean }
  ) => (
    <div className={cn('flex justify-end gap-2', className)}>
      {opts?.showCancel !== false ? (
        <Button type="button" variant="outline" onClick={onBack} disabled={saving}>
          Cancelar
        </Button>
      ) : null}
      <Button
        type="button"
        onClick={save}
        disabled={saving}
        className="bg-green-600 text-white shadow-sm hover:bg-green-700"
      >
        {saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
        {saveLabel}
      </Button>
    </div>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* ── Header ── */}
      <div className="flex items-center justify-between border-b border-gray-200 bg-white px-5 py-4 dark:border-gray-700 dark:bg-gray-800">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar
        </button>
        <div className="flex gap-2">
          {!isNew && (
            <Button
              type="button"
              variant="outline"
              onClick={duplicate}
              disabled={duplicating || saving}
              className="border-gray-300 text-sm"
            >
              {duplicating ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Copy className="mr-1 h-4 w-4" />}
              Duplicar {isPizza ? 'sabor' : 'produto'}
            </Button>
          )}
          {/* Salvar no topo só no mobile — no desktop fica na barra flutuante */}
          <div className="md:hidden">{saveActions(undefined, { showCancel: false })}</div>
        </div>
      </div>

      {/* ── Body ── */}
      <div className="relative min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-800">
        <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 pb-8 md:pb-24">

          {/* Status pills */}
          <section>
            <div className="flex flex-wrap gap-2">
              {(['ACTIVE', 'INACTIVE', 'OUT_OF_STOCK'] as ItemStatus[]).map((s) => {
                const labels: Record<ItemStatus, string> = {
                  ACTIVE: 'Ativo',
                  INACTIVE: 'Inativo',
                  OUT_OF_STOCK: 'Em falta',
                }
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatus(s)}
                    className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
                      status === s
                        ? s === 'ACTIVE'
                          ? 'border-green-500 bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300'
                          : s === 'INACTIVE'
                            ? 'border-gray-400 bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300'
                            : 'border-orange-400 bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300'
                        : 'border-gray-300 bg-white text-gray-600 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-400'
                    }`}
                  >
                    {labels[s]}
                  </button>
                )
              })}
            </div>
          </section>

          {isPizza ? (
            <>
              <section>
                <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  Informações sobre o sabor
                </h3>
                <div className="flex flex-wrap gap-4">
                  <MenuEditorImageUpload value={image} onChange={setImage} />
                  <div className="flex min-w-[200px] flex-1 flex-col gap-3">
                    <div>
                      <Label htmlFor="item-name">Nome do sabor</Label>
                      <Input
                        id="item-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ex.: Calabresa, Margherita…"
                        autoFocus={isNew}
                        className={cn('mt-1', itemFieldClass)}
                      />
                    </div>
                    <div>
                      <Label htmlFor="item-desc">Descrição do sabor</Label>
                      <textarea
                        id="item-desc"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        rows={3}
                        placeholder="Opcional"
                        className={cn('mt-1 w-full rounded-md border px-3 py-2 text-sm', itemFieldClass)}
                      />
                    </div>
                  </div>
                </div>
              </section>

              <section>
                <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  Preços
                </h3>
                <p className="mb-2 text-xs text-gray-500 dark:text-gray-400">
                  Defina os preços deste sabor para cada tamanho
                </p>
                <div className="space-y-2">
                  {variants.map((v, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <div className="flex-1">
                        <Input
                          value={v.name}
                          onChange={(e) => updateVariant(idx, 'name', e.target.value)}
                          placeholder="Tamanho (ex.: Média)"
                          className={itemFieldClass}
                        />
                      </div>
                      <div className="w-32">
                        <div className={cn('flex items-center rounded-md border', itemFieldClass)}>
                          <MenuEditorMoneyInput
                            value={v.price}
                            onChange={(next) => updateVariant(idx, 'price', next)}
                            prefixClassName="px-2 py-2 text-xs"
                            inputClassName="text-sm"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeVariant(idx)}
                        className="text-red-400 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                  <Button type="button" variant="outline" onClick={addVariant} className="w-full border-dashed">
                    <Plus className="mr-1 h-4 w-4" />
                    Adicionar tamanho
                  </Button>
                </div>
              </section>
            </>
          ) : (
            <>
              <MenuEditorComplementPickerModal
                open={complementPickerOpen}
                onClose={() => setComplementPickerOpen(false)}
                initialSelectedIds={complementGroupIds}
                onConfirm={(ids) => setComplementGroupIds(ids)}
              />

              <section>
                <h3 className="mb-4 text-sm font-semibold text-gray-900 dark:text-white">
                  Informações básicas
                </h3>
                <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
                  <div className="flex flex-1 flex-col gap-4">
                    <div>
                      <Label htmlFor="item-name">Nome do produto</Label>
                      <Input
                        id="item-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ex.: Coca-Cola 2L…"
                        autoFocus={isNew}
                        className={cn('mt-1', itemFieldClass)}
                      />
                    </div>
                    <div>
                      <Label htmlFor="item-desc">Descrição do produto</Label>
                      <textarea
                        id="item-desc"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        rows={4}
                        placeholder="Opcional"
                        className={cn('mt-1 w-full rounded-md border px-3 py-2 text-sm', itemFieldClass)}
                      />
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col gap-4">
                    <MenuEditorImageUpload value={image} onChange={setImage} />
                    <div>
                      <Label htmlFor="item-highlight">Destacar produto</Label>
                      <select
                        id="item-highlight"
                        value={highlightLabel}
                        onChange={(e) =>
                          setHighlightLabel(e.target.value as ProductHighlightLabel)
                        }
                        className={cn('mt-1 h-10 w-full min-w-[160px] rounded-md border px-3 text-sm', itemFieldClass)}
                      >
                        {HIGHLIGHT_OPTIONS.map((o) => (
                          <option key={o.value || 'none'} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="mt-5 space-y-4">
                  <div>
                    <Label htmlFor="item-category">Categoria do produto</Label>
                    <select
                      id="item-category"
                      value={selectedCategoryId}
                      onChange={(e) => setSelectedCategoryId(e.target.value)}
                      className={cn('mt-1 h-10 w-full rounded-md border px-3 text-sm', itemFieldClass)}
                    >
                      {categoryOptions.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-3 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Label className="text-sm font-medium text-gray-900 dark:text-white">
                          Frete grátis na entrega
                        </Label>
                        <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
                          Pedidos com este produto não pagam taxa de entrega (mesmo com outros itens).
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={freeDelivery}
                        onClick={() => setFreeDelivery((v) => !v)}
                        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors ${
                          freeDelivery ? 'bg-emerald-600' : 'bg-gray-300 dark:bg-gray-600'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                            freeDelivery ? 'translate-x-5' : ''
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="item-menu-visibility">Onde aparece no cardápio</Label>
                    <select
                      id="item-menu-visibility"
                      value={menuVisibility}
                      onChange={(e) =>
                        setMenuVisibility(
                          normalizeMenuCatalogVisibility(e.target.value)
                        )
                      }
                      className={cn('mt-1 h-10 w-full rounded-md border px-3 text-sm', itemFieldClass)}
                    >
                      {MENU_CATALOG_VISIBILITY_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      {
                        MENU_CATALOG_VISIBILITY_OPTIONS.find((o) => o.value === menuVisibility)
                          ?.description
                      }
                    </p>
                  </div>

                  {isSalgateria ? (
                    <div className="grid gap-3 rounded-lg border border-blue-100 bg-blue-50/50 p-3 dark:border-blue-900/50 dark:bg-blue-950/20 sm:grid-cols-2">
                      <div>
                        <Label htmlFor="item-sales-channel">Salgateria: fluxo de venda</Label>
                        <select
                          id="item-sales-channel"
                          value={salesChannel}
                          onChange={(e) =>
                            setSalesChannel(
                              e.target.value === 'RETAIL' || e.target.value === 'PARTY_PREORDER'
                                ? e.target.value
                                : 'BOTH'
                            )
                          }
                          className={cn('mt-1 h-10 w-full rounded-md border px-3 text-sm', itemFieldClass)}
                        >
                          <option value="BOTH">Aparece nos dois</option>
                          <option value="RETAIL">Somente comprar agora</option>
                          <option value="PARTY_PREORDER">Somente encomenda de festa</option>
                        </select>
                      </div>
                      <div>
                        <Label htmlFor="item-party-unit-count">Unidades reais por item</Label>
                        <Input
                          id="item-party-unit-count"
                          type="number"
                          min={1}
                          value={partyUnitCount}
                          onChange={(e) => setPartyUnitCount(Math.max(1, Number(e.target.value || 1)))}
                          className={cn('mt-1', itemFieldClass)}
                        />
                        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                          Ex.: produto &quot;100 mini coxinhas&quot; deve usar 100.
                        </p>
                      </div>
                    </div>
                  ) : null}

                  {!isNew && productId ? (
                    <MenuEditorRecipeSection productId={productId} fieldClass={itemFieldClass} />
                  ) : null}

                  <div>
                    <Label htmlFor="item-pdv" className="inline-flex items-center gap-1">
                      Código PDV
                      <Info className="h-3.5 w-3.5 text-gray-400" aria-hidden />
                    </Label>
                    <Input
                      id="item-pdv"
                      value={pdvCode}
                      onChange={(e) => setPdvCode(e.target.value)}
                      placeholder="Digite o código PDV do produto"
                      className={cn('mt-1', itemFieldClass)}
                    />
                  </div>

                  <div>
                    <Label htmlFor="item-price">Preço</Label>
                    <div className={cn('mt-1 flex max-w-xs items-center rounded-md border', itemFieldClass)}>
                      <MenuEditorMoneyInput
                        id="item-price"
                        value={price}
                        onChange={setPrice}
                      />
                    </div>
                  </div>

                  <div>
                    <Label>Variações (ex.: Cru / Frito)</Label>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      {isSalgateria
                        ? 'Cadastre um produto por sabor (Coxinha, Kibe…). Em cada um, use Cru e Frito e vincule o grupo de atacado na aba Festa.'
                        : 'Opcional. Use para opções como tamanho ou modo de preparo.'}
                    </p>
                    <div className="mt-2 space-y-2">
                      {variants.map((v, idx) => (
                        <div key={idx} className="rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                          <div className="flex flex-wrap items-center gap-2">
                            <Input
                              value={v.name}
                              onChange={(e) => updateVariant(idx, 'name', e.target.value)}
                              placeholder="Ex.: Frito"
                              className={cn('min-w-[8rem] flex-1', itemFieldClass)}
                            />
                            <div className="w-32">
                              <div className={cn('flex items-center rounded-md border', itemFieldClass)}>
                                <MenuEditorMoneyInput
                                  value={v.price}
                                  onChange={(next) => updateVariant(idx, 'price', next)}
                                />
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeVariant(idx)}
                              className="text-red-400 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                          {isSalgateria ? (
                            <select
                              value={v.bulkPricingGroupId ?? ''}
                              onChange={(e) => updateVariantBulkGroup(idx, e.target.value)}
                              className={cn('mt-2 h-10 w-full rounded-md border px-3 text-sm', itemFieldClass)}
                            >
                              <option value="">Sem atacado por quantidade</option>
                              {bulkPricingGroups.map((g) => (
                                <option key={g.id} value={g.id}>
                                  {g.name}
                                </option>
                              ))}
                            </select>
                          ) : null}
                        </div>
                      ))}
                      <Button type="button" variant="outline" onClick={addVariant} className="w-full border-dashed">
                        <Plus className="mr-1 h-4 w-4" />
                        Adicionar variação
                      </Button>
                    </div>
                  </div>

                  <div>
                    <Label>Tamanho da porção</Label>
                    <div className="mt-1 flex max-w-md gap-2">
                      <Input
                        value={portionSize}
                        onChange={(e) => setPortionSize(e.target.value.replace(/[^\d.,]/g, ''))}
                        placeholder=""
                        className={cn('flex-1', itemFieldClass)}
                      />
                      <select
                        value={portionUnit}
                        onChange={(e) => setPortionUnit(e.target.value as PortionUnit)}
                        className={cn('h-10 w-28 rounded-md border px-2 text-sm', itemFieldClass)}
                      >
                        {PORTION_UNITS.map((u) => (
                          <option key={u} value={u}>
                            {u === 'un' ? 'Unidade' : u}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="item-serves">Serve até</Label>
                    <div className="mt-1 flex max-w-xs items-center gap-2">
                      <Input
                        id="item-serves"
                        value={servesUpTo}
                        onChange={(e) => setServesUpTo(e.target.value.replace(/\D/g, ''))}
                        inputMode="numeric"
                        className={cn('w-24', itemFieldClass)}
                      />
                      <span className="text-sm text-gray-600 dark:text-gray-400">pessoa</span>
                    </div>
                  </div>

                  <ProductCatalogDiscountFields
                    discountEnabled={discountEnabled}
                    onDiscountEnabledChange={setDiscountEnabled}
                    discountType={discountType}
                    onDiscountTypeChange={setDiscountType}
                    discountPercent={discountPercent}
                    onDiscountPercentChange={setDiscountPercent}
                    discountFixedAmount={discountFixedAmount}
                    onDiscountFixedAmountChange={setDiscountFixedAmount}
                    listPrice={parseMoney(price)}
                    fieldClass={itemFieldClass}
                  />
                </div>
              </section>

              <section>
                <h3 className="mb-2 text-sm font-semibold text-gray-900 dark:text-white">Complementos</h3>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setComplementPickerOpen(true)}
                  className="h-10 w-full max-w-md border-blue-500 text-blue-600 hover:bg-blue-50 dark:border-blue-500 dark:text-blue-400"
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  Adicionar complemento
                </Button>
                {complementGroupIds.length === 0 ? (
                  <p className="mt-3 text-center text-sm text-gray-400">
                    Nenhum complemento adicionado
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {complementGroupIds.map((id) => {
                      const g = complementLibrary.find((x) => x.id === id)
                      return (
                        <li
                          key={id}
                          className="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-50/80 px-3 py-2 dark:border-gray-600 dark:bg-gray-900/40"
                        >
                          <span className="text-sm font-medium text-gray-900 dark:text-white">
                            {g?.name ?? 'Complemento'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setComplementGroupIds((prev) => prev.filter((x) => x !== id))
                            }
                            className="text-gray-400 hover:text-red-600"
                            aria-label="Remover"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>

              <section>
                <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                  Galeria de fotos do produto
                </h3>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Adicione fotos extras para o produto que aparecerão em formato de carrossel na
                  página de produto detalhado.
                </p>
                <p className="mt-3 text-xs font-medium text-gray-700 dark:text-gray-300">
                  Fotos extras
                </p>
                <div className="mt-2 flex flex-wrap gap-3">
                  {gallerySlots.map((url, idx) => (
                    <MenuEditorImageUpload
                      key={idx}
                      value={url}
                      onChange={(next) => {
                        setGallerySlots((prev) =>
                          prev.map((slot, i) => (i === idx ? next : slot))
                        )
                      }}
                    />
                  ))}
                </div>
              </section>

              <section>
                <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  Classificações
                </h3>
                <p className="mb-3 text-xs text-gray-500 dark:text-gray-400">
                  Selecione as características para ajudar seus clientes
                </p>
                {(['Restrições', 'Bebidas'] as const).map((group) => {
                  const items = FOOD_TAGS.filter((t) => t.group === group)
                  if (items.length === 0) return null
                  return (
                    <div key={group} className="mb-3">
                      <p className="mb-1.5 text-xs font-medium text-gray-600 dark:text-gray-400">
                        {group}
                      </p>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {items.map((tag) => (
                          <label
                            key={tag.key}
                            className={`flex cursor-pointer items-center gap-2 rounded-lg border p-2 text-sm transition-colors ${
                              tags.includes(tag.key)
                                ? 'border-blue-300 bg-blue-50 dark:border-blue-700 dark:bg-blue-900/20'
                                : 'border-gray-200 bg-white hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800/80'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={tags.includes(tag.key)}
                              onChange={() => toggleTag(tag.key)}
                              className="h-4 w-4 accent-blue-600"
                            />
                            <span>
                              {tag.emoji} {tag.label}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </section>

              <MenuEditorAvailabilitySection
                entityLabel="produto"
                schedule={availabilitySchedule}
                mode={availabilityMode}
                onScheduleChange={setAvailabilitySchedule}
                onModeChange={setAvailabilityMode}
                className="border-0 bg-transparent p-0 dark:bg-transparent"
              />
              <p className="-mt-2 text-xs text-gray-500 dark:text-gray-400">
                Sem períodos neste produto, vale a agenda da categoria (se configurada).
              </p>
            </>
          )}

          {/* Salvar no fim do formulário — só mobile */}
          <div className="border-t pt-4 md:hidden">{saveActions()}</div>
        </div>

        {/* Barra flutuante (desktop): acompanha o scroll e permanece visível */}
        <div
          className={cn(
            'sticky bottom-0 z-20 hidden border-t border-gray-200 bg-white/95 px-5 py-3',
            'shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur-md',
            'dark:border-gray-700 dark:bg-gray-800/95 dark:shadow-[0_-8px_24px_rgba(0,0,0,0.35)]',
            'md:block'
          )}
        >
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-4">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {isNew ? 'Novo item' : 'Editando'} · {name.trim() || 'Sem nome'}
            </p>
            {saveActions()}
          </div>
        </div>
      </div>
    </div>
  )
}
