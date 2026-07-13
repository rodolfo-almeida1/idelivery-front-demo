'use client'

import { menuEditorPizzaTabActive, menuEditorPizzaTabInactive } from '@/lib/menu/menu-editor-styles'
import { cn } from '@/lib/utils'

export type MenuEditorPizzaTabId =
  | 'sabores'
  | 'tamanhos'
  | 'bordas'
  | 'massas'
  | 'fotos'
  | 'complementos'

type Tab = { id: MenuEditorPizzaTabId; label: string }

type Props = {
  tabs: Tab[]
  active: MenuEditorPizzaTabId
  onChange: (id: MenuEditorPizzaTabId) => void
  /** Barra fixa no rodapé (mobile). */
  variant?: 'inline' | 'fixed'
  className?: string
}

export function MenuEditorPizzaTabsBar({
  tabs,
  active,
  onChange,
  variant = 'inline',
  className,
}: Props) {
  const isFixed = variant === 'fixed'

  return (
    <nav
      aria-label="Seções da pizza"
      className={cn(
        isFixed &&
          'fixed inset-x-0 bottom-0 z-50 border-t border-gray-200 bg-white shadow-[0_-2px_12px_rgba(0,0,0,0.08)] dark:border-gray-700 dark:bg-gray-900',
        isFixed && 'pb-[max(0.5rem,env(safe-area-inset-bottom))]',
        className
      )}
    >
      <div
        className={cn(
          'flex items-stretch gap-0 overflow-x-auto overscroll-x-contain scrollbar-none',
          isFixed ? 'w-full px-0' : 'border-b border-gray-100 dark:border-gray-700'
        )}
      >
        {tabs.map((tab) => {
          const selected = active === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className={cn(
                'shrink-0 whitespace-nowrap text-center text-sm transition-colors',
                isFixed
                  ? cn(
                      'min-w-[4.25rem] flex-1 px-1 py-2.5 text-xs',
                      selected
                        ? 'border-b-2 border-blue-600 pb-2 font-semibold text-blue-600 dark:border-blue-500 dark:text-blue-400'
                        : 'border-b-2 border-transparent pb-2 font-medium text-gray-500 dark:text-gray-400'
                    )
                  : cn(
                      'px-4 pb-2',
                      selected ? menuEditorPizzaTabActive : menuEditorPizzaTabInactive
                    )
              )}
            >
              {tab.label}
            </button>
          )
        })}
      </div>
    </nav>
  )
}
