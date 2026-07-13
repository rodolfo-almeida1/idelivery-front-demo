'use client'

import {
  menuEditorMainTabActive,
  menuEditorMainTabInactive,
  menuEditorMainTabsRow,
} from '@/lib/menu/menu-editor-styles'
import { cn } from '@/lib/utils'

export type MenuEditorMainTab = 'produtos' | 'festa' | 'complementos' | 'banners' | 'estoque'

type Props = {
  active: MenuEditorMainTab
  onChange: (tab: MenuEditorMainTab) => void
  isSalgateria?: boolean
}

const BASE_TABS: { id: MenuEditorMainTab; label: string; disabled?: boolean }[] = [
  { id: 'produtos', label: 'Produtos' },
  { id: 'complementos', label: 'Complementos' },
  { id: 'banners', label: 'Banners', disabled: true },
  { id: 'estoque', label: 'Estoque' },
]

export function MenuEditorMainTabs({ active, onChange, isSalgateria }: Props) {
  const tabs = isSalgateria
    ? [
        BASE_TABS[0],
        { id: 'festa' as const, label: 'Festa' },
        ...BASE_TABS.slice(1),
      ]
    : BASE_TABS

  return (
    <div className={menuEditorMainTabsRow}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          disabled={tab.disabled}
          onClick={() => !tab.disabled && onChange(tab.id)}
          className={cn(
            active === tab.id ? menuEditorMainTabActive : menuEditorMainTabInactive,
            tab.disabled && 'cursor-not-allowed opacity-50'
          )}
          title={tab.disabled ? 'Em breve' : undefined}
        >
          {tab.label}
          {tab.id === 'banners' ? (
            <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
          ) : null}
        </button>
      ))}
    </div>
  )
}
