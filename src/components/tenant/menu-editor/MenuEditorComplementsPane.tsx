'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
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
import {
  menuEditorCardList,
  menuEditorContent,
  menuEditorSearchInput,
  menuEditorToolbar,
} from '@/lib/menu/menu-editor-styles'
import type {
  MenuComplementLibraryGroup,
  MenuComplementStatus,
} from '@/lib/menu/menu-complement-library'
import {
  formatComplementUsageSummary,
  type ComplementLibraryUsageIndex,
} from '@/lib/menu/complement-library-usage'
import { MenuEditorComplementModal } from './MenuEditorComplementModal'
import { Copy, Edit, GripVertical, Loader2, Plus, Search, Trash2 } from 'lucide-react'
import { toast } from '@/hooks/useToast'
import { cn } from '@/lib/utils'

function formatComplementItemsLine(group: MenuComplementLibraryGroup): string {
  const names = group.items.map((it) => it.name.trim()).filter(Boolean)
  if (names.length === 0) return 'Nenhuma opção cadastrada'
  return names.join(', ')
}

function complementGroupIsActive(status: MenuComplementStatus): boolean {
  return status === 'ACTIVE'
}

function buildComplementSaveBody(g: MenuComplementLibraryGroup, status: MenuComplementStatus) {
  return {
    name: g.name,
    internalSubtitle: g.internalSubtitle ?? null,
    key: g.key,
    selectionType: g.selectionType,
    mandatory: g.mandatory,
    status,
    minRequired: g.minRequired,
    maxAllowed: g.maxAllowed,
    includedCount: g.includedCount,
    allowExtra: g.allowExtra,
    maxExtraCount: g.maxExtraCount,
    extraUnitPrice: g.extraUnitPrice,
    autoAdvance: g.autoAdvance,
    showPriceOnlyAfterIncluded: g.showPriceOnlyAfterIncluded,
    pricingMode: g.pricingMode,
    priceTiers: g.priceTiers ?? [],
    items: g.items.map((it) => ({
      id: it.id,
      name: it.name,
      price: it.price,
      status: it.status,
      isOutOfStock: it.isOutOfStock,
      pdvCode: it.pdvCode,
      description: it.description,
    })),
  }
}

type ComplementRowProps = {
  group: MenuComplementLibraryGroup
  usageLine: string
  sortable: boolean
  isToggling: boolean
  isDuplicating: boolean
  onToggleActive: (active: boolean) => void
  onDuplicate: () => void
  onEdit: () => void
  onDelete: () => void
}

function ComplementListRow({
  group: g,
  usageLine,
  sortable,
  isToggling,
  isDuplicating,
  onToggleActive,
  onDuplicate,
  onEdit,
  onDelete,
}: ComplementRowProps) {
  const isActive = complementGroupIsActive(g.status)
  const itemsLine = formatComplementItemsLine(g)

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: g.id,
    disabled: !sortable,
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.92 : 1,
    zIndex: isDragging ? 10 : undefined,
  }

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={cn(
        'flex min-h-[72px] items-center gap-3 rounded-lg border bg-white px-3 py-3 transition-opacity',
        'border-gray-200 dark:border-gray-600 dark:bg-gray-800/80',
        !isActive && 'opacity-80'
      )}
    >
      {sortable ? (
        <button
          type="button"
          className="flex h-8 w-7 shrink-0 cursor-grab touch-none items-center justify-center text-gray-400 hover:text-gray-600 active:cursor-grabbing dark:hover:text-gray-300"
          aria-label={`Reordenar ${g.name}`}
          {...listeners}
          {...attributes}
        >
          <GripVertical className="h-4 w-4" />
        </button>
      ) : null}

      <button
        type="button"
        role="switch"
        aria-checked={isActive}
        disabled={isToggling}
        aria-label={isActive ? 'Desativar complemento' : 'Ativar complemento'}
        onClick={() => onToggleActive(!isActive)}
        className={cn(
          'relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50',
          isActive ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform',
            isActive && 'translate-x-5'
          )}
        />
      </button>

      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'truncate text-sm font-semibold text-gray-900 dark:text-white',
            !isActive && 'text-gray-500 dark:text-gray-400'
          )}
        >
          {g.name}
          {g.internalSubtitle ? (
            <span className="ml-1.5 font-normal text-gray-500 dark:text-gray-400">
              · {g.internalSubtitle}
            </span>
          ) : null}
        </p>
        <p
          className="mt-0.5 truncate text-xs font-normal text-gray-500 dark:text-gray-400"
          title={itemsLine}
        >
          {itemsLine}
        </p>
        <p
          className="mt-0.5 truncate text-xs text-blue-600/90 dark:text-blue-400/90"
          title={usageLine}
        >
          {usageLine}
        </p>
      </div>

      <div className="flex shrink-0 flex-col items-center justify-center gap-0.5">
        <button
          type="button"
          disabled={isDuplicating}
          onClick={onDuplicate}
          className="rounded-md p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50 dark:hover:bg-gray-700 dark:hover:text-gray-200"
          aria-label={`Duplicar ${g.name}`}
        >
          {isDuplicating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Copy className="h-4 w-4" />
          )}
        </button>
        <button
          type="button"
          onClick={onEdit}
          className="rounded-md p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-700 dark:hover:text-gray-200"
          aria-label={`Editar ${g.name}`}
        >
          <Edit className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="rounded-md p-2 text-gray-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30 dark:hover:text-red-400"
          aria-label={`Excluir ${g.name}`}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </li>
  )
}

export function MenuEditorComplementsPane() {
  const [groups, setGroups] = useState<MenuComplementLibraryGroup[]>([])
  const [usage, setUsage] = useState<ComplementLibraryUsageIndex>({})
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<MenuComplementLibraryGroup | null | 'new'>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null)
  const [reorderSaving, setReorderSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/menu-editor/complements')
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar')
      const list: MenuComplementLibraryGroup[] = Array.isArray(data.groups) ? data.groups : []
      setGroups([...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)))
      setUsage(data.usage && typeof data.usage === 'object' ? data.usage : {})
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const searchActive = search.trim().length > 0

  const filtered = useMemo(() => {
    if (!searchActive) return groups
    const q = search.toLowerCase()
    return groups.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        (g.internalSubtitle?.toLowerCase().includes(q) ?? false) ||
        formatComplementUsageSummary(usage[g.id]).toLowerCase().includes(q) ||
        g.items.some((it) => it.name.toLowerCase().includes(q))
    )
  }, [groups, search, searchActive, usage])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const persistOrder = useCallback(async (next: MenuComplementLibraryGroup[]) => {
    setReorderSaving(true)
    try {
      const res = await fetch('/api/menu-editor/complements/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds: next.map((g) => g.id) }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar ordem')
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao salvar ordem',
        variant: 'destructive',
      })
      void load()
    } finally {
      setReorderSaving(false)
    }
  }, [load])

  const handleDragEnd = (event: DragEndEvent) => {
    if (searchActive) return
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = groups.findIndex((g) => g.id === active.id)
    const newIndex = groups.findIndex((g) => g.id === over.id)
    if (oldIndex < 0 || newIndex < 0) return
    const next = arrayMove(groups, oldIndex, newIndex).map((g, i) => ({ ...g, order: i }))
    setGroups(next)
    void persistOrder(next)
  }

  const duplicateGroup = async (g: MenuComplementLibraryGroup) => {
    setDuplicatingId(g.id)
    try {
      const res = await fetch(`/api/menu-editor/complements/${g.id}/duplicate`, {
        method: 'POST',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao duplicar')
      toast({ title: 'Complemento duplicado' })
      void load()
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    } finally {
      setDuplicatingId(null)
    }
  }

  const deleteGroup = async (g: MenuComplementLibraryGroup) => {
    if (!window.confirm(`Excluir o complemento "${g.name}"?`)) return
    try {
      const res = await fetch(`/api/menu-editor/complements/${g.id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro')
      toast({ title: 'Complemento excluído' })
      void load()
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    }
  }

  const toggleGroupActive = async (g: MenuComplementLibraryGroup, nextActive: boolean) => {
    const nextStatus: MenuComplementStatus = nextActive ? 'ACTIVE' : 'INACTIVE'
    if (g.status === nextStatus) return
    setTogglingId(g.id)
    setGroups((prev) =>
      prev.map((row) => (row.id === g.id ? { ...row, status: nextStatus } : row))
    )
    try {
      const res = await fetch(`/api/menu-editor/complements/${g.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildComplementSaveBody(g, nextStatus)),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao atualizar')
      toast({ title: nextActive ? 'Complemento ativado' : 'Complemento desativado' })
    } catch (e) {
      setGroups((prev) =>
        prev.map((row) => (row.id === g.id ? { ...row, status: g.status } : row))
      )
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    } finally {
      setTogglingId(null)
    }
  }

  const listIds = filtered.map((g) => g.id)
  const canReorder = !searchActive && !reorderSaving && filtered.length > 1

  return (
    <>
      <MenuEditorComplementModal
        open={editing !== null}
        group={editing === null || editing === 'new' ? null : editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null)
          void load()
        }}
      />

      <div className="shrink-0 border-b border-gray-100 bg-white px-5 py-3 dark:border-gray-700 dark:bg-gray-800">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar produtos e complementos…"
            className={menuEditorSearchInput}
          />
        </div>
      </div>

      <div className={menuEditorToolbar}>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-gray-900 dark:text-white">Lista de complementos</h2>
          {canReorder ? (
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              Arraste pelo ícone à esquerda para organizar a sequência.
            </p>
          ) : searchActive ? (
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              Limpe a busca para reordenar a lista.
            </p>
          ) : null}
        </div>
        <Button
          type="button"
          onClick={() => setEditing('new')}
          className="h-10 shrink-0 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <Plus className="mr-1.5 h-4 w-4" />
          Novo complemento
        </Button>
      </div>

      <div className="shrink-0 border-b border-gray-100 bg-white px-5 py-2 dark:border-gray-700 dark:bg-gray-800">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Pesquisar variações"
          className={menuEditorSearchInput}
        />
      </div>

      <div className={menuEditorContent}>
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 px-6 py-16 text-center dark:border-gray-600">
            <p className="text-sm text-gray-500">
              {search
                ? 'Nenhum complemento encontrado.'
                : 'Nenhum complemento cadastrado.'}
            </p>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext items={listIds} strategy={verticalListSortingStrategy}>
              <ul className={menuEditorCardList}>
                {filtered.map((g) => (
                  <ComplementListRow
                    key={g.id}
                    group={g}
                    usageLine={formatComplementUsageSummary(usage[g.id])}
                    sortable={canReorder}
                    isToggling={togglingId === g.id}
                    isDuplicating={duplicatingId === g.id}
                    onToggleActive={(active) => void toggleGroupActive(g, active)}
                    onDuplicate={() => void duplicateGroup(g)}
                    onEdit={() => setEditing(g)}
                    onDelete={() => void deleteGroup(g)}
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        )}
        {reorderSaving ? (
          <p className="mt-2 text-center text-xs text-gray-500">Salvando ordem…</p>
        ) : null}
      </div>
    </>
  )
}
