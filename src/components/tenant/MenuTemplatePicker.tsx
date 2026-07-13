'use client'

import { MENU_TEMPLATES, type MenuTemplate, type MenuTemplateKey } from '@/lib/menu/menu-templates'

type Props = {
  value: MenuTemplateKey | null
  onChange: (key: MenuTemplateKey) => void
  compact?: boolean
  filterProductMode?: 'simple' | 'options'
}

export function MenuTemplatePicker({ value, onChange, compact, filterProductMode }: Props) {
  let templates: MenuTemplate[] = MENU_TEMPLATES
  if (filterProductMode) {
    templates = templates.filter((t) => t.productMode === filterProductMode)
  }

  return (
    <div className={compact ? 'grid gap-2 sm:grid-cols-2' : 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3'}>
      {templates.map((t) => {
        const selected = value === t.key
        return (
          <button
            key={t.key}
            type="button"
            onClick={() => onChange(t.key)}
            className={`rounded-xl border-2 p-3 text-left transition-all ${
              selected
                ? 'border-violet-500 bg-violet-50 shadow-md dark:border-violet-500 dark:bg-violet-950/40'
                : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50 dark:border-gray-700 dark:hover:border-gray-600 dark:hover:bg-gray-800/50'
            }`}
          >
            <span className="text-xl leading-none">{t.icon}</span>
            <p className={`mt-2 font-semibold text-gray-900 dark:text-white ${compact ? 'text-sm' : 'text-sm'}`}>
              {compact ? t.shortLabel : t.label}
            </p>
            <p className="mt-1 text-[11px] leading-snug text-gray-600 dark:text-gray-400">{t.description}</p>
          </button>
        )
      })}
    </div>
  )
}
