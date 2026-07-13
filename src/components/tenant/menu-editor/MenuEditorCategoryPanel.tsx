'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { MenuEditorItemForm } from './MenuEditorItemForm'
import { MenuEditorAvailabilitySection } from './MenuEditorAvailabilitySection'
import type { AvailabilityScheduleRow } from '@/components/tenant/AvailabilityScheduleEditor'
import { MenuEditorPizzaOptionsPane } from './MenuEditorPizzaOptionsPane'
import { MenuEditorPizzaPhotosPane } from './MenuEditorPizzaPhotosPane'
import { MenuEditorPizzaComplementsPane } from './MenuEditorPizzaComplementsPane'
import { MenuEditorPizzaSizesPane } from './MenuEditorPizzaSizesPane'
import {
  MenuEditorPizzaTabsBar,
  type MenuEditorPizzaTabId,
} from './MenuEditorPizzaTabsBar'
import {
  type MenuEditorCategoryMeta,
} from '@/lib/menu/menu-editor-tabs'
import { isPizzaMenuCategory } from '@/lib/menu/menu-editor-tabs'
import { formatCurrency } from '@/lib/utils/format'
import { cn } from '@/lib/utils'
import {
  Edit,
  GripVertical,
  Image as ImageIcon,
  Info,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from '@/hooks/useToast'
import Image from 'next/image'
import { Button } from '@/components/ui/button'
import {
  menuEditorCardList,
  menuEditorCategoryBlock,
  menuEditorCategoryMobileHeader,
  menuEditorContent,
  menuEditorContentPizzaMobilePad,
  menuEditorProductCard,
  menuEditorProductCardMobileLayout,
  menuEditorSearchInput,
  menuEditorToolbar,
} from '@/lib/menu/menu-editor-styles'
import { MenuEditorMobileProdutosHeader } from './MenuEditorMobileProdutosHeader'
import { useTenantBusinessType } from '@/hooks/useTenantBusinessType'

// ─── Tipos ────────────────────────────────────────────────────────────────────

type ProductRow = {
  id: string
  name: string
  description?: string | null
  price: number
  displayPrice?: number
  image?: string | null
  isActive: boolean
  order?: number
  tags?: string[]
  salesChannel?: string | null
  partyUnitCount?: number | null
  variants?: { id: string; name: string; price: number; variantGroup?: string }[]
  category: { id: string; name: string }
}

function sortProductsByOrder(list: ProductRow[]) {
  return [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name))
}

function ProductListItem({
  product,
  isPizza,
  sortable,
  dragHandle,
  onEdit,
  onToggleActive,
  onDelete,
}: {
  product: ProductRow
  isPizza: boolean
  sortable?: boolean
  dragHandle?: React.ReactNode
  onEdit: () => void
  onToggleActive: (isActive: boolean) => void
  onDelete: () => void
}) {
  const sizes =
    isPizza && product.variants?.length
      ? product.variants.map((v) => `${v.name}: ${formatCurrency(v.price)}`).join(' · ')
      : null

  return (
    <li className={cn(menuEditorProductCard(), menuEditorProductCardMobileLayout)}>
      <div className="flex flex-col items-center gap-0.5 lg:hidden">
        <button
          type="button"
          onClick={onEdit}
          className="rounded-md p-1.5 text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/40"
          aria-label="Editar"
        >
          <Edit className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="rounded-md p-1.5 text-sky-600 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
          aria-label="Excluir"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {sortable && dragHandle ? (
        dragHandle
      ) : (
        <span className="w-6 shrink-0" aria-hidden />
      )}

      <div className="flex shrink-0 flex-col items-center gap-0.5 max-lg:min-w-[3.25rem] lg:hidden">
        <button
          type="button"
          role="switch"
          aria-checked={product.isActive}
          onClick={() => onToggleActive(!product.isActive)}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
            product.isActive ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
              product.isActive ? 'translate-x-5' : ''
            }`}
          />
        </button>
        <span className="text-[10px] font-medium text-gray-600 lg:hidden dark:text-gray-400">Ativo</span>
      </div>

      <div
        className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-gray-100 bg-gray-50 dark:border-gray-600 dark:bg-gray-700/50 max-lg:h-12 max-lg:w-12"
        onClick={onEdit}
      >
        {product.image ? (
          <Image src={product.image} alt="" fill className="object-cover" sizes="56px" />
        ) : (
          <div className="flex h-full cursor-pointer items-center justify-center text-gray-300" onClick={onEdit}>
            <ImageIcon className="h-6 w-6" />
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1 cursor-pointer" onClick={onEdit}>
        <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">{product.name}</p>
        {isPizza && sizes ? (
          <p className="mt-0.5 hidden truncate text-xs text-gray-500 sm:block dark:text-gray-400">{sizes}</p>
        ) : (
          <p className="mt-0.5 hidden text-sm text-gray-500 sm:block dark:text-gray-400">
            {formatCurrency(getDisplayPrice(product))}
          </p>
        )}
      </div>

      <div className="hidden shrink-0 items-center gap-2 lg:flex">
        <span className="text-xs font-medium text-gray-600 dark:text-gray-400">
          {product.isActive ? 'Ativo' : 'Inativo'}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={product.isActive}
          onClick={() => onToggleActive(!product.isActive)}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
            product.isActive ? 'bg-blue-600' : 'bg-gray-300'
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
              product.isActive ? 'translate-x-5' : ''
            }`}
          />
        </button>
      </div>

      <button
        type="button"
        onClick={onEdit}
        className="hidden shrink-0 rounded-md p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700 lg:inline-flex dark:hover:bg-gray-700 dark:hover:text-gray-200"
        aria-label="Editar"
      >
        <Edit className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={onDelete}
        className="hidden shrink-0 rounded-md p-2 text-gray-400 hover:bg-red-50 hover:text-red-600 lg:inline-flex dark:hover:bg-red-950/30"
        aria-label="Excluir"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </li>
  )
}

function SortableProductItem({
  product,
  isPizza,
  onEdit,
  onToggleActive,
  onDelete,
}: {
  product: ProductRow
  isPizza: boolean
  onEdit: () => void
  onToggleActive: (isActive: boolean) => void
  onDelete: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: product.id,
  })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.85 : 1,
    zIndex: isDragging ? 10 : undefined,
  }

  const dragHandle = (
    <button
      type="button"
      className="touch-none shrink-0 cursor-grab p-0.5 text-gray-400 hover:text-gray-600 active:cursor-grabbing dark:hover:text-gray-300"
      aria-label={`Reordenar ${product.name}`}
      {...listeners}
      {...attributes}
    >
      <GripVertical className="h-5 w-5" />
    </button>
  )

  return (
    <div ref={setNodeRef} style={style}>
      <ProductListItem
        product={product}
        isPizza={isPizza}
        sortable
        dragHandle={dragHandle}
        onEdit={onEdit}
        onToggleActive={onToggleActive}
        onDelete={onDelete}
      />
    </div>
  )
}

type PizzaTab = MenuEditorPizzaTabId

type Props = {
  categoryId: string | null
  categories: MenuEditorCategoryMeta[]
  onCategoryUpdated: () => void
  onSelectCategory: (id: string) => void
  onNewCategory: () => void
}

function getDisplayPrice(p: ProductRow): number {
  if (typeof p.displayPrice === 'number' && !Number.isNaN(p.displayPrice)) return p.displayPrice
  return p.price
}

// ─── Panel vazio ──────────────────────────────────────────────────────────────

function EmptyState() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <p className="text-lg font-semibold text-gray-900 dark:text-white">Selecione uma categoria</p>
      <p className="mt-2 max-w-md text-sm text-gray-600 dark:text-gray-400">
        Escolha uma categoria à esquerda ou crie uma nova com{' '}
        <strong className="text-gray-800 dark:text-gray-200">+ Nova categoria</strong>.
      </p>
    </div>
  )
}

// ─── Component principal ─────────────────────────────────────────────────────

export function MenuEditorCategoryPanel({
  categoryId,
  categories,
  onCategoryUpdated,
  onSelectCategory,
  onNewCategory,
}: Props) {
  const { isSalgateria } = useTenantBusinessType()

  // Metadado da categoria
  const listMeta = categoryId ? categories.find((c) => c.id === categoryId) : null
  const [categoryDetail, setCategoryDetail] = useState<MenuEditorCategoryMeta | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  // Produto sendo editado (null = lista, 'new' = novo item, id = editar)
  const [editingId, setEditingId] = useState<string | 'new' | null>(null)

  // Produtos da categoria
  const [products, setProducts] = useState<ProductRow[]>([])
  const [loadingProducts, setLoadingProducts] = useState(false)
  const [reorderSaving, setReorderSaving] = useState(false)
  const [search, setSearch] = useState('')

  // Aba ativa
  const [pizzaTab, setPizzaTab] = useState<PizzaTab>('sabores')
  const [salaoKitchenSaving, setSalaoKitchenSaving] = useState(false)
  const [salesChannelSaving, setSalesChannelSaving] = useState(false)
  const [freeDeliverySaving, setFreeDeliverySaving] = useState(false)
  const [availabilitySchedule, setAvailabilitySchedule] = useState<AvailabilityScheduleRow[]>([])
  const [availabilityMode, setAvailabilityMode] = useState<'HIDE' | 'UNAVAILABLE'>('HIDE')
  const [availabilitySaving, setAvailabilitySaving] = useState(false)

  // ── Carregar detalhe da categoria ─────────────────────────────────────────

  const loadDetail = useCallback(
    async (id: string) => {
      setLoadingDetail(true)
      try {
        const res = await fetch(`/api/categories/${id}`)
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || 'Erro')
        const c = data.category
        setCategoryDetail({
          id: c.id,
          name: c.name,
          description: c.description,
          order: c.order ?? 0,
          isActive: c.isActive ?? true,
          menuTemplateKey: c.menuTemplateKey,
          pizzaMultiFlavorEnabled: c.pizzaMultiFlavorEnabled,
          pizzaMultiFlavorMaxSlots: c.pizzaMultiFlavorMaxSlots,
          pizzaMultiFlavorPricingMode: c.pizzaMultiFlavorPricingMode,
          defaultOptionGroups: c.defaultOptionGroups,
          salaoAutoSendKitchen: Boolean(c.salaoAutoSendKitchen),
          salaoPrepDestination:
            c.salaoPrepDestination ??
            (c.salaoAutoSendKitchen ? 'KITCHEN' : 'NONE'),
          freeDelivery: Boolean(c.freeDelivery),
          salesChannel: c.salesChannel ?? 'BOTH',
          _count: listMeta?._count,
        })
        setAvailabilitySchedule(
          Array.isArray(c.availabilitySchedule)
            ? c.availabilitySchedule.map((row: AvailabilityScheduleRow) => ({
                days: Array.isArray(row.days) ? row.days : [],
                start: String(row.start || '00:00'),
                end: String(row.end || '23:59'),
              }))
            : []
        )
        setAvailabilityMode(c.availabilityMode === 'UNAVAILABLE' ? 'UNAVAILABLE' : 'HIDE')
      } catch {
        if (listMeta) setCategoryDetail(listMeta)
      } finally {
        setLoadingDetail(false)
      }
    },
    [listMeta]
  )

  // ── Carregar produtos ─────────────────────────────────────────────────────

  const loadProducts = useCallback(async (catId: string) => {
    setLoadingProducts(true)
    try {
      const res = await fetch('/api/products?includeInactive=true')
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro')
      const all: ProductRow[] = Array.isArray(data.products) ? data.products : []
      setProducts(sortProductsByOrder(all.filter((p) => p.category?.id === catId)))
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro ao carregar', variant: 'destructive' })
    } finally {
      setLoadingProducts(false)
    }
  }, [])

  // ── Trocar categoria ──────────────────────────────────────────────────────

  useEffect(() => {
    if (!categoryId) {
      setCategoryDetail(null)
      setProducts([])
      setEditingId(null)
      setAvailabilitySchedule([])
      setAvailabilityMode('HIDE')
      return
    }
    setEditingId(null)
    setPizzaTab('sabores')
    setSearch('')
  }, [categoryId])

  const persistCategoryAvailability = useCallback(
    async (schedule: AvailabilityScheduleRow[], mode: 'HIDE' | 'UNAVAILABLE') => {
      if (!categoryDetail) return
      setAvailabilitySaving(true)
      try {
        const res = await fetch(`/api/categories/${categoryDetail.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: categoryDetail.name,
            description: categoryDetail.description ?? '',
            order: categoryDetail.order,
            isActive: categoryDetail.isActive,
            availabilityEnabled: schedule.length > 0,
            availabilitySchedule: schedule,
            availabilityMode: schedule.length > 0 ? mode : 'HIDE',
          }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || 'Erro ao salvar disponibilidade')
        setAvailabilitySchedule(schedule)
        setAvailabilityMode(mode)
        toast({ title: 'Disponibilidade da categoria atualizada' })
        onCategoryUpdated()
      } catch (err) {
        toast({
          title: err instanceof Error ? err.message : 'Erro ao salvar',
          variant: 'destructive',
        })
        if (categoryId) void loadDetail(categoryId)
      } finally {
        setAvailabilitySaving(false)
      }
    },
    [categoryDetail, categoryId, loadDetail, onCategoryUpdated]
  )

  useEffect(() => {
    if (!categoryId) return
    void loadDetail(categoryId)
    void loadProducts(categoryId)
  }, [categoryId, loadDetail, loadProducts])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const persistProductOrder = useCallback(
    async (next: ProductRow[]) => {
      if (!categoryId) return
      setReorderSaving(true)
      try {
        const res = await fetch('/api/products/reorder', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            categoryId,
            orderedIds: next.map((p) => p.id),
          }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data?.error || 'Erro ao salvar ordem')
        setProducts(next.map((p, i) => ({ ...p, order: i })))
      } catch (e) {
        toast({
          title: e instanceof Error ? e.message : 'Erro ao salvar ordem',
          variant: 'destructive',
        })
        if (categoryId) void loadProducts(categoryId)
      } finally {
        setReorderSaving(false)
      }
    },
    [categoryId, loadProducts]
  )

  if (!categoryId || !listMeta) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <EmptyState />
      </div>
    )
  }

  const category = categoryDetail ?? listMeta
  const isPizza = isPizzaMenuCategory(category)

  // Tamanhos derivados dos produtos existentes
  const allSizes = Array.from(
    new Set(
      products.flatMap((p) =>
        (p.variants ?? [])
          .filter((v) => v.variantGroup === 'Tamanho' || !v.variantGroup)
          .map((v) => v.name)
      )
    )
  )

  // ── Edição inline ─────────────────────────────────────────────────────────

  if (editingId !== null) {
    return (
      <MenuEditorItemForm
        category={category}
        categories={categories}
        productId={editingId === 'new' ? null : editingId}
        onBack={() => setEditingId(null)}
        onSaved={() => {
          setEditingId(null)
          onCategoryUpdated()
          if (categoryId) {
            void loadProducts(categoryId)
            void loadDetail(categoryId)
          }
        }}
      />
    )
  }

  // ── Produto: toggle ativo ─────────────────────────────────────────────────

  const toggleActive = async (productId: string, isActive: boolean) => {
    try {
      const res = await fetch(`/api/products/${productId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive }),
      })
      if (!res.ok) throw new Error('Erro ao atualizar')
      setProducts((prev) => prev.map((p) => (p.id === productId ? { ...p, isActive } : p)))
    } catch {
      toast({ title: 'Erro ao atualizar status', variant: 'destructive' })
    }
  }

  // ── Produto: excluir ──────────────────────────────────────────────────────

  const deleteProduct = async (productId: string, name: string) => {
    if (!window.confirm(`Excluir "${name}"? Esta ação não pode ser desfeita.`)) return
    try {
      const res = await fetch(`/api/products/${productId}`, { method: 'DELETE' })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Erro ao excluir')
      }
      setProducts((prev) => prev.filter((p) => p.id !== productId))
      toast({ title: 'Item excluído' })
      onCategoryUpdated()
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    }
  }

  const handleProductDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = products.findIndex((p) => p.id === active.id)
    const newIndex = products.findIndex((p) => p.id === over.id)
    if (oldIndex < 0 || newIndex < 0) return
    const next = arrayMove(products, oldIndex, newIndex)
    setProducts(next)
    void persistProductOrder(next)
  }

  // ── Lista filtrada ────────────────────────────────────────────────────────

  const searchActive = search.trim().length > 0
  const filtered = searchActive
    ? products.filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))
    : products

  // ─── Tabs de pizza ────────────────────────────────────────────────────────

  const pizzaTabs: { id: PizzaTab; label: string }[] = [
    { id: 'sabores', label: 'Sabores' },
    { id: 'tamanhos', label: 'Tamanhos' },
    { id: 'bordas', label: 'Bordas' },
    { id: 'massas', label: 'Massas' },
    { id: 'fotos', label: 'Fotos' },
    { id: 'complementos', label: 'Complementos' },
  ]

  const searchPlaceholder = isPizza ? 'Buscar sabor…' : 'Buscar produtos e complementos…'
  const newItemLabel = isPizza ? 'Novo sabor' : 'Novo produto'

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <MenuEditorMobileProdutosHeader
        categories={categories}
        selectedCategoryId={categoryId}
        onSelectCategory={onSelectCategory}
        onNewCategory={onNewCategory}
        onNewItem={() => setEditingId('new')}
        newItemLabel={newItemLabel}
        search={search}
        onSearchChange={setSearch}
      />

      <div className={cn(menuEditorToolbar, 'gap-3')}>
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={searchPlaceholder}
            className={menuEditorSearchInput}
          />
        </div>
        <Button
          type="button"
          onClick={() => setEditingId('new')}
          className="h-10 shrink-0 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <Plus className="mr-1.5 h-4 w-4" />
          {newItemLabel}
        </Button>
      </div>

      <div className={cn(menuEditorCategoryBlock, 'max-lg:hidden')}>
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">{category.name}</h2>

        {isPizza ? (
          <div className="mt-3 max-lg:hidden">
            <MenuEditorPizzaTabsBar
              tabs={pizzaTabs}
              active={pizzaTab}
              onChange={setPizzaTab}
              variant="inline"
            />
          </div>
        ) : null}

        {categoryDetail && !editingId ? (
          <div className="mt-4 rounded-lg border border-violet-200 bg-violet-50/80 px-3 py-2.5 dark:border-violet-900/50 dark:bg-violet-950/30">
            <label className="text-sm font-medium text-gray-800 dark:text-gray-200">
              Salão — destino de preparo
            </label>
            <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
              Cozinha, copa/bar ou só conta/PDV. Usado no garçom, QR e envio ao KDS.
            </p>
            <select
              className="mt-2 w-full max-w-xs rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm dark:border-gray-600 dark:bg-gray-900"
              value={categoryDetail.salaoPrepDestination ?? 'NONE'}
              disabled={salaoKitchenSaving}
              onChange={(e) => {
                const next = e.target.value as 'NONE' | 'KITCHEN' | 'BAR'
                void (async () => {
                  setSalaoKitchenSaving(true)
                  try {
                    const res = await fetch(`/api/categories/${categoryDetail.id}`, {
                      method: 'PUT',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        name: categoryDetail.name,
                        description: categoryDetail.description ?? '',
                        order: categoryDetail.order,
                        isActive: categoryDetail.isActive,
                        salaoPrepDestination: next,
                      }),
                    })
                    if (!res.ok) {
                      const data = await res.json().catch(() => ({}))
                      throw new Error(data.error || 'Erro ao salvar')
                    }
                    setCategoryDetail({
                      ...categoryDetail,
                      salaoPrepDestination: next,
                      salaoAutoSendKitchen: next === 'KITCHEN',
                    })
                    toast({ title: 'Destino de preparo atualizado' })
                    onCategoryUpdated()
                  } catch (err) {
                    toast({
                      title: err instanceof Error ? err.message : 'Erro',
                      variant: 'destructive',
                    })
                  } finally {
                    setSalaoKitchenSaving(false)
                  }
                })()
              }}
            >
              <option value="NONE">Só conta / PDV</option>
              <option value="KITCHEN">Cozinha</option>
              <option value="BAR">Copa / bar</option>
            </select>
          </div>
        ) : null}

        {isSalgateria && categoryDetail && !editingId ? (
          <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50/80 px-3 py-2.5 dark:border-blue-900/50 dark:bg-blue-950/30">
            <label className="text-sm font-medium text-gray-800 dark:text-gray-200">
              Salgateria — fluxo da categoria
            </label>
            <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
              Define se os produtos desta categoria aparecem em comprar agora, encomenda ou ambos.
            </p>
            <select
              className="mt-2 w-full max-w-xs rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm dark:border-gray-600 dark:bg-gray-900"
              value={categoryDetail.salesChannel ?? 'BOTH'}
              disabled={salesChannelSaving}
              onChange={(e) => {
                const next =
                  e.target.value === 'RETAIL' || e.target.value === 'PARTY_PREORDER'
                    ? e.target.value
                    : 'BOTH'
                void (async () => {
                  setSalesChannelSaving(true)
                  try {
                    const res = await fetch(`/api/categories/${categoryDetail.id}`, {
                      method: 'PUT',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        name: categoryDetail.name,
                        description: categoryDetail.description ?? '',
                        order: categoryDetail.order,
                        isActive: categoryDetail.isActive,
                        salesChannel: next,
                      }),
                    })
                    if (!res.ok) {
                      const data = await res.json().catch(() => ({}))
                      throw new Error(data.error || 'Erro ao salvar')
                    }
                    setCategoryDetail({ ...categoryDetail, salesChannel: next })
                    toast({ title: 'Fluxo da categoria atualizado' })
                    onCategoryUpdated()
                  } catch (err) {
                    toast({
                      title: err instanceof Error ? err.message : 'Erro',
                      variant: 'destructive',
                    })
                  } finally {
                    setSalesChannelSaving(false)
                  }
                })()
              }}
            >
              <option value="BOTH">Aparece nos dois</option>
              <option value="RETAIL">Somente comprar agora</option>
              <option value="PARTY_PREORDER">Somente encomenda de festa</option>
            </select>
          </div>
        ) : null}

        {categoryDetail && !editingId ? (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/30">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <label className="text-sm font-medium text-gray-800 dark:text-gray-200">
                  Frete grátis na entrega
                </label>
                <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
                  Qualquer pedido com itens desta categoria não paga taxa de entrega.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(categoryDetail.freeDelivery)}
                disabled={freeDeliverySaving}
                onClick={() => {
                  const next = !categoryDetail.freeDelivery
                  void (async () => {
                    setFreeDeliverySaving(true)
                    try {
                      const res = await fetch(`/api/categories/${categoryDetail.id}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          name: categoryDetail.name,
                          description: categoryDetail.description ?? '',
                          order: categoryDetail.order,
                          isActive: categoryDetail.isActive,
                          freeDelivery: next,
                        }),
                      })
                      if (!res.ok) {
                        const data = await res.json().catch(() => ({}))
                        throw new Error(data.error || 'Erro ao salvar')
                      }
                      setCategoryDetail({ ...categoryDetail, freeDelivery: next })
                      toast({ title: next ? 'Frete grátis ativado' : 'Frete grátis desativado' })
                      onCategoryUpdated()
                    } catch (err) {
                      toast({
                        title: err instanceof Error ? err.message : 'Erro',
                        variant: 'destructive',
                      })
                    } finally {
                      setFreeDeliverySaving(false)
                    }
                  })()
                }}
                className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors ${
                  categoryDetail.freeDelivery ? 'bg-emerald-600' : 'bg-gray-300 dark:bg-gray-600'
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    categoryDetail.freeDelivery ? 'translate-x-5' : ''
                  }`}
                />
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className={menuEditorCategoryMobileHeader}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h2 className="truncate text-base font-bold text-gray-900 dark:text-white">{category.name}</h2>
              {isPizza ? (
                <Info className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden />
              ) : null}
            </div>
            <div className="mt-1 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = window.prompt('Nome da categoria', category.name)
                  if (next == null || !next.trim() || next.trim() === category.name) return
                  void (async () => {
                    try {
                      const res = await fetch(`/api/categories/${category.id}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          name: next.trim(),
                          description: category.description ?? '',
                          order: category.order,
                          isActive: category.isActive,
                        }),
                      })
                      if (!res.ok) {
                        const data = await res.json().catch(() => ({}))
                        throw new Error(data.error || 'Erro ao renomear')
                      }
                      toast({ title: 'Categoria renomeada' })
                      onCategoryUpdated()
                    } catch (e) {
                      toast({
                        title: e instanceof Error ? e.message : 'Erro',
                        variant: 'destructive',
                      })
                    }
                  })()
                }}
                className="rounded p-1 text-sky-600 hover:bg-sky-50"
                aria-label="Editar categoria"
              >
                <Edit className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!window.confirm(`Excluir a categoria "${category.name}" e todos os produtos?`)) return
                  void (async () => {
                    try {
                      const res = await fetch(`/api/categories/${category.id}`, { method: 'DELETE' })
                      if (!res.ok) {
                        const data = await res.json().catch(() => ({}))
                        throw new Error(data.error || 'Erro ao excluir')
                      }
                      toast({ title: 'Categoria excluída' })
                      onCategoryUpdated()
                    } catch (e) {
                      toast({
                        title: e instanceof Error ? e.message : 'Erro',
                        variant: 'destructive',
                      })
                    }
                  })()
                }}
                className="rounded p-1 text-sky-600 hover:bg-red-50 hover:text-red-600"
                aria-label="Excluir categoria"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
          {isPizza ? (
            <div className="relative w-[min(52%,11rem)] shrink-0">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar sabor"
                className={cn(menuEditorSearchInput, 'h-9 pl-8 text-xs')}
              />
            </div>
          ) : null}
        </div>
      </div>

      {/* Lista / conteúdo da aba */}
      <div className={cn(menuEditorContent, isPizza && menuEditorContentPizzaMobilePad)}>
        {loadingDetail && !categoryDetail ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
          </div>
        ) : null}

        {/* Sabores / Produtos */}
        {(isPizza ? pizzaTab === 'sabores' : true) && (
          <div className="space-y-4">
            {categoryDetail ? (
              <MenuEditorAvailabilitySection
                entityLabel="categoria"
                schedule={availabilitySchedule}
                mode={availabilityMode}
                saving={availabilitySaving}
                onScheduleChange={(next) => {
                  setAvailabilitySchedule(next)
                  void persistCategoryAvailability(next, availabilityMode)
                }}
                onModeChange={(next) => {
                  setAvailabilityMode(next)
                  if (availabilitySchedule.length > 0) {
                    void persistCategoryAvailability(availabilitySchedule, next)
                  }
                }}
              />
            ) : null}

            {loadingProducts ? (
              <div className="flex justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
              </div>
            ) : filtered.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-300 px-6 py-12 text-center dark:border-gray-600">
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {search
                    ? 'Nenhum resultado.'
                    : isPizza
                      ? 'Nenhum sabor ainda.'
                      : 'Nenhum produto ainda.'}
                </p>
              </div>
            ) : (
              <div>
                {searchActive ? (
                  <p className="mb-2 text-xs text-gray-500 dark:text-gray-400">
                    Limpe a busca para reordenar os itens.
                  </p>
                ) : reorderSaving ? (
                  <p className="mb-2 flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Salvando ordem…
                  </p>
                ) : (
                  <p className="mb-2 hidden text-xs text-gray-500 dark:text-gray-400 lg:block">
                    Arraste pelo ícone à esquerda para alterar a ordem no cardápio.
                  </p>
                )}
                {searchActive ? (
                  <ul className={menuEditorCardList}>
                    {filtered.map((product) => (
                      <ProductListItem
                        key={product.id}
                        product={product}
                        isPizza={isPizza}
                        onEdit={() => setEditingId(product.id)}
                        onToggleActive={(active) => void toggleActive(product.id, active)}
                        onDelete={() => void deleteProduct(product.id, product.name)}
                      />
                    ))}
                  </ul>
                ) : (
                  <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleProductDragEnd}>
                    <SortableContext items={filtered.map((p) => p.id)} strategy={verticalListSortingStrategy}>
                      <ul className={menuEditorCardList}>
                        {filtered.map((product) => (
                          <SortableProductItem
                            key={product.id}
                            product={product}
                            isPizza={isPizza}
                            onEdit={() => setEditingId(product.id)}
                            onToggleActive={(active) => void toggleActive(product.id, active)}
                            onDelete={() => void deleteProduct(product.id, product.name)}
                          />
                        ))}
                      </ul>
                    </SortableContext>
                  </DndContext>
                )}
              </div>
            )}
          </div>
        )}

        {/* Tamanhos (pizza) */}
        {isPizza && pizzaTab === 'tamanhos' && (
          <MenuEditorPizzaSizesPane
            category={category}
            productSizes={allSizes}
            onSaved={() => {
              onCategoryUpdated()
              if (categoryId) {
                void loadDetail(categoryId)
                void loadProducts(categoryId)
              }
            }}
          />
        )}

        {/* Bordas (pizza) */}
        {isPizza && pizzaTab === 'bordas' && (
          <MenuEditorPizzaOptionsPane
            category={category}
            pane="bordas"
            onSaved={() => {
              onCategoryUpdated()
              if (categoryId) void loadDetail(categoryId)
            }}
          />
        )}

        {/* Massas (pizza) */}
        {isPizza && pizzaTab === 'massas' && (
          <MenuEditorPizzaOptionsPane
            category={category}
            pane="massas"
            onSaved={() => {
              onCategoryUpdated()
              if (categoryId) void loadDetail(categoryId)
            }}
          />
        )}

        {/* Fotos dos sabores (pizza) */}
        {isPizza && pizzaTab === 'fotos' && (
          <MenuEditorPizzaPhotosPane
            category={category}
            productSizes={allSizes}
            onSaved={() => {
              onCategoryUpdated()
              if (categoryId) {
                void loadDetail(categoryId)
                void loadProducts(categoryId)
              }
            }}
          />
        )}

        {/* Complementos da categoria (pizza) */}
        {isPizza && pizzaTab === 'complementos' && (
          <MenuEditorPizzaComplementsPane
            category={category}
            productSizes={allSizes}
            onSaved={() => {
              onCategoryUpdated()
              if (categoryId) void loadDetail(categoryId)
            }}
          />
        )}

      </div>

      {isPizza ? (
        <MenuEditorPizzaTabsBar
          tabs={pizzaTabs}
          active={pizzaTab}
          onChange={setPizzaTab}
          variant="fixed"
          className="hidden max-lg:block"
        />
      ) : null}
    </div>
  )
}
