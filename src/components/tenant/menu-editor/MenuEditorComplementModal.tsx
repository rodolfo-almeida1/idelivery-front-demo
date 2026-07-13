'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/hooks/useToast'
import type { TemplateSelectionType } from '@/lib/menu/menu-templates'
import type {
  ComplementPricingMode,
  ComplementPriceTier,
} from '@/lib/menu/complement-pricing'
import type {
  MenuComplementLibraryGroup,
  MenuComplementStatus,
} from '@/lib/menu/menu-complement-library'
import {
  buildComplementGroupRules,
  isComplementGroupMandatory,
  resolveComplementChoiceLimits,
} from '@/lib/menu/menu-complement-library'
import {
  formatNumberToMoneyMask,
  parseMoneyMaskDisplay,
} from '@/lib/utils/currency-input-mask'
import {
  ChevronDown,
  ChevronUp,
  GripVertical,
  Info,
  Loader2,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { MenuEditorImageUpload } from './MenuEditorImageUpload'
import { MenuEditorMoneyInput } from './MenuEditorMoneyInput'

type ItemDraft = {
  id: string
  name: string
  price: string
  status: MenuComplementStatus
  pdvCode: string
  description: string
  imageUrl: string
  expanded: boolean
}
type TierDraft = { id: string; count: string; price: string }

const COMPLEMENT_STATUSES: MenuComplementStatus[] = ['ACTIVE', 'INACTIVE', 'OUT_OF_STOCK']

function complementStatusLabel(status: MenuComplementStatus): string {
  if (status === 'INACTIVE') return 'Inativo'
  if (status === 'OUT_OF_STOCK') return 'Em falta'
  return 'Ativo'
}

function ComplementStatusPills({
  value,
  onChange,
  size = 'md',
}: {
  value: MenuComplementStatus
  onChange: (status: MenuComplementStatus) => void
  size?: 'md' | 'sm' | 'xs'
}) {
  return (
    <div
      className={cn(
        'flex shrink-0 flex-nowrap gap-1',
        size === 'xs' ? 'gap-0.5' : size === 'sm' ? 'gap-1' : 'gap-2'
      )}
    >
      {COMPLEMENT_STATUSES.map((s) => (
        <button
          key={s}
          type="button"
          onClick={() => onChange(s)}
          className={cn(
            'rounded-lg border font-medium transition-colors whitespace-nowrap',
            size === 'xs'
              ? 'px-2 py-0.5 text-[11px]'
              : size === 'sm'
                ? 'px-2.5 py-1 text-xs'
                : 'px-4 py-1.5 text-sm',
            value === s
              ? s === 'ACTIVE'
                ? 'border-blue-600 bg-blue-50 text-blue-800 dark:bg-blue-950/40 dark:text-blue-200'
                : s === 'INACTIVE'
                  ? 'border-gray-400 bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200'
                  : 'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
              : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-400'
          )}
        >
          {complementStatusLabel(s)}
        </button>
      ))}
    </div>
  )
}

function createItemDraft(partial?: Partial<ItemDraft>): ItemDraft {
  return {
    id: partial?.id ?? `new-${Date.now()}`,
    name: partial?.name ?? '',
    price: partial?.price ?? '',
    status: partial?.status ?? 'ACTIVE',
    pdvCode: partial?.pdvCode ?? '',
    description: partial?.description ?? '',
    imageUrl: partial?.imageUrl ?? '',
    expanded: partial?.expanded ?? true,
  }
}

type Props = {
  open: boolean
  group: MenuComplementLibraryGroup | null
  onClose: () => void
  onSaved: () => void
  /** Quando aberto sobre outro modal (ex.: picker), fica acima na pilha */
  stacked?: boolean
}

const TYPE_CARDS: {
  type: TemplateSelectionType
  title: string
}[] = [
  { type: 'RADIO', title: 'Opção única' },
  { type: 'CHECKBOX', title: 'Opção múltipla' },
  { type: 'QUANTITY', title: 'Opção somável' },
]

function TypePreview({ type }: { type: TemplateSelectionType }) {
  const rows = ['Opção 1', 'Opção 2', 'Opção 3']
  return (
    <div className="mb-3 rounded-lg border border-gray-100 bg-gray-50/90 p-2.5 dark:border-gray-600 dark:bg-gray-900/50">
      {rows.map((label) => (
        <div
          key={label}
          className="flex items-center justify-between gap-2 border-b border-gray-100 py-1.5 last:border-0 dark:border-gray-700"
        >
          <span className="text-[10px] text-gray-500">{label}</span>
          {type === 'RADIO' ? (
            <span className="h-3 w-3 rounded-full border-2 border-gray-300" />
          ) : type === 'CHECKBOX' ? (
            <span className="h-3 w-3 rounded border border-gray-300" />
          ) : (
            <span className="flex items-center gap-0.5 text-[10px] text-gray-400">
              <Minus className="h-2.5 w-2.5" />
              <span className="min-w-[14px] text-center">0</span>
              <Plus className="h-2.5 w-2.5" />
            </span>
          )}
        </div>
      ))}
    </div>
  )
}

function parseChoiceLimit(raw: string): number {
  const digits = raw.replace(/\D/g, '')
  return digits === '' ? 0 : Math.max(0, parseInt(digits, 10))
}

function formatChoiceLimit(value: number | null | undefined): string {
  if (value == null || value <= 0) return '0'
  return String(value)
}

function parseOptionPrice(raw: string): number {
  return parseMoneyMaskDisplay(raw)
}

function formatOptionPrice(value: number): string {
  return value > 0 ? formatNumberToMoneyMask(value) : ''
}

/** Mesma superfície do card do modal (light + dark). */
const modalFieldClass = cn(
  'border-gray-200 bg-white text-gray-900 placeholder:text-gray-400',
  'dark:border-gray-600 dark:bg-gray-800 dark:text-white dark:placeholder:text-gray-500'
)

const complementOptionPriceClass = cn(
  'flex h-8 w-[6.25rem] shrink-0 items-center overflow-hidden rounded-md border text-sm',
  'border-gray-200 bg-white dark:border-gray-600 dark:bg-gray-800'
)

function ComplementOptionSortableCard({
  item,
  pricingMode,
  canRemove,
  onToggleExpanded,
  onUpdate,
  onRemove,
}: {
  item: ItemDraft
  pricingMode: ComplementPricingMode
  canRemove: boolean
  onToggleExpanded: () => void
  onUpdate: (patch: Partial<ItemDraft>) => void
  onRemove: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.92 : 1,
    zIndex: isDragging ? 15 : undefined,
  }
  const displayName = item.name.trim() || 'Nova opção'

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-600 dark:bg-gray-800/80"
    >
      <div
        className={cn(
          'border-b border-gray-100 bg-gray-50/80 px-2 py-2 dark:border-gray-700 dark:bg-gray-900/40',
          !item.expanded && 'border-b-0'
        )}
      >
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            className="flex h-8 w-7 shrink-0 cursor-grab touch-none items-center justify-center text-gray-400 hover:text-gray-600 active:cursor-grabbing dark:hover:text-gray-300"
            aria-label={`Reordenar ${displayName}`}
            onClick={(e) => e.stopPropagation()}
            {...listeners}
            {...attributes}
          >
            <GripVertical className="h-4 w-4" />
          </button>

          <button
            type="button"
            className="flex min-w-0 flex-1 items-center gap-1 text-left"
            onClick={onToggleExpanded}
            aria-expanded={item.expanded}
          >
            <span
              className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-800 dark:text-gray-100"
              title={displayName}
            >
              {displayName}
            </span>
            {item.expanded ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-gray-500" aria-hidden />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-gray-500" aria-hidden />
            )}
          </button>

          <div
            className="flex max-w-[min(100%,15.5rem)] shrink-0 items-center gap-1.5 overflow-x-auto sm:max-w-none"
            onClick={(e) => e.stopPropagation()}
          >
            {pricingMode === 'PER_ITEM' ? (
              <div className={complementOptionPriceClass} title="Preço em reais">
                <MenuEditorMoneyInput
                  value={item.price}
                  onChange={(next) => onUpdate({ price: next })}
                  prefixClassName="px-1.5 py-1 text-[10px] leading-none"
                  inputClassName="h-8 min-w-0 flex-1 text-xs tabular-nums"
                />
              </div>
            ) : (
              <span className="shrink-0 px-1 text-[11px] font-medium text-gray-500 dark:text-gray-400">
                Preço na faixa
              </span>
            )}
            <ComplementStatusPills
              size="xs"
              value={item.status}
              onChange={(nextStatus) => onUpdate({ status: nextStatus })}
            />
            {canRemove ? (
              <button
                type="button"
                onClick={onRemove}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-700 dark:hover:text-gray-200"
                aria-label="Remover opção"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {item.expanded ? (
        <div
          className="border-t border-gray-100 p-4 dark:border-gray-700"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_168px]">
            <div className="space-y-3">
              <div>
                <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">
                  Nome da opção
                </Label>
                <Input
                  value={item.name}
                  onChange={(e) => onUpdate({ name: e.target.value })}
                  placeholder="Nome da opção"
                  className={cn('mt-1 h-10', modalFieldClass)}
                />
              </div>
              <div>
                <Label className="inline-flex items-center gap-1 text-xs font-medium text-gray-600 dark:text-gray-400">
                  Código PDV
                  <Info className="h-3.5 w-3.5 text-gray-400" aria-hidden />
                </Label>
                <Input
                  value={item.pdvCode}
                  onChange={(e) => onUpdate({ pdvCode: e.target.value })}
                  placeholder="Digite o código PDV do complemento"
                  className={cn('mt-1 h-10', modalFieldClass)}
                />
              </div>
              <div>
                <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">
                  Descrição
                </Label>
                <Input
                  value={item.description}
                  onChange={(e) => onUpdate({ description: e.target.value })}
                  placeholder=""
                  className={cn('mt-1 h-10', modalFieldClass)}
                />
              </div>
            </div>
            <div className="flex justify-center md:justify-end">
              <MenuEditorImageUpload
                value={item.imageUrl.trim() || null}
                onChange={(url) => onUpdate({ imageUrl: url ?? '' })}
                containerClassName={cn(
                  'relative flex h-[168px] w-full max-w-[168px] items-center justify-center rounded-xl',
                  'border-2 border-dashed border-gray-300 bg-gray-50 transition-colors',
                  'hover:border-blue-500 hover:bg-blue-50/40 dark:border-gray-600 dark:bg-gray-800'
                )}
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

/** Limite de faixas = máximo de opções que o cliente pode escolher no grupo. */
function resolveTierCountCap(
  selectionType: TemplateSelectionType,
  choiceMaxNum: number
): number | null {
  if (selectionType === 'RADIO') return 1
  if (selectionType !== 'CHECKBOX' && selectionType !== 'QUANTITY') return null
  return choiceMaxNum > 0 ? choiceMaxNum : null
}

function clampTierCountValue(count: number, cap: number | null): number {
  const n = Math.max(1, count)
  if (cap != null && cap > 0) return Math.min(n, cap)
  return n
}

function trimTiersToCap(tiers: TierDraft[], cap: number | null): TierDraft[] {
  if (cap == null || cap <= 0) return tiers
  const seen = new Set<number>()
  const out: TierDraft[] = []
  for (const row of tiers) {
    const count = clampTierCountValue(parseChoiceLimit(row.count), cap)
    if (seen.has(count)) continue
    seen.add(count)
    out.push({ ...row, count: String(count) })
    if (out.length >= cap) break
  }
  return out.length > 0 ? out : [{ id: 't1', count: '1', price: '' }]
}

function nextAvailableTierCount(tiers: TierDraft[], cap: number): number | null {
  const used = new Set(tiers.map((t) => parseChoiceLimit(t.count)))
  for (let c = 1; c <= cap; c += 1) {
    if (!used.has(c)) return c
  }
  return null
}

export function MenuEditorComplementModal({
  open,
  group,
  onClose,
  onSaved,
  stacked = false,
}: Props) {
  const isNew = !group
  const [selectionType, setSelectionType] = useState<TemplateSelectionType>(
    group?.selectionType ?? 'RADIO'
  )
  const [name, setName] = useState(group?.name ?? '')
  const [internalSubtitle, setInternalSubtitle] = useState(group?.internalSubtitle ?? '')
  const [mandatory, setMandatory] = useState(group?.mandatory ?? false)
  const [status, setStatus] = useState<MenuComplementStatus>(group?.status ?? 'ACTIVE')
  const [choiceMin, setChoiceMin] = useState('0')
  const [choiceMax, setChoiceMax] = useState('0')
  const [items, setItems] = useState<ItemDraft[]>([createItemDraft({ id: 'new-1' })])
  const [pricingMode, setPricingMode] = useState<ComplementPricingMode>('PER_ITEM')
  const [priceTiers, setPriceTiers] = useState<TierDraft[]>([
    { id: 't1', count: '1', price: '' },
    { id: 't2', count: '2', price: '' },
  ])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    const type = group?.selectionType ?? 'RADIO'
    setSelectionType(type)
    setName(group?.name ?? '')
    setInternalSubtitle(group?.internalSubtitle ?? '')
    setMandatory(
      isComplementGroupMandatory(type, {
        mandatory: group?.mandatory,
        minRequired: group?.minRequired,
      })
    )
    setStatus(group?.status ?? 'ACTIVE')
    setChoiceMin(formatChoiceLimit(group?.minRequired))
    setChoiceMax(formatChoiceLimit(group?.maxAllowed))
    const sortedItems = group?.items?.length
      ? [...group.items].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      : []
    setItems(
      sortedItems.length
        ? sortedItems.map((it, i) =>
            createItemDraft({
              id: it.id,
              name: it.name,
              price: formatOptionPrice(it.price),
              status: it.status ?? (it.isOutOfStock ? 'OUT_OF_STOCK' : 'ACTIVE'),
              pdvCode: it.pdvCode ?? '',
              description: it.description ?? '',
              imageUrl: it.imageUrl ?? '',
              expanded: i === 0,
            })
          )
        : [createItemDraft({ id: 'new-1' })]
    )
    setPricingMode(group?.pricingMode === 'TIERED' ? 'TIERED' : 'PER_ITEM')
    const tiers = group?.priceTiers ?? []
    const capOnLoad = resolveTierCountCap(
      type,
      group?.maxAllowed != null && group.maxAllowed > 0 ? group.maxAllowed : 0
    )
    const tierDrafts =
      tiers.length > 0
        ? tiers.map((t, i) => ({
            id: `t-${i}`,
            count: String(t.count),
            price: formatOptionPrice(t.price),
          }))
        : [
            { id: 't1', count: '1', price: '' },
            { id: 't2', count: '2', price: '' },
          ]
    setPriceTiers(trimTiersToCap(tierDrafts, capOnLoad))
  }, [open, group])

  const handleSelectionTypeChange = (type: TemplateSelectionType) => {
    setSelectionType(type)
    if (type === 'RADIO') {
      setMandatory(true)
      return
    }
    if (selectionType === 'RADIO') {
      setMandatory(false)
      setChoiceMin('0')
      setChoiceMax('0')
    }
  }

  const isRadioType = selectionType === 'RADIO'
  const showsChoiceLimits = selectionType === 'CHECKBOX' || selectionType === 'QUANTITY'
  const choiceMinNum = parseChoiceLimit(choiceMin)
  const choiceMaxNum = parseChoiceLimit(choiceMax)
  const tierCountCap = resolveTierCountCap(selectionType, choiceMaxNum)
  const canAddMoreTiers =
    tierCountCap == null || priceTiers.length < tierCountCap
  const rulesPreview = isRadioType
    ? buildComplementGroupRules('RADIO', true)
    : resolveComplementChoiceLimits(selectionType, {
        mandatory,
        minRequired: choiceMinNum,
        maxAllowed: choiceMaxNum > 0 ? choiceMaxNum : null,
      })

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const toggleItemExpanded = (idx: number) => {
    setItems((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, expanded: !row.expanded } : row))
    )
  }

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      createItemDraft({ id: `new-${Date.now()}`, expanded: true }),
    ])
  }

  const sortableItemIds = useMemo(() => items.map((it) => it.id), [items])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const handleItemsDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = items.findIndex((row) => row.id === active.id)
    const newIndex = items.findIndex((row) => row.id === over.id)
    if (oldIndex < 0 || newIndex < 0) return
    setItems((prev) => arrayMove(prev, oldIndex, newIndex))
  }

  const save = async () => {
    if (!name.trim()) {
      toast({ title: 'Informe o título da variação', variant: 'destructive' })
      return
    }
    const payloadItems = items
      .filter((it) => it.name.trim())
      .map((it) => ({
        id: it.id.startsWith('new-') ? undefined : it.id,
        name: it.name.trim(),
        price: parseOptionPrice(it.price),
        status: it.status,
        isOutOfStock: it.status === 'OUT_OF_STOCK',
        pdvCode: it.pdvCode.trim() || undefined,
        description: it.description.trim() || undefined,
        imageUrl: it.imageUrl.trim() || undefined,
      }))

    if (showsChoiceLimits && choiceMaxNum > 0 && choiceMaxNum < choiceMinNum) {
      toast({
        title: 'A quantidade máxima deve ser maior ou igual à mínima',
        variant: 'destructive',
      })
      return
    }

    if (rulesPreview.mandatory && payloadItems.length === 0) {
      toast({
        title: 'Adicione pelo menos uma opção para variação obrigatória',
        variant: 'destructive',
      })
      return
    }

    let parsedTiers: ComplementPriceTier[] = []
    if (pricingMode === 'TIERED') {
      parsedTiers = priceTiers
        .map((t) => ({
          count: parseChoiceLimit(t.count),
          price: parseOptionPrice(t.price),
        }))
        .filter((t) => t.count > 0)
        .sort((a, b) => a.count - b.count)
      if (parsedTiers.length === 0) {
        toast({
          title: 'Defina ao menos uma faixa de preço',
          variant: 'destructive',
        })
        return
      }
      const counts = new Set(parsedTiers.map((t) => t.count))
      if (counts.size !== parsedTiers.length) {
        toast({
          title: 'Cada faixa precisa de uma quantidade diferente',
          variant: 'destructive',
        })
        return
      }
      if (tierCountCap != null) {
        const overCap = parsedTiers.find((t) => t.count > tierCountCap)
        if (overCap) {
          toast({
            title: `Cada faixa deve ir até ${tierCountCap} opções (máximo do grupo)`,
            variant: 'destructive',
          })
          return
        }
        if (parsedTiers.length > tierCountCap) {
          toast({
            title: `No máximo ${tierCountCap} faixas, conforme o limite de escolha`,
            variant: 'destructive',
          })
          return
        }
      }
    }

    setSaving(true)
    try {
      const rules = isRadioType
        ? buildComplementGroupRules('RADIO', true)
        : resolveComplementChoiceLimits(selectionType, {
            mandatory,
            minRequired: choiceMinNum,
            maxAllowed: choiceMaxNum > 0 ? choiceMaxNum : null,
          })
      const body = {
        name: name.trim(),
        internalSubtitle: internalSubtitle.trim() || null,
        selectionType,
        mandatory: rules.mandatory,
        status,
        minRequired: rules.minRequired,
        maxAllowed: rules.maxAllowed,
        autoAdvance: rules.autoAdvance,
        pricingMode,
        priceTiers: pricingMode === 'TIERED' ? parsedTiers : [],
        items: payloadItems,
      }

      const url = group
        ? `/api/menu-editor/complements/${group.id}`
        : '/api/menu-editor/complements'
      const res = await fetch(url, {
        method: group ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar')
      toast({ title: group ? 'Complemento atualizado' : 'Complemento criado' })
      onSaved()
      onClose()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao salvar',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  if (!open) return null

  return (
    <div
      className={cn(
        'menu-editor-modal-backdrop fixed inset-0 flex items-end justify-center overflow-y-auto bg-black/40 p-4 py-6 sm:items-center sm:py-8',
        stacked ? 'z-[120]' : 'z-[100]'
      )}
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="complement-modal-title"
        className={cn(
          'menu-editor-modal-panel my-auto flex w-full max-w-[min(96vw,960px)] max-h-[min(92vh,900px)] flex-col overflow-hidden rounded-t-2xl border bg-white shadow-2xl sm:rounded-2xl',
          'border-gray-200 dark:border-gray-700 dark:bg-gray-800'
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-gray-100 px-6 py-5 dark:border-gray-700">
          <h2
            id="complement-modal-title"
            className="text-xl font-bold tracking-tight text-gray-900 dark:text-white"
          >
            {isNew ? 'Criar novo complemento' : 'Editar complemento'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-700"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <div className="mb-6 grid gap-3 sm:grid-cols-3">
            {TYPE_CARDS.map((card) => (
              <button
                key={card.type}
                type="button"
                onClick={() => handleSelectionTypeChange(card.type)}
                className={cn(
                  'rounded-xl border p-3 text-left transition-all',
                  selectionType === card.type
                    ? 'border-blue-600 ring-2 ring-blue-600/25'
                    : 'border-gray-200 hover:border-gray-300 dark:border-gray-600'
                )}
              >
                <TypePreview type={card.type} />
                <p className="text-center text-sm font-semibold text-gray-900 dark:text-white">
                  {card.title}
                </p>
                <div className="mt-2 flex justify-center">
                  <span
                    className={cn(
                      'inline-flex h-4 w-4 items-center justify-center rounded-full border-2',
                      selectionType === card.type
                        ? 'border-blue-600 bg-blue-600'
                        : 'border-gray-300 bg-white'
                    )}
                  >
                    {selectionType === card.type ? (
                      <span className="h-1.5 w-1.5 rounded-full bg-white" />
                    ) : null}
                  </span>
                </div>
              </button>
            ))}
          </div>

          <div className="mb-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <Label
                htmlFor="comp-name"
                className="text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Título da variação
              </Label>
              <Input
                id="comp-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder=""
                className={cn('mt-1.5 h-11', modalFieldClass)}
              />
            </div>
            <label
              className={cn(
                'flex shrink-0 items-center gap-2 pb-2.5 text-sm',
                isRadioType
                  ? 'cursor-default text-gray-500 dark:text-gray-400'
                  : 'cursor-pointer text-gray-700 dark:text-gray-300'
              )}
            >
              <input
                type="checkbox"
                checked={isRadioType ? true : mandatory}
                disabled={isRadioType}
                onChange={(e) => setMandatory(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 disabled:opacity-70"
              />
              <span>
                Tornar essa variação obrigatória
                {isRadioType ? (
                  <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">
                    Opção única exige 1 escolha
                  </span>
                ) : mandatory ? (
                  <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">
                    Cliente precisa escolher ao menos 1 item
                  </span>
                ) : (
                  <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">
                    Cliente pode pular esta etapa
                  </span>
                )}
              </span>
            </label>
            </div>
            <div>
              <Label
                htmlFor="comp-internal-subtitle"
                className="text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Subtítulo interno
              </Label>
              <Input
                id="comp-internal-subtitle"
                value={internalSubtitle}
                onChange={(e) => setInternalSubtitle(e.target.value)}
                maxLength={160}
                placeholder="Ex.: Usado em tapiocas salgadas e baguete"
                className={cn('mt-1.5 h-11', modalFieldClass)}
              />
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Só para organização no painel — não aparece no cardápio do cliente.
              </p>
            </div>
          </div>

          <div className="mb-5">
            <ComplementStatusPills value={status} onChange={setStatus} />
          </div>

          {showsChoiceLimits ? (
            <div className="mb-5">
              <Label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                Quantidade para escolha
              </Label>
              <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-gray-600 dark:text-gray-400">
                <span>O cliente escolherá de</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={choiceMin}
                  onChange={(e) => {
                    const next = parseChoiceLimit(e.target.value)
                    setChoiceMin(String(next))
                    if (next > 0) setMandatory(true)
                  }}
                  className={cn(
                    'h-8 w-11 shrink-0 rounded-md border px-1 text-center text-sm tabular-nums',
                    modalFieldClass
                  )}
                  aria-label="Quantidade mínima"
                />
                <span>até</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={choiceMax}
                  onChange={(e) => {
                    const nextMax = parseChoiceLimit(e.target.value)
                    setChoiceMax(String(nextMax))
                    const cap = resolveTierCountCap(selectionType, nextMax)
                    if (cap != null) {
                      setPriceTiers((prev) => trimTiersToCap(prev, cap))
                    }
                  }}
                  className={cn(
                    'h-8 w-11 shrink-0 rounded-md border px-1 text-center text-sm tabular-nums',
                    modalFieldClass
                  )}
                  aria-label="Quantidade máxima"
                />
                <span>unidades</span>
              </div>
            </div>
          ) : null}

          <div className="mb-6 rounded-xl border border-gray-200 bg-gray-50/60 p-4 dark:border-gray-600 dark:bg-gray-900/40">
            <p className="mb-3 text-sm font-semibold text-gray-900 dark:text-white">
              Forma de cobrança no cardápio
            </p>
            <div className="mb-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setPricingMode('PER_ITEM')}
                className={cn(
                  'rounded-lg border px-4 py-2 text-sm font-medium transition-colors',
                  pricingMode === 'PER_ITEM'
                    ? 'border-blue-600 bg-blue-50 text-blue-800 dark:bg-blue-950/50 dark:text-blue-200'
                    : 'border-gray-200 bg-white text-gray-600 dark:border-gray-600 dark:bg-gray-800'
                )}
              >
                Preço por opção
              </button>
              <button
                type="button"
                onClick={() => setPricingMode('TIERED')}
                className={cn(
                  'rounded-lg border px-4 py-2 text-sm font-medium transition-colors',
                  pricingMode === 'TIERED'
                    ? 'border-blue-600 bg-blue-50 text-blue-800 dark:bg-blue-950/50 dark:text-blue-200'
                    : 'border-gray-200 bg-white text-gray-600 dark:border-gray-600 dark:bg-gray-800'
                )}
              >
                Faixas por quantidade
              </button>
            </div>
            {pricingMode === 'TIERED' ? (
              <div className="space-y-2">
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  O cliente não vê preço em cada opção. O total segue a quantidade escolhida (ex.: 1
                  opção +R$ 5, 2 opções +R$ 8).
                  {tierCountCap != null ? (
                    <>
                      {' '}
                      As faixas vão de 1 até {tierCountCap}{' '}
                      {tierCountCap === 1 ? 'opção' : 'opções'}, conforme o máximo de escolha acima.
                    </>
                  ) : null}
                </p>
                {priceTiers.map((tier, idx) => (
                  <div key={tier.id} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-gray-600 dark:text-gray-400">Com</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={tier.count}
                      onChange={(e) => {
                        const parsed = parseChoiceLimit(e.target.value)
                        const capped = clampTierCountValue(parsed, tierCountCap)
                        setPriceTiers((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, count: String(capped) } : row
                          )
                        )
                      }}
                      className={cn('h-8 w-12 rounded-md border px-1 text-center', modalFieldClass)}
                      aria-label={`Quantidade da faixa ${idx + 1}`}
                    />
                    <span className="text-gray-600 dark:text-gray-400">
                      {parseChoiceLimit(tier.count) === 1 ? 'opção' : 'opções'}, soma
                    </span>
                    <div className={cn(complementOptionPriceClass, 'h-8 w-[7.5rem]')}>
                      <MenuEditorMoneyInput
                        value={tier.price}
                        onChange={(next) =>
                          setPriceTiers((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, price: next } : row))
                          )
                        }
                        prefixClassName="px-1.5 py-1 text-[10px] leading-none"
                        inputClassName="h-8 min-w-0 flex-1 text-xs tabular-nums"
                      />
                    </div>
                    {priceTiers.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => setPriceTiers((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded p-1.5 text-gray-400 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>
                ))}
                <button
                  type="button"
                  disabled={!canAddMoreTiers}
                  onClick={() => {
                    if (!canAddMoreTiers) return
                    if (tierCountCap != null) {
                      const nextCount = nextAvailableTierCount(priceTiers, tierCountCap)
                      if (nextCount == null) return
                      setPriceTiers((prev) => [
                        ...prev,
                        { id: `t-${Date.now()}`, count: String(nextCount), price: '' },
                      ])
                      return
                    }
                    setPriceTiers((prev) => [
                      ...prev,
                      {
                        id: `t-${Date.now()}`,
                        count: String(prev.length + 1),
                        price: '',
                      },
                    ])
                  }}
                  className={cn(
                    'text-sm font-medium',
                    canAddMoreTiers
                      ? 'text-blue-600 hover:underline'
                      : 'cursor-not-allowed text-gray-400 dark:text-gray-500'
                  )}
                >
                  + Adicionar faixa
                  {tierCountCap != null && !canAddMoreTiers
                    ? ` (máx. ${tierCountCap})`
                    : null}
                </button>
              </div>
            ) : (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Cada opção abaixo pode ter seu preço. O cliente vê o valor ao escolher.
              </p>
            )}
          </div>

          <p className="mb-3 text-sm font-semibold text-gray-900 dark:text-white">Opções</p>
          {items.length > 0 ? (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleItemsDragEnd}
            >
              <SortableContext items={sortableItemIds} strategy={verticalListSortingStrategy}>
                <div className="mb-3 space-y-3">
                  {items.map((it, idx) => (
                    <ComplementOptionSortableCard
                      key={it.id}
                      item={it}
                      pricingMode={pricingMode}
                      canRemove={items.length > 1}
                      onToggleExpanded={() => toggleItemExpanded(idx)}
                      onUpdate={(patch) =>
                        setItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
                        )
                      }
                      onRemove={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          ) : null}
          <button
            type="button"
            onClick={addItem}
            className="flex w-full items-center justify-center gap-1 rounded-xl border-2 border-blue-500 bg-white py-3.5 text-sm font-semibold text-blue-600 transition-colors hover:bg-blue-50 dark:bg-gray-800 dark:hover:bg-blue-950/30"
          >
            <Plus className="h-4 w-4" />
            Adicionar nova opção
          </button>
        </div>

        <div className="flex shrink-0 justify-end border-t border-gray-100 px-6 py-4 dark:border-gray-700">
          <Button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="h-11 min-w-[200px] rounded-xl bg-emerald-700 px-8 text-base font-semibold text-white hover:bg-emerald-800"
          >
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Salvar complemento
          </Button>
        </div>
      </div>
    </div>
  )
}
