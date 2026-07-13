'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createProduct, createProductExtra } from '@/server/actions/product'
import { useTenantId } from '@/contexts/TenantContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ImageUpload } from '@/components/shared/ImageUpload'
import { toast } from '@/hooks/useToast'
import { ArrowLeft, ChevronDown, ChevronUp, Layers, Package, Plus, Star, Trash2, X } from 'lucide-react'
import { AvailabilityScheduleEditor, type AvailabilityScheduleRow } from '@/components/tenant/AvailabilityScheduleEditor'
import { MenuTemplatePicker } from '@/components/tenant/MenuTemplatePicker'
import {
  cloneDefaultGroups,
  getMenuTemplate,
  storedGroupsToComposerDraft,
  type MenuTemplateKey,
  type StoredOptionGroup,
} from '@/lib/menu/menu-templates'
import { ProductCatalogDiscountFields } from '@/components/tenant/ProductCatalogDiscountFields'
import {
  loadProductDiscountEditorState,
  resolveProductDiscountSave,
  type CatalogDiscountType,
} from '@/lib/menu/product-catalog-discount'

type SelectionType = 'CHECKBOX' | 'RADIO' | 'QUANTITY'
type Mode = 'choose' | 'simple' | 'options'

type OptionItem = { id: string; name: string; price: string; isOutOfStock: boolean; chargeEvenIfIncluded: boolean }
type OptionGroup = {
  id: string
  key: string
  name: string
  selectionType: SelectionType
  minRequired: string
  maxAllowed: string
  includedCount: string
  allowExtra: boolean
  maxExtraCount: string
  extraUnitPrice: string
  autoAdvance: boolean
  showPriceOnlyAfterIncluded: boolean
  items: OptionItem[]
}

type ProductApi = {
  id: string
  name: string
  description?: string | null
  image?: string | null
  price: number
  discountPercent?: number | null
  catalogDiscountType?: string | null
  discountFixedAmount?: number | null
  comparePrice?: number | null
  categoryId: string
  order?: number
  trackStock?: boolean
  stockQty?: number | null
  lowStockThreshold?: number | null
  isFeatured?: boolean
  isActive?: boolean
  availabilityEnabled?: boolean
  availabilitySchedule?: AvailabilityScheduleRow[] | null
  availabilityMode?: 'INHERIT' | 'HIDE' | 'UNAVAILABLE'
  isBuildYourOwn?: boolean
  buildYourOwnCustomGroups?: unknown
  variants?: unknown[]
  extras?: Array<{
    id?: string
    name?: string
    price?: number
    kind?: string | null
    groupKey?: string | null
    isOutOfStock?: boolean
    chargeEvenIfIncluded?: boolean
  }>
}

type BuildGroupApi = {
  key?: string
  name?: string
  selectionType?: SelectionType
  minRequired?: number | null
  maxAllowed?: number | null
  includedCount?: number | null
  allowExtra?: boolean
  maxExtraCount?: number | null
  extraUnitPrice?: number | null
  autoAdvance?: boolean
  showPriceOnlyAfterIncluded?: boolean
  order?: number
}

type Props = {
  isOpen: boolean
  onClose: () => void
  onSuccess?: () => void
  categories: Array<{ id: string; name: string }>
  editProductId?: string | null
  /** Pré-seleciona categoria ao criar (ex.: editor de cardápio) */
  initialCategoryId?: string | null
}

const emptyForm = () => ({
  name: '',
  description: '',
  image: '',
  price: '',
  discountEnabled: false,
  discountType: 'PERCENTAGE' as CatalogDiscountType,
  discountPercent: '',
  discountFixedAmount: '',
  categoryId: '',
  order: '',
  trackStock: false,
  stockQty: '',
  lowStockThreshold: '',
  isFeatured: false,
  isActive: true,
  availabilityEnabled: false,
  availabilitySchedule: [] as AvailabilityScheduleRow[],
  availabilityMode: 'INHERIT' as 'INHERIT' | 'HIDE' | 'UNAVAILABLE',
})

const slugify = (v: string) =>
  v
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

const createItem = () => ({ id: Math.random().toString(36).slice(2, 10), name: '', price: '', isOutOfStock: false, chargeEvenIfIncluded: false })
const createGroup = (): OptionGroup => ({
  id: Math.random().toString(36).slice(2, 10),
  key: '',
  name: '',
  selectionType: 'CHECKBOX',
  minRequired: '',
  maxAllowed: '',
  includedCount: '',
  allowExtra: false,
  maxExtraCount: '',
  extraUnitPrice: '',
  autoAdvance: false,
  showPriceOnlyAfterIncluded: false,
  items: [createItem()],
})

// ─── Presets de grupo ─────────────────────────────────────────────────────────
type GroupPreset = 'radio_required' | 'checkbox_optional' | 'quantity'
const GROUP_PRESETS: Array<{ key: GroupPreset; label: string; desc: string; badge: string; badgeColor: string; icon: string }> = [
  {
    key: 'radio_required',
    label: 'Escolha obrigatória',
    desc: 'Cliente escolhe exatamente 1 opção. Ex: Sim/Não, Tipo de preparo, Ponto da carne.',
    badge: 'obrigatório',
    badgeColor: 'bg-violet-100 text-violet-700',
    icon: '🔘',
  },
  {
    key: 'checkbox_optional',
    label: 'Múltipla escolha',
    desc: 'Cliente pode marcar várias opções. Ex: Adicionais, Molhos, Complementos.',
    badge: 'opcional',
    badgeColor: 'bg-blue-100 text-blue-700',
    icon: '☑️',
  },
  {
    key: 'quantity',
    label: 'Contador de quantidade',
    desc: 'Cliente define quantas unidades de cada item. Ex: Número de tapiocas, bebidas.',
    badge: 'contador',
    badgeColor: 'bg-amber-100 text-amber-700',
    icon: '🔢',
  },
]

function applyPreset(g: OptionGroup, preset: GroupPreset): Partial<OptionGroup> {
  if (preset === 'radio_required') {
    return { selectionType: 'RADIO', minRequired: '1', maxAllowed: '1', includedCount: '', allowExtra: false, autoAdvance: true }
  }
  if (preset === 'checkbox_optional') {
    return { selectionType: 'CHECKBOX', minRequired: '0', maxAllowed: '', includedCount: '', allowExtra: false, autoAdvance: false }
  }
  return { selectionType: 'QUANTITY', minRequired: '0', maxAllowed: '', includedCount: '', allowExtra: false, autoAdvance: false }
}

function detectPreset(g: OptionGroup): GroupPreset | null {
  if (g.selectionType === 'RADIO' && g.minRequired === '1') return 'radio_required'
  if (g.selectionType === 'CHECKBOX') return 'checkbox_optional'
  if (g.selectionType === 'QUANTITY') return 'quantity'
  return null
}

function GroupEditor({
  g, idx, onChange, onDelete, slugify: slugifyFn, createItem: createItemFn,
}: {
  g: OptionGroup
  idx: number
  onChange: (patch: Partial<OptionGroup>) => void
  onDelete: () => void
  slugify: (v: string) => string
  createItem: () => OptionGroup['items'][number]
}) {
  const [showAdvanced, setShowAdvanced] = useState(false)
  const preset = detectPreset(g)
  const hasPreset = preset !== null

  return (
    <div className="rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900">
      {/* Header */}
      <div className="flex items-center justify-between rounded-t-xl border-b border-gray-100 bg-gray-50 px-4 py-2.5 dark:border-gray-700 dark:bg-gray-800/50">
        <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">Etapa {idx + 1}</p>
        <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={onDelete}>
          <Trash2 className="h-3.5 w-3.5 text-red-500" />
        </Button>
      </div>

      <div className="space-y-4 p-4">
        {/* Presets */}
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Tipo de grupo</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {GROUP_PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => onChange(applyPreset(g, p.key))}
                className={`rounded-xl border-2 p-3 text-left transition-all ${
                  preset === p.key
                    ? 'border-violet-500 bg-violet-50 dark:border-violet-500 dark:bg-violet-950/30'
                    : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50 dark:border-gray-700 dark:hover:border-gray-600'
                }`}
              >
                <span className="text-lg leading-none">{p.icon}</span>
                <p className="mt-1.5 text-xs font-semibold leading-tight text-gray-800 dark:text-gray-200">{p.label}</p>
                <p className="mt-0.5 text-[10px] leading-tight text-gray-500 dark:text-gray-400">{p.desc}</p>
                <span className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${p.badgeColor}`}>
                  {p.badge}
                </span>
              </button>
            ))}
          </div>
          {!hasPreset ? (
            <p className="mt-1.5 text-xs text-amber-600">Selecione um tipo acima para facilitar a configuração.</p>
          ) : null}
        </div>

        {/* Nome da etapa */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-gray-600 dark:text-gray-400">
            Pergunta / nome da etapa *
          </label>
          <Input
            placeholder={
              preset === 'radio_required'
                ? 'Ex: Deseja empanar? · Ponto da carne · Tamanho'
                : preset === 'checkbox_optional'
                ? 'Ex: Adicionais · Molhos · Complementos'
                : 'Ex: Quantas unidades?'
            }
            value={g.name}
            onChange={(e) => onChange({ name: e.target.value, key: slugifyFn(e.target.value) })}
          />
        </div>

        {/* Itens / opções */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              {preset === 'radio_required' ? 'Opções (cliente escolhe 1)' : preset === 'checkbox_optional' ? 'Itens disponíveis' : 'Itens com quantidade'}
            </label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => onChange({ items: [...g.items, createItemFn()] })}
            >
              <Plus className="mr-1 h-3 w-3" />Opção
            </Button>
          </div>
          <div className="space-y-2">
            {g.items.map((it) => (
              <div key={it.id} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
                <input
                  type="text"
                  placeholder={preset === 'radio_required' ? 'Ex: Não, Sim, Ao ponto…' : 'Nome do item'}
                  value={it.name}
                  className="h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-violet-500 dark:border-gray-600 dark:bg-gray-950 dark:text-gray-100"
                  onChange={(e) =>
                    onChange({ items: g.items.map((z) => z.id === it.id ? { ...z, name: e.target.value } : z) })
                  }
                />
                <div className="flex h-10 w-full overflow-hidden rounded-md border border-gray-300 dark:border-gray-600">
                  <span className="flex shrink-0 items-center bg-gray-100 px-2.5 text-sm text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                    +R$
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0,00"
                    value={it.price}
                    className="min-w-0 flex-1 bg-white px-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-violet-500 dark:bg-gray-950 dark:text-gray-100"
                    onChange={(e) =>
                      onChange({ items: g.items.map((z) => z.id === it.id ? { ...z, price: e.target.value } : z) })
                    }
                    onBlur={(e) => {
                      const raw = e.target.value.replace(',', '.').trim()
                      const num = parseFloat(raw)
                      if (!isNaN(num) && raw !== '') {
                        const formatted = num.toFixed(2).replace('.', ',')
                        onChange({ items: g.items.map((z) => z.id === it.id ? { ...z, price: formatted } : z) })
                      } else if (raw === '') {
                        onChange({ items: g.items.map((z) => z.id === it.id ? { ...z, price: '' } : z) })
                      }
                    }}
                  />
                </div>
                <button
                  type="button"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-gray-200 text-gray-400 hover:border-red-300 hover:text-red-500 dark:border-gray-700"
                  onClick={() => onChange({ items: g.items.filter((z) => z.id !== it.id) })}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Configurações avançadas (colapsável) */}
        <button
          type="button"
          className="flex w-full items-center gap-1.5 text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
          onClick={() => setShowAdvanced((v) => !v)}
        >
          {showAdvanced ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          Configurações avançadas (mínimo, máximo, adicionais…)
        </button>

        {showAdvanced ? (
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800/40">
            <div className="grid gap-2 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-gray-500">Mínimo obrigatório</label>
                <Input
                  placeholder="0"
                  value={g.minRequired}
                  onChange={(e) => onChange({ minRequired: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-gray-500">Máximo permitido</label>
                <Input
                  placeholder="sem limite"
                  value={g.maxAllowed}
                  onChange={(e) => onChange({ maxAllowed: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-gray-500">Inclusos no preço</label>
                <Input
                  placeholder="0"
                  value={g.includedCount}
                  onChange={(e) => onChange({ includedCount: e.target.value })}
                />
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-4 text-sm">
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={g.autoAdvance} onChange={(e) => onChange({ autoAdvance: e.target.checked })} />
                Autoavanço
              </label>
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={g.showPriceOnlyAfterIncluded} onChange={(e) => onChange({ showPriceOnlyAfterIncluded: e.target.checked })} />
                Mostrar preço só após inclusos
              </label>
            </div>
            <div className="mt-3 rounded-lg border border-gray-200 p-2 dark:border-gray-700">
              <label className="inline-flex items-center gap-2 text-sm">
                <input type="checkbox" checked={g.allowExtra} onChange={(e) => onChange({ allowExtra: e.target.checked })} />
                Permitir adicionais pagos
              </label>
              {g.allowExtra ? (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <Input placeholder="Máx. adicionais" value={g.maxExtraCount} onChange={(e) => onChange({ maxExtraCount: e.target.value })} />
                  <Input placeholder="Preço por adicional" value={g.extraUnitPrice} onChange={(e) => onChange({ extraUnitPrice: e.target.value })} />
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function ProductComposerModal({
  isOpen,
  onClose,
  onSuccess,
  categories,
  editProductId = null,
  initialCategoryId = null,
}: Props) {
  const router = useRouter()
  const tenantId = useTenantId()
  const [mode, setMode] = useState<Mode>('choose')
  const [form, setForm] = useState(emptyForm)
  const [groups, setGroups] = useState<OptionGroup[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [categoryDefaultGroups, setCategoryDefaultGroups] = useState<StoredOptionGroup[] | null>(null)
  /** Preserva se o produto original era isBuildYourOwn para não sobrescrever ao salvar grupos standalone (bordas). */
  const [originalIsBuildYourOwn, setOriginalIsBuildYourOwn] = useState(false)
  const isEdit = Boolean(editProductId)

  const draftToOptionGroups = (drafts: ReturnType<typeof storedGroupsToComposerDraft>): OptionGroup[] =>
    drafts.map((d) => ({
      id: Math.random().toString(36).slice(2, 10),
      key: d.key,
      name: d.name,
      selectionType: d.selectionType,
      minRequired: d.minRequired,
      maxAllowed: d.maxAllowed,
      includedCount: d.includedCount,
      allowExtra: d.allowExtra,
      maxExtraCount: d.maxExtraCount,
      extraUnitPrice: d.extraUnitPrice,
      autoAdvance: d.autoAdvance,
      showPriceOnlyAfterIncluded: d.showPriceOnlyAfterIncluded,
      items: d.items.length > 0
        ? d.items.map((it) => ({
            id: Math.random().toString(36).slice(2, 10),
            name: it.name,
            price: it.price,
            isOutOfStock: false,
            chargeEvenIfIncluded: false,
          }))
        : [createItem()],
    }))

  const applyProductTemplate = (key: MenuTemplateKey) => {
    const template = getMenuTemplate(key)
    if (!template) return
    if (template.productMode === 'simple') {
      setMode('simple')
      setGroups([])
      return
    }
    setMode('options')
    const drafts = storedGroupsToComposerDraft(cloneDefaultGroups(template))
    setGroups(drafts.length > 0 ? draftToOptionGroups(drafts) : [createGroup()])
  }

  const loadCategoryDefaultSteps = () => {
    if (!categoryDefaultGroups?.length) return
    const drafts = storedGroupsToComposerDraft(categoryDefaultGroups)
    const fromCategory = draftToOptionGroups(drafts)
    const existingKeys = new Set(groups.map((g) => slugify(g.key || g.name)))
    const merged = [...groups]
    for (const g of fromCategory) {
      if (!existingKeys.has(g.key)) {
        merged.push(g)
        existingKeys.add(g.key)
      }
    }
    setGroups(merged.length > 0 ? merged : [createGroup()])
    setMode('options')
    toast({ title: 'Etapas da categoria adicionadas' })
  }

  const mapBuildGroupsForEdit = (product: ProductApi): OptionGroup[] => {
    const buildGroupsRaw = Array.isArray(product.buildYourOwnCustomGroups) ? (product.buildYourOwnCustomGroups as BuildGroupApi[]) : []
    const extras = Array.isArray(product.extras) ? product.extras : []
    const groupsFromConfig = buildGroupsRaw
      .map((g, idx) => {
        const key = slugify(String(g?.key || g?.name || `etapa-${idx + 1}`))
        const items = extras
          .filter((e) => (e.kind === 'GROUP' || !e.kind) && slugify(String(e.groupKey || '')) === key)
          .map((e) => ({
            id: e.id || Math.random().toString(36).slice(2, 10),
            name: e.name || '',
            price: e.price != null ? String(e.price) : '',
            isOutOfStock: Boolean(e.isOutOfStock),
            chargeEvenIfIncluded: Boolean(e.chargeEvenIfIncluded),
          }))
        return {
          id: Math.random().toString(36).slice(2, 10),
          key,
          name: String(g?.name || `Etapa ${idx + 1}`),
          selectionType: g?.selectionType === 'RADIO' || g?.selectionType === 'QUANTITY' ? g.selectionType : 'CHECKBOX',
          minRequired: g?.minRequired != null ? String(g.minRequired) : '',
          maxAllowed: g?.maxAllowed != null ? String(g.maxAllowed) : '',
          includedCount: g?.includedCount != null ? String(g.includedCount) : '',
          allowExtra: Boolean(g?.allowExtra),
          maxExtraCount: g?.maxExtraCount != null ? String(g.maxExtraCount) : '',
          extraUnitPrice: g?.extraUnitPrice != null ? String(g.extraUnitPrice) : '',
          autoAdvance: Boolean(g?.autoAdvance),
          showPriceOnlyAfterIncluded: Boolean(g?.showPriceOnlyAfterIncluded),
          items: items.length > 0 ? items : [createItem()],
          order: g?.order ?? idx,
        } as OptionGroup & { order: number }
      })
      .sort((a, b) => a.order - b.order)
      .map(({ order: _order, ...group }) => group)

    if (groupsFromConfig.length > 0) return groupsFromConfig

    const groupedByKey = extras
      .filter((e) => e.kind === 'GROUP')
      .reduce<Record<string, ProductApi['extras']>>((acc, extra) => {
        const key = slugify(String(extra.groupKey || 'grupo'))
        if (!acc[key]) acc[key] = []
        acc[key]!.push(extra)
        return acc
      }, {})

    const fallbackGroups = Object.entries(groupedByKey).map(([key, groupExtras], idx) => ({
      id: Math.random().toString(36).slice(2, 10),
      key,
      name: key.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      selectionType: 'CHECKBOX' as SelectionType,
      minRequired: '',
      maxAllowed: '',
      includedCount: '',
      allowExtra: false,
      maxExtraCount: '',
      extraUnitPrice: '',
      autoAdvance: false,
      showPriceOnlyAfterIncluded: false,
      items: (groupExtras || []).map((e) => ({
        id: e?.id || `${key}-${idx}`,
        name: e?.name || '',
        price: e?.price != null ? String(e.price) : '',
        isOutOfStock: Boolean(e?.isOutOfStock),
        chargeEvenIfIncluded: Boolean(e?.chargeEvenIfIncluded),
      })),
    }))

    return fallbackGroups.length > 0 ? fallbackGroups : [createGroup()]
  }

  useEffect(() => {
    if (!isOpen) {
      setMode('choose'); setForm(emptyForm()); setGroups([]); setLoading(false); setError('')
      return
    }
    if (!isEdit) {
      const base = emptyForm()
      if (initialCategoryId) {
        setForm({ ...base, categoryId: initialCategoryId })
      } else {
        setForm(base)
      }
      setMode('choose')
      setGroups([])
      setError('')
    }
    if (isEdit && editProductId) {
      setLoading(true)
      fetch(`/api/products/${editProductId}`)
        .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
        .then(({ ok, j }) => {
          if (!ok) throw new Error(j.error || 'Erro ao carregar')
          const p = j.product as ProductApi
          const discountState = loadProductDiscountEditorState({
            price: Number(p.price ?? 0),
            discountPercent: p.discountPercent,
            catalogDiscountType: p.catalogDiscountType,
            discountFixedAmount: p.discountFixedAmount,
            comparePrice: p.comparePrice,
          })
          setForm({
            name: p.name ?? '', description: p.description ?? '', image: p.image ?? '',
            price: String(discountState.listPrice),
            discountEnabled: discountState.discountEnabled,
            discountType: discountState.discountType,
            discountPercent: discountState.discountPercent,
            discountFixedAmount: discountState.discountFixedAmount,
            categoryId: p.categoryId ?? '', order: String(p.order ?? 0),
            trackStock: Boolean(p.trackStock), stockQty: p.stockQty != null ? String(p.stockQty) : '',
            lowStockThreshold: p.lowStockThreshold != null ? String(p.lowStockThreshold) : '',
            isFeatured: Boolean(p.isFeatured), isActive: p.isActive !== false,
            availabilityEnabled: Boolean(p.availabilityEnabled),
            availabilitySchedule: Array.isArray(p.availabilitySchedule) ? p.availabilitySchedule : [],
            availabilityMode: p.availabilityMode === 'HIDE' || p.availabilityMode === 'UNAVAILABLE' ? p.availabilityMode : 'INHERIT',
          })
          const hasCustomGroups = Array.isArray(p.buildYourOwnCustomGroups) && (p.buildYourOwnCustomGroups as unknown[]).length > 0
          if (p.isBuildYourOwn || hasCustomGroups) {
            setGroups(mapBuildGroupsForEdit(p))
            setOriginalIsBuildYourOwn(Boolean(p.isBuildYourOwn))
            setMode('options')
          } else {
            setOriginalIsBuildYourOwn(false)
            setGroups([])
            setMode('simple')
          }
        })
        .catch((e) => setError(e instanceof Error ? e.message : 'Erro'))
        .finally(() => setLoading(false))
    }
  }, [isOpen, isEdit, editProductId, initialCategoryId])

  useEffect(() => {
    if (!isOpen || isEdit || !form.categoryId) {
      setCategoryDefaultGroups(null)
      return
    }
    let cancelled = false
    fetch(`/api/categories/${form.categoryId}`)
      .then((r) => r.json())
      .then((j) => {
        if (cancelled) return
        const raw = j?.category?.defaultOptionGroups
        setCategoryDefaultGroups(Array.isArray(raw) && raw.length > 0 ? raw : null)
      })
      .catch(() => {
        if (!cancelled) setCategoryDefaultGroups(null)
      })
    return () => {
      cancelled = true
    }
  }, [isOpen, isEdit, form.categoryId])

  const normalizedGroups = useMemo(
    () =>
      groups.map((g, idx) => ({
        ...g,
        key: slugify(g.key || g.name || `etapa-${idx + 1}`),
      })),
    [groups]
  )

  if (!isOpen) return null

  const toFloat = (v: string) => parseFloat(v.replace(',', '.'))
  const listPrice = toFloat(form.price || '0')
  const discountSave = resolveProductDiscountSave(
    listPrice,
    form.discountEnabled,
    form.discountType,
    form.discountType === 'FIXED' ? form.discountFixedAmount : form.discountPercent
  )
  const price = discountSave.price
  const discountPercent = discountSave.discountPercent
  const order = Number.isFinite(parseInt(form.order, 10)) ? parseInt(form.order, 10) : 0
  const stockQty = form.trackStock && form.stockQty ? parseInt(form.stockQty, 10) : null
  const lowStockThreshold = form.trackStock && form.lowStockThreshold ? parseInt(form.lowStockThreshold, 10) : null

  const saveSimple = async (e: React.FormEvent) => {
    e.preventDefault(); setError('')
    if (!tenantId) return setError('Sessão inválida')
    if (!form.name.trim()) return setError('Informe nome')
    if (!form.categoryId) return setError('Selecione categoria')
    if (!Number.isFinite(price) || price < 0) return setError('Preço inválido')
    setLoading(true)
    try {
      if (isEdit && editProductId) {
        const res = await fetch(`/api/products/${editProductId}`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...form,
            price,
            comparePrice: null,
            discountPercent,
            order,
            stockQty,
            lowStockThreshold,
            isBuildYourOwn: false,
            variants: undefined,
            extras: undefined,
          }),
        })
        const j = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(j.error || 'Erro ao salvar')
        toast({ title: 'Produto atualizado' }); onSuccess?.(); onClose(); router.refresh(); return
      }
      const created = await createProduct({
        ...form,
        price,
        comparePrice: discountSave.comparePrice,
        discountPercent,
        catalogDiscountType: discountSave.catalogDiscountType,
        discountFixedAmount: discountSave.discountFixedAmount,
        order,
        stockQty,
        lowStockThreshold,
        isBuildYourOwn: false,
        tags: [],
      }, tenantId)
      if (created.error) throw new Error(created.error)
      toast({ title: 'Produto criado' }); onSuccess?.(); onClose(); router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro')
    } finally {
      setLoading(false)
    }
  }

  const saveOptions = async (e: React.FormEvent) => {
    e.preventDefault(); setError('')
    if (!tenantId) return setError('Sessão inválida')
    if (!form.name.trim()) return setError('Informe nome')
    if (!form.categoryId) return setError('Selecione categoria')
    if (!Number.isFinite(price) || price < 0) return setError('Preço inválido')
    if (normalizedGroups.length === 0) return setError('Adicione pelo menos uma etapa')
    for (const g of normalizedGroups) {
      if (!g.name.trim()) return setError('Toda etapa precisa de nome')
      if (g.items.filter((i) => i.name.trim()).length === 0) return setError(`A etapa "${g.name}" precisa de itens`)
    }
    setLoading(true)
    try {
      const buildYourOwnCustomGroups = normalizedGroups.map((g, idx) => {
        const minRequired = g.minRequired ? parseInt(g.minRequired, 10) : 0
        let includedCount = g.includedCount ? parseInt(g.includedCount, 10) : 0
        const itemCount = g.items.filter((i) => i.name.trim()).length
        /** Evita cardápio quebrado (mín. 1, “inclusos” 0 impedia qualquer clique no grupo). */
        if (includedCount <= 0 && minRequired > 0 && itemCount > 0) {
          includedCount = Math.min(minRequired, itemCount)
        }
        return {
        key: g.key, name: g.name.trim(), order: idx,
        minRequired,
        maxAllowed: g.maxAllowed ? parseInt(g.maxAllowed, 10) : null,
        includedCount,
        allowExtra: g.allowExtra,
        maxExtraCount: g.maxExtraCount ? parseInt(g.maxExtraCount, 10) : null,
        extraUnitPrice: g.allowExtra ? toFloat(g.extraUnitPrice || '0') : 0,
        autoAdvance: g.autoAdvance,
        selectionType: g.selectionType,
        showPriceOnlyAfterIncluded: g.showPriceOnlyAfterIncluded,
      }
      })
      const extrasPayload = normalizedGroups.flatMap((g) =>
        g.items
          .filter((item) => item.name.trim())
          .map((item) => ({
            id: item.id.length > 10 ? item.id : undefined,
            name: item.name.trim(),
            price: toFloat(item.price || '0'),
            kind: 'GROUP',
            groupKey: g.key,
            isOutOfStock: Boolean(item.isOutOfStock),
            chargeEvenIfIncluded: Boolean(item.chargeEvenIfIncluded),
          }))
      )

      if (isEdit && editProductId) {
        const res = await fetch(`/api/products/${editProductId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...form,
            price,
            comparePrice: null,
            discountPercent,
            order,
            stockQty,
            lowStockThreshold,
            isBuildYourOwn: originalIsBuildYourOwn,
            variants: originalIsBuildYourOwn ? [] : undefined,
            extras: extrasPayload,
            buildYourOwnCustomGroups,
          }),
        })
        const j = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(j.error || 'Erro ao salvar')
        toast({ title: 'Produto com opções atualizado' }); onSuccess?.(); onClose(); router.refresh(); return
      }

      const created = await createProduct({
        ...form,
        price,
        comparePrice: discountSave.comparePrice,
        discountPercent,
        catalogDiscountType: discountSave.catalogDiscountType,
        discountFixedAmount: discountSave.discountFixedAmount,
        order,
        stockQty,
        lowStockThreshold,
        isBuildYourOwn: true,
        buildYourOwnCustomGroups,
      }, tenantId)
      if (created.error || !created.data?.id) throw new Error(created.error || 'Erro ao criar produto')
      for (const g of normalizedGroups) {
        for (const item of g.items) {
          if (!item.name.trim()) continue
          await createProductExtra({
            productId: created.data.id,
            name: item.name.trim(),
            price: toFloat(item.price || '0'),
            kind: 'GROUP',
            groupKey: g.key,
            isOutOfStock: false,
            chargeEvenIfIncluded: item.chargeEvenIfIncluded ?? false,
          }, tenantId)
        }
      }
      toast({ title: 'Produto com opções criado' }); onSuccess?.(); onClose(); router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-4">
      <button type="button" className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={`relative z-[1] flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-900 sm:rounded-2xl ${
          mode === 'choose' && !isEdit ? 'max-w-xl' : 'max-w-4xl'
        }`}
      >
        <header className="flex items-center justify-between border-b border-gray-100 px-4 py-3 dark:border-gray-800">
          <div className="flex items-center gap-2">
            {mode !== 'choose' && !isEdit ? <Button type="button" size="icon" variant="ghost" onClick={() => setMode('choose')}><ArrowLeft className="h-4 w-4" /></Button> : null}
            <h2 className="text-lg font-bold">{mode === 'choose' ? 'Novo produto' : mode === 'simple' ? (isEdit ? 'Editar produto simples' : 'Produto simples') : (isEdit ? 'Produto com opções' : 'Produto com opções')}</h2>
          </div>
          <Button type="button" size="icon" variant="ghost" onClick={onClose}><X className="h-4 w-4" /></Button>
        </header>
        <div className={`min-h-0 overflow-y-auto ${mode === 'choose' && !isEdit ? 'p-3 sm:p-4' : 'flex-1 p-4'}`}>
          {loading && mode === 'choose' ? <p className="text-sm text-gray-500">Carregando...</p> : null}
          {mode === 'choose' && !isEdit ? (
            <div className="mx-auto w-full max-w-lg space-y-4">
            <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-2.5">
              <button
                type="button"
                onClick={() => setMode('simple')}
                className="group min-h-[92px] rounded-xl border border-blue-200/80 bg-gradient-to-br from-blue-50/90 to-white p-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-lg dark:border-blue-900/50 dark:from-blue-950/20 dark:to-gray-900 dark:hover:border-blue-600 sm:min-h-[98px]"
              >
                <div className="mb-1.5 flex h-7 w-7 items-center justify-center rounded-md bg-blue-600 text-white shadow-sm group-hover:bg-blue-700">
                  <Package className="h-3.5 w-3.5" />
                </div>
                <p className="text-sm font-semibold leading-tight text-gray-900 dark:text-white">Produto simples</p>
                <p className="mt-0.5 text-[11px] leading-tight text-gray-600 dark:text-gray-400">Sem etapas e opções.</p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('options')
                  if (groups.length === 0) setGroups([createGroup()])
                }}
                className="group min-h-[92px] rounded-xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 to-white p-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-lg dark:border-emerald-900/50 dark:from-emerald-950/20 dark:to-gray-900 dark:hover:border-emerald-600 sm:min-h-[98px]"
              >
                <div className="mb-1.5 flex h-7 w-7 items-center justify-center rounded-md bg-emerald-600 text-white shadow-sm group-hover:bg-emerald-700">
                  <Layers className="h-3.5 w-3.5" />
                </div>
                <p className="text-sm font-semibold leading-tight text-gray-900 dark:text-white">Produto com opções</p>
                <p className="mt-0.5 text-[11px] leading-tight text-gray-600 dark:text-gray-400">Etapas livres e regras customizáveis.</p>
              </button>
            </div>
            <div className="rounded-xl border border-violet-100 bg-violet-50/50 p-3 dark:border-violet-900/40 dark:bg-violet-950/20">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-violet-800 dark:text-violet-200">
                Ou comece com um modelo
              </p>
              <MenuTemplatePicker
                value={null}
                onChange={(key) => applyProductTemplate(key)}
                compact
                filterProductMode="options"
              />
            </div>
            </div>
          ) : null}

          {mode === 'simple' ? (
            <form onSubmit={saveSimple} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div><Label>Nome *</Label><Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} /></div>
                <div><Label>Categoria *</Label><select value={form.categoryId} onChange={(e) => setForm((f) => ({ ...f, categoryId: e.target.value }))} className="h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm dark:border-gray-600 dark:bg-gray-950"><option value="">Selecione...</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
                <div><Label>Preço *</Label><Input value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} /></div>
                <ProductCatalogDiscountFields
                  discountEnabled={form.discountEnabled}
                  onDiscountEnabledChange={(discountEnabled) =>
                    setForm((f) => ({ ...f, discountEnabled }))
                  }
                  discountType={form.discountType}
                  onDiscountTypeChange={(discountType) => setForm((f) => ({ ...f, discountType }))}
                  discountPercent={form.discountPercent}
                  onDiscountPercentChange={(discountPercent) =>
                    setForm((f) => ({ ...f, discountPercent }))
                  }
                  discountFixedAmount={form.discountFixedAmount}
                  onDiscountFixedAmountChange={(discountFixedAmount) =>
                    setForm((f) => ({ ...f, discountFixedAmount }))
                  }
                  listPrice={listPrice}
                />
                <div><Label>Ordem</Label><Input value={form.order} onChange={(e) => setForm((f) => ({ ...f, order: e.target.value }))} /></div>
                <div><Label>Imagem</Label><ImageUpload value={form.image || null} onChange={(url) => setForm((f) => ({ ...f, image: url || '' }))} /></div>
              </div>
              <div><Label>Descrição</Label><textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} className="min-h-[92px] w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-950" /></div>
              <AvailabilityScheduleEditor
                enabled={form.availabilityEnabled}
                mode={form.availabilityMode}
                schedule={form.availabilitySchedule}
                allowInherit
                onEnabledChange={(availabilityEnabled) => setForm((f) => ({ ...f, availabilityEnabled }))}
                onModeChange={(availabilityMode) => setForm((f) => ({ ...f, availabilityMode }))}
                onScheduleChange={(availabilitySchedule) => setForm((f) => ({ ...f, availabilitySchedule }))}
                description="Se ativado, este produto respeita sua própria agenda. Se desligado, segue a agenda da categoria."
              />
              {/* Converter para produto com opções — só exibido na edição */}
              {isEdit ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">Adicionar etapas e opções</p>
                      <p className="mt-0.5 text-xs text-emerald-700 dark:text-emerald-400">
                        Converta para produto com opções para que o cliente escolha entre variações (ex: Temaki cru / frito), tamanhos, pontos e muito mais.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (groups.length === 0) setGroups([createGroup()])
                        setMode('options')
                      }}
                      className="flex shrink-0 items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700"
                    >
                      <Layers className="h-3.5 w-3.5" />
                      Converter
                    </button>
                  </div>
                </div>
              ) : null}

              {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
              <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit" disabled={loading}>{loading ? 'Salvando...' : isEdit ? 'Salvar' : 'Criar produto'}</Button></div>
            </form>
          ) : null}

          {mode === 'options' ? (
            <form onSubmit={saveOptions} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div><Label>Nome *</Label><Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} /></div>
                <div><Label>Categoria *</Label><select value={form.categoryId} onChange={(e) => setForm((f) => ({ ...f, categoryId: e.target.value }))} className="h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm dark:border-gray-600 dark:bg-gray-950"><option value="">Selecione...</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
                <div><Label>Preço base *</Label><Input value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} /></div>
                <ProductCatalogDiscountFields
                  discountEnabled={form.discountEnabled}
                  onDiscountEnabledChange={(discountEnabled) =>
                    setForm((f) => ({ ...f, discountEnabled }))
                  }
                  discountType={form.discountType}
                  onDiscountTypeChange={(discountType) => setForm((f) => ({ ...f, discountType }))}
                  discountPercent={form.discountPercent}
                  onDiscountPercentChange={(discountPercent) =>
                    setForm((f) => ({ ...f, discountPercent }))
                  }
                  discountFixedAmount={form.discountFixedAmount}
                  onDiscountFixedAmountChange={(discountFixedAmount) =>
                    setForm((f) => ({ ...f, discountFixedAmount }))
                  }
                  listPrice={listPrice}
                />
                <div className="sm:col-span-2">
                  <Label>Imagem</Label>
                  <div className="mt-1 rounded-md border border-gray-200 p-2 dark:border-gray-700">
                    <ImageUpload value={form.image || null} onChange={(url) => setForm((f) => ({ ...f, image: url || '' }))} />
                  </div>
                </div>
              </div>
              <div>
                <Label>Descrição</Label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Texto exibido no cardápio abaixo da foto (ingredientes, quantidade, etc.)"
                  className="min-h-[92px] w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-950"
                />
              </div>
              <AvailabilityScheduleEditor
                enabled={form.availabilityEnabled}
                mode={form.availabilityMode}
                schedule={form.availabilitySchedule}
                allowInherit
                onEnabledChange={(availabilityEnabled) => setForm((f) => ({ ...f, availabilityEnabled }))}
                onModeChange={(availabilityMode) => setForm((f) => ({ ...f, availabilityMode }))}
                onScheduleChange={(availabilitySchedule) => setForm((f) => ({ ...f, availabilitySchedule }))}
                description="Se ativado, este produto respeita sua própria agenda. Se desligado, segue a agenda da categoria."
              />
              {!isEdit && categoryDefaultGroups && categoryDefaultGroups.length > 0 ? (
                <div className="rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 dark:border-violet-800 dark:bg-violet-950/30">
                  <p className="text-sm text-violet-900 dark:text-violet-100">
                    Esta categoria tem {categoryDefaultGroups.length} etapa(s) padrão (ex.: bordas).
                  </p>
                  <Button type="button" variant="outline" size="sm" className="mt-2" onClick={loadCategoryDefaultSteps}>
                    Usar etapas da categoria
                  </Button>
                </div>
              ) : null}
              <div className="rounded-xl border border-gray-200 p-3 dark:border-gray-700">
                <div className="mb-3 flex items-center justify-between">
                  <p className="font-semibold">Etapas e opções</p>
                  <Button type="button" variant="outline" size="sm" onClick={() => setGroups((prev) => [...prev, createGroup()])}>
                    <Plus className="mr-1 h-4 w-4" />Adicionar etapa
                  </Button>
                </div>
                <div className="space-y-4">
                  {groups.map((g, idx) => (
                    <GroupEditor
                      key={g.id}
                      g={g}
                      idx={idx}
                      onChange={(patch) => setGroups((prev) => prev.map((x) => x.id === g.id ? { ...x, ...patch } : x))}
                      onDelete={() => setGroups((prev) => prev.filter((x) => x.id !== g.id))}
                      slugify={slugify}
                      createItem={createItem}
                    />
                  ))}
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isFeatured} onChange={(e) => setForm((f) => ({ ...f, isFeatured: e.target.checked }))} /><Star className="h-4 w-4 text-amber-500" />Destaque</label>
              {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
              <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => (isEdit ? onClose() : setMode('choose'))}>{isEdit ? 'Cancelar' : 'Voltar'}</Button><Button type="submit" disabled={loading}>{loading ? 'Salvando...' : isEdit ? 'Salvar produto com opções' : 'Criar produto com opções'}</Button></div>
            </form>
          ) : null}
        </div>
      </div>
    </div>
  )
}