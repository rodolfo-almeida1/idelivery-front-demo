'use client'

import { useState } from 'react'
import { MenuEditorIngredientsPane } from './MenuEditorIngredientsPane'
import { MenuEditorProductStockPane } from './MenuEditorProductStockPane'
import { cn } from '@/lib/utils'

type StockSubTab = 'produtos' | 'insumos'

export function MenuEditorStockPane() {
  const [subTab, setSubTab] = useState<StockSubTab>('produtos')

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex shrink-0 gap-1 border-b border-gray-100 bg-white px-5 py-2 dark:border-gray-700 dark:bg-gray-800">
        {(
          [
            { id: 'produtos' as StockSubTab, label: 'Produtos' },
            { id: 'insumos' as StockSubTab, label: 'Insumos' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={cn(
              'rounded-full px-4 py-1.5 text-sm font-medium transition-colors',
              subTab === tab.id
                ? 'bg-blue-600 text-white'
                : 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {subTab === 'produtos' ? <MenuEditorProductStockPane /> : <MenuEditorIngredientsPane />}
    </div>
  )
}
