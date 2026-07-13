'use client'

import { MenuEditorMainTabs, type MenuEditorMainTab } from './MenuEditorMainTabs'
import { MenuEditorCategoryPanel } from './MenuEditorCategoryPanel'
import { MenuEditorComplementsPane } from './MenuEditorComplementsPane'
import { MenuEditorBulkPricingPanel } from './MenuEditorBulkPricingPanel'
import { MenuEditorStockPane } from './MenuEditorStockPane'
import { useTenantBusinessType } from '@/hooks/useTenantBusinessType'
import type { MenuEditorCategoryMeta } from '@/lib/menu/menu-editor-tabs'

type Props = {
  mainTab: MenuEditorMainTab
  onMainTabChange: (tab: MenuEditorMainTab) => void
  categoryId: string | null
  categories: MenuEditorCategoryMeta[]
  onCategoryUpdated: () => void
  onSelectCategory: (id: string) => void
  onNewCategory: () => void
}

export function MenuEditorRightPanel({
  mainTab,
  onMainTabChange,
  categoryId,
  categories,
  onCategoryUpdated,
  onSelectCategory,
  onNewCategory,
}: Props) {
  const { isSalgateria } = useTenantBusinessType()

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      <MenuEditorMainTabs active={mainTab} onChange={onMainTabChange} isSalgateria={isSalgateria} />

      {mainTab === 'produtos' ? (
        <MenuEditorCategoryPanel
          categoryId={categoryId}
          categories={categories}
          onCategoryUpdated={onCategoryUpdated}
          onSelectCategory={onSelectCategory}
          onNewCategory={onNewCategory}
        />
      ) : null}

      {mainTab === 'festa' && isSalgateria ? (
        <MenuEditorBulkPricingPanel />
      ) : null}

      {mainTab === 'complementos' ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <MenuEditorComplementsPane />
        </div>
      ) : null}

      {mainTab === 'estoque' ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <MenuEditorStockPane />
        </div>
      ) : null}

      {mainTab === 'banners' ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
          <p className="text-lg font-semibold text-gray-900 dark:text-white">Banners promocionais</p>
          <p className="mt-2 max-w-md text-sm text-gray-500">Em breve nesta versão do editor.</p>
        </div>
      ) : null}
    </div>
  )
}
