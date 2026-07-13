'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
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
import { CategoryStarterModal } from '@/components/tenant/CategoryStarterModal'
import { MenuEditorNewCategoryModal } from '@/components/tenant/menu-editor/MenuEditorNewCategoryModal'
import { getStarterCatalogForCategoryName } from '@/lib/catalog/starter-catalogs'
import type { MenuTemplateKey } from '@/lib/menu/menu-templates'
import type { MenuEditorCategoryMeta } from '@/lib/menu/menu-editor-tabs'
import { GripVertical, MoreVertical, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from '@/hooks/useToast'
import {
  menuEditorCardList,
  menuEditorCategoriesColumn,
  menuEditorCategoriesHeader,
  menuEditorCategoriesList,
  menuEditorCategoryCard,
} from '@/lib/menu/menu-editor-styles'

type Props = {
  categories: MenuEditorCategoryMeta[]
  selectedId: string | null
  onSelect: (id: string) => void
  onCategoriesChange: () => void
}

function CategoryOptionsMenu({
  open,
  anchorRef,
  onClose,
  onEdit,
  onDelete,
}: {
  open: boolean
  anchorRef: React.RefObject<HTMLButtonElement | null>
  onClose: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  const [position, setPosition] = useState({ top: 0, left: 0 })

  useLayoutEffect(() => {
    if (!open || !anchorRef.current) return
    const rect = anchorRef.current.getBoundingClientRect()
    const menuWidth = 168
    const menuHeight = 108
    let top = rect.bottom + 6
    let left = rect.right - menuWidth
    if (top + menuHeight > window.innerHeight - 12) {
      top = rect.top - menuHeight - 6
    }
    left = Math.max(12, Math.min(left, window.innerWidth - menuWidth - 12))
    setPosition({ top, left })
  }, [open, anchorRef])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <>
      <button
        type="button"
        className="fixed inset-0 z-[200] cursor-default bg-transparent"
        aria-label="Fechar menu"
        onClick={onClose}
      />
      <div
        role="menu"
        className="fixed z-[201] min-w-[168px] overflow-hidden rounded-xl border border-gray-200/90 bg-white py-1 shadow-[0_8px_30px_rgba(0,0,0,0.12)] dark:border-gray-600 dark:bg-gray-800"
        style={{ top: position.top, left: position.left }}
      >
        <button
          type="button"
          role="menuitem"
          onClick={(e) => {
            e.stopPropagation()
            onClose()
            onEdit()
          }}
          className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:text-gray-100 dark:hover:bg-gray-700/50"
        >
          <Pencil className="h-4 w-4 shrink-0 text-gray-500 dark:text-gray-400" />
          Editar
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={(e) => {
            e.stopPropagation()
            onClose()
            onDelete()
          }}
          className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
        >
          <Trash2 className="h-4 w-4 shrink-0" />
          Excluir
        </button>
      </div>
    </>,
    document.body
  )
}

function SortableCategoryItem({
  category,
  selected,
  onSelect,
  onToggleActive,
  onRename,
  onDelete,
}: {
  category: MenuEditorCategoryMeta
  selected: boolean
  onSelect: () => void
  onToggleActive: (next: boolean) => void
  onRename: () => void
  onDelete: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: category.id,
  })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.85 : 1,
    zIndex: isDragging ? 10 : undefined,
  }

  const [menuOpen, setMenuOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!isDragging) return
    setMenuOpen(false)
  }, [isDragging])

  return (
    <div ref={setNodeRef} style={style} className={menuEditorCategoryCard(selected)}>
      <button
        type="button"
        className="touch-none shrink-0 cursor-grab p-0.5 text-gray-400 hover:text-gray-600 active:cursor-grabbing"
        aria-label={`Reordenar ${category.name}`}
        {...listeners}
        {...attributes}
      >
        <GripVertical className="h-5 w-5" />
      </button>
      <button type="button" onClick={onSelect} className="min-w-0 flex-1 text-left">
        <span
          className={`block truncate text-sm font-semibold ${
            selected ? 'text-blue-600 dark:text-blue-400' : 'text-gray-900 dark:text-white'
          }`}
        >
          {category.name}
        </span>
      </button>
      <button
        type="button"
        role="switch"
        aria-checked={category.isActive}
        aria-label={category.isActive ? 'Desativar categoria' : 'Ativar categoria'}
        onClick={(e) => {
          e.stopPropagation()
          onToggleActive(!category.isActive)
        }}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
          category.isActive ? 'bg-blue-600' : 'bg-gray-300'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
            category.isActive ? 'translate-x-5' : ''
          }`}
        />
      </button>
      <div className="relative shrink-0">
        <button
          ref={menuButtonRef}
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            setMenuOpen((v) => !v)
          }}
          className={`rounded-md p-1.5 transition-colors ${
            menuOpen
              ? 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200'
              : 'text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-700'
          }`}
          aria-label={`Opções de ${category.name}`}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
        >
          <MoreVertical className="h-4 w-4" />
        </button>
        <CategoryOptionsMenu
          open={menuOpen}
          anchorRef={menuButtonRef}
          onClose={() => setMenuOpen(false)}
          onEdit={onRename}
          onDelete={onDelete}
        />
      </div>
    </div>
  )
}

export function MenuEditorCategorySidebar({
  categories: initialCategories,
  selectedId,
  onSelect,
  onCategoriesChange,
}: Props) {
  const router = useRouter()
  const [ordered, setOrdered] = useState(initialCategories)
  const [createOpen, setCreateOpen] = useState(false)
  const [createLoading, setCreateLoading] = useState(false)
  const [reorderSaving, setReorderSaving] = useState(false)
  const [starterTarget, setStarterTarget] = useState<{
    id: string
    name: string
    catalog: NonNullable<ReturnType<typeof getStarterCatalogForCategoryName>>
  } | null>(null)
  const [renameTarget, setRenameTarget] = useState<MenuEditorCategoryMeta | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [renameSaving, setRenameSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<MenuEditorCategoryMeta | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  useEffect(() => {
    setOrdered(initialCategories)
  }, [initialCategories])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const persistOrder = useCallback(
    async (next: MenuEditorCategoryMeta[]) => {
      setReorderSaving(true)
      try {
        const res = await fetch('/api/categories/reorder', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderedIds: next.map((c) => c.id) }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data?.error || 'Erro ao salvar ordem')
      } catch (e) {
        toast({
          title: e instanceof Error ? e.message : 'Erro ao salvar ordem',
          variant: 'destructive',
        })
        setOrdered(initialCategories)
      } finally {
        setReorderSaving(false)
      }
    },
    [initialCategories]
  )

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = ordered.findIndex((c) => c.id === active.id)
    const newIndex = ordered.findIndex((c) => c.id === over.id)
    if (oldIndex < 0 || newIndex < 0) return
    const next = arrayMove(ordered, oldIndex, newIndex)
    setOrdered(next)
    void persistOrder(next)
  }

  const handleCreate = async ({
    name,
    menuTemplateKey,
  }: {
    name: string
    menuTemplateKey: MenuTemplateKey
  }) => {
    if (!name.trim()) {
      toast({ title: 'Digite o nome da categoria', variant: 'destructive' })
      return
    }
    setCreateLoading(true)
    try {
      const res = await fetch('/api/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          menuTemplateKey,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao criar categoria')
      const created = data?.category
      toast({ title: 'Categoria criada' })
      setCreateOpen(false)
      onCategoriesChange()
      if (created?.id) {
        onSelect(created.id)
        const starterCatalog =
          created?.name && typeof created.name === 'string'
            ? getStarterCatalogForCategoryName(created.name)
            : null
        if (starterCatalog) {
          setStarterTarget({ id: created.id, name: created.name, catalog: starterCatalog })
        }
      }
      router.refresh()
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Erro ao criar',
        variant: 'destructive',
      })
    } finally {
      setCreateLoading(false)
    }
  }

  const toggleCategoryActive = async (category: MenuEditorCategoryMeta, isActive: boolean) => {
    try {
      const res = await fetch(`/api/categories/${category.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: category.name,
          description: category.description ?? '',
          order: category.order,
          isActive,
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Erro ao atualizar')
      }
      setOrdered((prev) => prev.map((c) => (c.id === category.id ? { ...c, isActive } : c)))
      onCategoriesChange()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro',
        variant: 'destructive',
      })
    }
  }

  const handleRenameSubmit = async () => {
    if (!renameTarget || !renameValue.trim()) return
    setRenameSaving(true)
    try {
      const res = await fetch(`/api/categories/${renameTarget.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: renameValue.trim(),
          description: renameTarget.description ?? '',
          order: renameTarget.order,
          isActive: renameTarget.isActive,
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Erro ao renomear')
      }
      setOrdered((prev) =>
        prev.map((c) => (c.id === renameTarget.id ? { ...c, name: renameValue.trim() } : c))
      )
      toast({ title: 'Categoria renomeada' })
      setRenameTarget(null)
      onCategoriesChange()
      router.refresh()
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro ao renomear', variant: 'destructive' })
    } finally {
      setRenameSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleteLoading(true)
    try {
      const res = await fetch(`/api/categories/${deleteTarget.id}`, { method: 'DELETE' })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Erro ao excluir')
      }
      setOrdered((prev) => prev.filter((c) => c.id !== deleteTarget.id))
      toast({ title: 'Categoria e produtos excluídos' })
      setDeleteTarget(null)
      onCategoriesChange()
      router.refresh()
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro ao excluir', variant: 'destructive' })
    } finally {
      setDeleteLoading(false)
    }
  }

  return (
    <aside className={menuEditorCategoriesColumn}>
      <div className={menuEditorCategoriesHeader}>
        <h2 className="text-base font-bold text-gray-900 dark:text-white">Categorias</h2>
        <Button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="h-9 shrink-0 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
        >
          <Plus className="mr-1 h-3.5 w-3.5" />
          Nova categoria
        </Button>
      </div>
      {reorderSaving ? (
        <p className="shrink-0 bg-white px-4 py-1 text-xs text-gray-500 dark:bg-gray-800">Salvando ordem…</p>
      ) : null}

      <div className={menuEditorCategoriesList}>
        {ordered.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-500">
            Nenhuma categoria. Use + Nova categoria no topo.
          </p>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={ordered.map((c) => c.id)} strategy={verticalListSortingStrategy}>
              <div className={menuEditorCardList}>
                {ordered.map((cat) => (
                  <SortableCategoryItem
                    key={cat.id}
                    category={cat}
                    selected={selectedId === cat.id}
                    onSelect={() => onSelect(cat.id)}
                    onToggleActive={(next) => void toggleCategoryActive(cat, next)}
                    onRename={() => {
                      setRenameTarget(cat)
                      setRenameValue(cat.name)
                    }}
                    onDelete={() => setDeleteTarget(cat)}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>

      {starterTarget ? (
        <CategoryStarterModal
          open
          categoryId={starterTarget.id}
          categoryName={starterTarget.name}
          title="Lista pronta"
          items={starterTarget.catalog}
          onClose={() => setStarterTarget(null)}
          onSuccess={() => {
            onCategoriesChange()
            router.refresh()
          }}
        />
      ) : null}

      <MenuEditorNewCategoryModal
        open={createOpen}
        loading={createLoading}
        onClose={() => setCreateOpen(false)}
        onSubmit={handleCreate}
      />

      {/* Modal de Renomear */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl dark:bg-gray-800">
            <h3 className="mb-4 text-base font-bold text-gray-900 dark:text-white">
              Renomear categoria
            </h3>
            <input
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleRenameSubmit()
                if (e.key === 'Escape') setRenameTarget(null)
              }}
              autoFocus
              className="mb-4 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-blue-600 focus:outline-none dark:border-gray-600 dark:bg-gray-700 dark:text-white"
            />
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setRenameTarget(null)}
                disabled={renameSaving}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white"
                onClick={() => void handleRenameSubmit()}
                disabled={renameSaving || !renameValue.trim()}
              >
                {renameSaving ? 'Salvando…' : 'Salvar'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmação de Exclusão */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl dark:bg-gray-800">
            <h3 className="mb-2 text-base font-bold text-gray-900 dark:text-white">
              Excluir categoria?
            </h3>
            <p className="mb-5 text-sm text-gray-500 dark:text-gray-400">
              A categoria <strong className="text-gray-700 dark:text-gray-200">{deleteTarget.name}</strong> e todos os seus produtos serão excluídos permanentemente.
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setDeleteTarget(null)}
                disabled={deleteLoading}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white"
                onClick={() => void handleDelete()}
                disabled={deleteLoading}
              >
                {deleteLoading ? 'Excluindo…' : 'Excluir'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </aside>
  )
}
