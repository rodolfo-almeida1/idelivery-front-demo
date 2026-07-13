'use client'

import { Plus, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { menuEditorSearchInput } from '@/lib/menu/menu-editor-styles'
import type { MenuEditorCategoryMeta } from '@/lib/menu/menu-editor-tabs'
import { cn } from '@/lib/utils'

type Props = {
  categories: MenuEditorCategoryMeta[]
  selectedCategoryId: string | null
  onSelectCategory: (id: string) => void
  onNewCategory: () => void
  onNewItem: () => void
  newItemLabel: string
  search: string
  onSearchChange: (value: string) => void
}

export function MenuEditorMobileProdutosHeader({
  categories,
  selectedCategoryId,
  onSelectCategory,
  onNewCategory,
  onNewItem,
  newItemLabel,
  search,
  onSearchChange,
}: Props) {
  return (
    <div className="shrink-0 border-b border-gray-100 bg-white px-3 py-3 lg:hidden dark:border-gray-700 dark:bg-gray-800">
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Buscar produtos e complementos…"
          className={menuEditorSearchInput}
        />
      </div>

      <select
        disabled
        aria-hidden
        tabIndex={-1}
        className={cn(
          'mb-3 flex h-10 w-full cursor-default rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm text-gray-500',
          'dark:border-gray-600 dark:bg-gray-900/50 dark:text-gray-400'
        )}
      >
        <option>Média dos preços</option>
      </select>

      <div className="flex flex-col gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={onNewCategory}
          className={cn(
            'h-11 w-full rounded-lg border-2 border-blue-600 bg-white text-sm font-semibold text-blue-600',
            'hover:bg-blue-50 dark:border-blue-500 dark:bg-gray-800 dark:text-blue-400 dark:hover:bg-blue-950/40'
          )}
        >
          <Plus className="mr-1.5 h-4 w-4" />
          Nova categoria
        </Button>
        <Button
          type="button"
          onClick={onNewItem}
          className="h-11 w-full rounded-lg bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          <Plus className="mr-1.5 h-4 w-4" />
          {newItemLabel}
        </Button>
      </div>

      <select
        value={selectedCategoryId ?? ''}
        onChange={(e) => {
          if (e.target.value) onSelectCategory(e.target.value)
        }}
        className={cn(
          'mt-3 flex h-11 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm font-medium text-gray-900',
          'focus:outline-none focus:ring-2 focus:ring-blue-600/25',
          'dark:border-gray-600 dark:bg-gray-900 dark:text-white'
        )}
        aria-label="Categoria do cardápio"
      >
        {categories.length === 0 ? (
          <option value="">Nenhuma categoria</option>
        ) : (
          categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))
        )}
      </select>
    </div>
  )
}
