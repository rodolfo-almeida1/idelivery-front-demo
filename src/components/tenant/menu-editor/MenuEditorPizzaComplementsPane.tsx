'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { MenuEditorComplementPickerModal } from './MenuEditorComplementPickerModal'
import type { MenuEditorCategoryMeta } from '@/lib/menu/menu-editor-tabs'
import type { MenuComplementLibraryGroup } from '@/lib/menu/menu-complement-library'
import { selectionTypeLabel } from '@/lib/menu/menu-complement-library'
import {
  activePizzaSizeNames,
  parsePizzaSizesFromGroups,
} from '@/lib/menu/pizza-size-config'
import {
  parsePizzaComplementSections,
  sectionTitle,
  type PizzaComplementSection,
} from '@/lib/menu/pizza-complement-assignments'
import { cn } from '@/lib/utils'
import { Loader2, Plus, Trash2 } from 'lucide-react'
import { toast } from '@/hooks/useToast'

type Props = {
  category: MenuEditorCategoryMeta
  productSizes?: string[]
  onSaved?: () => void
}

export function MenuEditorPizzaComplementsPane({ category, productSizes, onSaved }: Props) {
  const [sections, setSections] = useState<PizzaComplementSection[]>([])
  const [library, setLibrary] = useState<MenuComplementLibraryGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerScope, setPickerScope] = useState<PizzaComplementSection['scope']>('ALL')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const sizes = parsePizzaSizesFromGroups(category.defaultOptionGroups, {
        fallbackSizeNames: productSizes,
        category,
      })
      const activeNames = activePizzaSizeNames(sizes)

      const res = await fetch(`/api/menu-editor/pizza-complements?categoryId=${category.id}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar')

      const lib = Array.isArray(data.library) ? data.library : []
      setLibrary(lib)

      const parsed = parsePizzaComplementSections(data.defaultOptionGroups ?? category.defaultOptionGroups, activeNames)
      setSections(parsed)
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao carregar complementos',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [category, productSizes])

  useEffect(() => {
    void load()
  }, [load])

  const persist = async (next: PizzaComplementSection[]) => {
    setSaving(true)
    try {
      const res = await fetch('/api/menu-editor/pizza-complements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ categoryId: category.id, sections: next }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar')
      setSections(next)
      toast({ title: 'Complementos salvos' })
      onSaved?.()
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  const openPicker = (scope: PizzaComplementSection['scope']) => {
    setPickerScope(scope)
    setPickerOpen(true)
  }

  const currentSection = sections.find((s) => s.scope === pickerScope)
  const currentGroupIds = currentSection?.groupIds ?? []

  const handlePickerConfirm = (groupIds: string[]) => {
    const next = sections.map((s) =>
      s.scope === pickerScope ? { ...s, groupIds } : s
    )
    void persist(next)
  }

  const removeGroup = (scope: PizzaComplementSection['scope'], groupId: string) => {
    const next = sections.map((s) =>
      s.scope === scope ? { ...s, groupIds: s.groupIds.filter((id) => id !== groupId) } : s
    )
    void persist(next)
  }

  const libraryById = new Map(library.map((g) => [g.id, g]))

  if (loading) {
    return <ComplementsLoading />
  }

  const hasPerSizeSections = sections.some((s) => s.scope !== 'ALL')

  return (
    <>
      <MenuEditorComplementPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        initialSelectedIds={currentGroupIds}
        onConfirm={handlePickerConfirm}
      />

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-600 dark:bg-gray-800/90">
        <p className="border-b border-gray-100 px-5 py-4 text-sm text-gray-600 dark:border-gray-700 dark:text-gray-400">
          Configure os adicionais que serão exibidos para cada tamanho de pizza.
        </p>

        {!hasPerSizeSections ? (
          <p className="border-b border-amber-100 bg-amber-50/80 px-5 py-3 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
            Cadastre os tamanhos na aba <strong>Tamanhos</strong> para vincular complementos por tamanho específico.
          </p>
        ) : null}

        <ComplementSectionsList
          sections={sections}
          saving={saving}
          libraryById={libraryById}
          onAdd={openPicker}
          onRemove={removeGroup}
        />
      </div>
    </>
  )
}

function ComplementsLoading() {
  return (
    <div className="flex justify-center py-16">
      <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
    </div>
  )
}

function ComplementSectionsList({
  sections,
  saving,
  libraryById,
  onAdd,
  onRemove,
}: {
  sections: PizzaComplementSection[]
  saving: boolean
  libraryById: Map<string, MenuComplementLibraryGroup>
  onAdd: (scope: PizzaComplementSection['scope']) => void
  onRemove: (scope: PizzaComplementSection['scope'], groupId: string) => void
}) {
  return (
    <div className="divide-y divide-gray-100 dark:divide-gray-700">
      {sections.map((section) => (
        <ComplementSectionBlock
          key={section.scope}
          section={section}
          saving={saving}
          libraryById={libraryById}
          onAdd={() => onAdd(section.scope)}
          onRemove={(groupId) => onRemove(section.scope, groupId)}
        />
      ))}
    </div>
  )
}

function ComplementSectionBlock({
  section,
  saving,
  libraryById,
  onAdd,
  onRemove,
}: {
  section: PizzaComplementSection
  saving: boolean
  libraryById: Map<string, MenuComplementLibraryGroup>
  onAdd: () => void
  onRemove: (groupId: string) => void
}) {
  const assigned = section.groupIds
    .map((id) => libraryById.get(id))
    .filter((g): g is MenuComplementLibraryGroup => Boolean(g))

  return (
    <section className="px-5 py-6">
      <h3 className="text-sm font-bold text-gray-900 dark:text-white">{sectionTitle(section.scope)}</h3>

      <Button
        type="button"
        variant="outline"
        disabled={saving}
        onClick={onAdd}
        className={cn(
          'mt-4 h-11 w-full rounded-lg border border-blue-500 bg-white text-sm font-semibold text-blue-600',
          'hover:bg-blue-50 dark:border-blue-500 dark:bg-transparent dark:text-blue-400 dark:hover:bg-blue-950/30'
        )}
      >
        <Plus className="mr-1.5 h-4 w-4" />
        Adicionar complemento
      </Button>

      {assigned.length === 0 ? (
        <p className="mt-6 text-center text-sm text-gray-400 dark:text-gray-500">
          Nenhum complemento adicionado
        </p>
      ) : (
        <ul className="mt-4 space-y-2">
          {assigned.map((group) => (
            <li
              key={group.id}
              className="flex items-center gap-3 rounded-lg border border-gray-200 bg-gray-50/80 px-3 py-2.5 dark:border-gray-600 dark:bg-gray-900/40"
            >
              <ComplementGroupInfo group={group} />
              <button
                type="button"
                disabled={saving}
                onClick={() => onRemove(group.id)}
                className="shrink-0 rounded-md p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                aria-label={`Remover ${group.name}`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function ComplementGroupInfo({ group }: { group: MenuComplementLibraryGroup }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">{group.name}</p>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        {selectionTypeLabel(group.selectionType)}
        {group.items.length > 0 ? ` · ${group.items.length} opção(ões)` : ''}
      </p>
    </div>
  )
}
