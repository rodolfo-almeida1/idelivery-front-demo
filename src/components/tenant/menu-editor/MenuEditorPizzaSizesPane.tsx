'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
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
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from '@/hooks/useToast'
import { GripVertical, Loader2, Plus, Save, Trash2 } from 'lucide-react'
import type { MenuEditorCategoryMeta } from '@/lib/menu/menu-editor-tabs'
import {
  defaultPizzaSizeRow,
  parsePizzaSizesFromGroups,
  type PizzaSizeRow,
} from '@/lib/menu/pizza-size-config'
import { cn } from '@/lib/utils'

const FLAVOR_COUNT_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8] as const

/** Grade fluida — 100% do card, sem scroll horizontal */
const SIZE_ROW_GRID =
  'grid w-full max-w-full grid-cols-[28px_minmax(52px,0.5fr)_minmax(68px,1fr)_76px_minmax(0,1.15fr)_76px_32px] gap-x-2'

function TableHeaderLabel({ lines, singleLine }: { lines: string[]; singleLine?: boolean }) {
  if (singleLine && lines.length === 1) {
    return (
      <span className="block min-w-0 whitespace-nowrap text-[11px] font-semibold leading-none text-gray-600 dark:text-gray-400">
        {lines[0]}
      </span>
    )
  }
  return (
    <span className="block min-w-0 leading-[1.2]">
      {lines.map((line, i) => (
        <span
          key={line}
          className={cn(
            'block text-[10px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400',
            i > 0 && 'mt-0.5'
          )}
        >
          {line}
        </span>
      ))}
    </span>
  )
}

function uid() {
  return Math.random().toString(36).slice(2, 10)
}

type Props = {
  category: MenuEditorCategoryMeta
  productSizes?: string[]
  onSaved?: () => void
}

function FlavorCountPicker({
  value,
  onChange,
}: {
  value: number[]
  onChange: (next: number[]) => void
}) {
  const toggle = (n: number) => {
    const has = value.includes(n)
    let next = has ? value.filter((x) => x !== n) : [...value, n]
    next = [...new Set(next)].sort((a, b) => a - b)
    if (next.length === 0) next = [1]
    onChange(next)
  }

  return (
    <div className="grid min-w-0 w-full grid-cols-4 gap-0.5">
      {FLAVOR_COUNT_OPTIONS.map((n) => {
        const checked = value.includes(n)
        return (
          <button
            key={n}
            type="button"
            onClick={() => toggle(n)}
            className={cn(
              'flex h-7 w-full min-w-0 items-center justify-center rounded border text-[11px] font-semibold leading-none transition-colors',
              checked
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-300'
            )}
            title={n > 3 ? 'No cardápio, até 3 sabores por pizza' : undefined}
          >
            {n}
          </button>
        )
      })}
    </div>
  )
}

function SortableSizeRow({
  item,
  onChange,
  onRemove,
}: {
  item: PizzaSizeRow
  onChange: (patch: Partial<PizzaSizeRow>) => void
  onRemove: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.9 : 1,
    zIndex: isDragging ? 20 : undefined,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        SIZE_ROW_GRID,
        'items-center border-b border-gray-100 px-2 py-2.5 last:border-b-0 dark:border-gray-700/80 sm:px-3 sm:py-3'
      )}
    >
      <button
        type="button"
        className="flex h-9 w-8 shrink-0 cursor-grab touch-none items-center justify-center text-gray-400 hover:text-gray-600 active:cursor-grabbing"
        aria-label={`Reordenar ${item.name || 'tamanho'}`}
        {...listeners}
        {...attributes}
      >
        <GripVertical className="h-5 w-5" />
      </button>

      <Input
        value={item.pdvCode}
        onChange={(e) => onChange({ pdvCode: e.target.value })}
        placeholder="—"
        className="h-8 min-w-0 text-sm"
      />

      <Input
        value={item.name}
        onChange={(e) => onChange({ name: e.target.value })}
        placeholder="Ex.: Média"
        className="h-8 min-w-0 text-sm font-medium"
      />

      <Input
        value={item.sliceCount}
        onChange={(e) => onChange({ sliceCount: e.target.value.replace(/\D/g, '').slice(0, 3) })}
        placeholder="6"
        inputMode="numeric"
        className="h-8 min-w-0 text-sm"
      />

      <FlavorCountPicker
        value={item.allowedFlavorCounts}
        onChange={(allowedFlavorCounts) => onChange({ allowedFlavorCounts })}
      />

      <select
        value={item.status}
        onChange={(e) => onChange({ status: e.target.value as 'ACTIVE' | 'INACTIVE' })}
        className="h-8 w-full min-w-0 rounded-md border border-gray-300 bg-white px-1.5 text-xs dark:border-gray-600 dark:bg-gray-900"
      >
        <option value="ACTIVE">Ativo</option>
        <option value="INACTIVE">Inativo</option>
      </select>

      <button
        type="button"
        onClick={onRemove}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-gray-200 text-gray-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-gray-600 dark:hover:bg-red-950/30"
        aria-label="Excluir tamanho"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  )
}

export function MenuEditorPizzaSizesPane({ category, productSizes, onSaved }: Props) {
  const [items, setItems] = useState<PizzaSizeRow[]>([])
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const initialNamesRef = useRef<Record<string, string>>({})

  const load = useCallback(() => {
    const parsed = parsePizzaSizesFromGroups(category.defaultOptionGroups, {
      fallbackSizeNames: productSizes,
      category,
    })
    const next =
      parsed.length > 0
        ? parsed
        : (productSizes ?? []).map((name, i) => defaultPizzaSizeRow(name, i, category))
    setItems(next)
    initialNamesRef.current = Object.fromEntries(next.map((s) => [s.id, s.name]))
    setDirty(false)
  }, [category, productSizes])

  useEffect(() => {
    load()
  }, [load])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const updateItem = (idx: number, patch: Partial<PizzaSizeRow>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)))
    setDirty(true)
  }

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      {
        ...defaultPizzaSizeRow('', prev.length, category),
        id: uid(),
        name: '',
      },
    ])
    setDirty(true)
  }

  const removeItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx))
    setDirty(true)
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = items.findIndex((s) => s.id === active.id)
    const newIndex = items.findIndex((s) => s.id === over.id)
    if (oldIndex < 0 || newIndex < 0) return
    setItems(arrayMove(items, oldIndex, newIndex).map((s, i) => ({ ...s, order: i })))
    setDirty(true)
  }

  const save = async () => {
    const valid = items.filter((s) => s.name.trim())
    if (valid.length === 0) {
      toast({ title: 'Adicione pelo menos um tamanho com nome', variant: 'destructive' })
      return
    }
    for (const s of valid) {
      if (s.allowedFlavorCounts.length === 0) {
        toast({ title: `Selecione sabores permitidos em "${s.name}"`, variant: 'destructive' })
        return
      }
    }

    setSaving(true)
    try {
      const payload = valid.map((s, index) => {
        const prev = initialNamesRef.current[s.id]
        return {
          ...s,
          order: index,
          previousName: prev && prev.trim() !== s.name.trim() ? prev : undefined,
        }
      })
      const res = await fetch('/api/menu-editor/pizza-sizes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ categoryId: category.id, sizes: payload }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar')
      toast({ title: 'Tamanhos salvos' })
      setDirty(false)
      initialNamesRef.current = Object.fromEntries(valid.map((s) => [s.id, s.name.trim()]))
      onSaved?.()
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-w-0 space-y-4 overflow-x-hidden">
      <div className="overflow-hidden overscroll-x-none rounded-xl border border-gray-200 bg-white shadow-sm touch-pan-y dark:border-gray-600 dark:bg-gray-800/90">
        <div
          className={cn(
            SIZE_ROW_GRID,
            'items-end border-b border-gray-200 bg-gray-50/90 px-2 py-2.5 dark:border-gray-600 dark:bg-gray-800/60 sm:px-3'
          )}
        >
          <span aria-hidden className="pb-1" />
          <TableHeaderLabel lines={['Código', 'PDV']} />
          <TableHeaderLabel lines={['Nome']} />
          <TableHeaderLabel lines={['Qtd. Pedaços']} singleLine />
          <TableHeaderLabel lines={['Qtd. Sabores', 'permitidos']} />
          <TableHeaderLabel lines={['Status']} />
          <span aria-hidden className="pb-1" />
        </div>

        {items.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-gray-500 dark:text-gray-400">
            Nenhum tamanho cadastrado. Adicione o primeiro abaixo.
          </p>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={items.map((s) => s.id)} strategy={verticalListSortingStrategy}>
              {items.map((item, idx) => (
                <SortableSizeRow
                  key={item.id}
                  item={item}
                  onChange={(patch) => updateItem(idx, patch)}
                  onRemove={() => removeItem(idx)}
                />
              ))}
            </SortableContext>
          </DndContext>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={addItem}
          className="h-11 w-full border-2 border-dashed border-blue-400 bg-white text-sm font-semibold text-blue-700 hover:border-blue-500 hover:bg-blue-50 dark:border-blue-600 dark:bg-transparent dark:text-blue-400 dark:hover:bg-blue-950/30"
        >
          <Plus className="mr-2 h-4 w-4" />
          Adicionar novo tamanho
        </Button>
        {dirty ? (
          <Button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="bg-blue-600 text-white hover:bg-blue-700"
          >
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            Salvar tamanhos
          </Button>
        ) : null}
      </div>
    </div>
  )
}
