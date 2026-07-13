'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { MenuEditorCategorySidebar } from '@/components/tenant/menu-editor/MenuEditorCategorySidebar'
import { MenuEditorRightPanel } from '@/components/tenant/menu-editor/MenuEditorRightPanel'
import { MenuEditorNewCategoryModal } from '@/components/tenant/menu-editor/MenuEditorNewCategoryModal'
import { CategoryStarterModal } from '@/components/tenant/CategoryStarterModal'
import type { MenuEditorMainTab } from '@/components/tenant/menu-editor/MenuEditorMainTabs'
import type { MenuEditorCategoryMeta } from '@/lib/menu/menu-editor-tabs'
import type { MenuTemplateKey } from '@/lib/menu/menu-templates'
import { getStarterCatalogForCategoryName } from '@/lib/catalog/starter-catalogs'
import { toast } from '@/hooks/useToast'
import {
  menuEditorColumns,
  menuEditorPage,
  menuEditorPageInner,
  menuEditorProductsColumn,
} from '@/lib/menu/menu-editor-styles'

type Props = {
  initialCategories: MenuEditorCategoryMeta[]
}

export function MenuEditorClient({ initialCategories }: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const categoryFromUrl = searchParams.get('category')
  const tabFromUrl = searchParams.get('tab')

  const [categories, setCategories] = useState(initialCategories)
  const [createOpen, setCreateOpen] = useState(false)
  const [createLoading, setCreateLoading] = useState(false)
  const [starterTarget, setStarterTarget] = useState<{
    id: string
    name: string
    catalog: ReturnType<typeof getStarterCatalogForCategoryName>
  } | null>(null)
  const [mainTab, setMainTab] = useState<MenuEditorMainTab>(() => {
    if (
      tabFromUrl === 'complementos' ||
      tabFromUrl === 'estoque' ||
      tabFromUrl === 'produtos' ||
      tabFromUrl === 'festa'
    ) {
      return tabFromUrl
    }
    return 'produtos'
  })

  useEffect(() => {
    setCategories(initialCategories)
  }, [initialCategories])

  const selectedId = useMemo(() => {
    if (categoryFromUrl && categories.some((c) => c.id === categoryFromUrl)) {
      return categoryFromUrl
    }
    if (categories.length > 0 && !categoryFromUrl) {
      return categories[0].id
    }
    return categoryFromUrl
  }, [categoryFromUrl, categories])

  const selectCategory = useCallback(
    (id: string) => {
      const params = new URLSearchParams(searchParams.toString())
      params.set('category', id)
      params.set('tab', 'produtos')
      setMainTab('produtos')
      router.replace(`/menu/editor?${params.toString()}`, { scroll: false })
    },
    [router, searchParams]
  )

  const setMainTabAndUrl = useCallback(
    (tab: MenuEditorMainTab) => {
      setMainTab(tab)
      const params = new URLSearchParams(searchParams.toString())
      params.set('tab', tab)
      router.replace(`/menu/editor?${params.toString()}`, { scroll: false })
    },
    [router, searchParams]
  )

  useEffect(() => {
    if (
      tabFromUrl === 'complementos' ||
      tabFromUrl === 'estoque' ||
      tabFromUrl === 'produtos' ||
      tabFromUrl === 'festa'
    ) {
      setMainTab(tabFromUrl)
    }
  }, [tabFromUrl])

  const refresh = useCallback(() => {
    router.refresh()
  }, [router])

  useEffect(() => {
    if (!categoryFromUrl && categories.length > 0) {
      const params = new URLSearchParams(searchParams.toString())
      params.set('category', categories[0].id)
      router.replace(`/menu/editor?${params.toString()}`, { scroll: false })
    }
  }, [categoryFromUrl, categories, router, searchParams])

  const handleCreateCategory = async ({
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
        body: JSON.stringify({ name: name.trim(), menuTemplateKey }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao criar categoria')
      const created = data?.category
      toast({ title: 'Categoria criada' })
      setCreateOpen(false)
      refresh()
      if (created?.id) {
        selectCategory(created.id)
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

  return (
    <div className={menuEditorPage}>
      <div className={menuEditorPageInner}>
        <div className={menuEditorColumns}>
          <MenuEditorCategorySidebar
            categories={categories}
            selectedId={selectedId}
            onSelect={selectCategory}
            onCategoriesChange={refresh}
          />
          <div className={menuEditorProductsColumn}>
            <MenuEditorRightPanel
              mainTab={mainTab}
              onMainTabChange={setMainTabAndUrl}
              categoryId={selectedId}
              categories={categories}
              onCategoryUpdated={refresh}
              onSelectCategory={selectCategory}
              onNewCategory={() => setCreateOpen(true)}
            />
          </div>
        </div>
      </div>

      <MenuEditorNewCategoryModal
        open={createOpen}
        loading={createLoading}
        onClose={() => setCreateOpen(false)}
        onSubmit={handleCreateCategory}
      />

      {starterTarget?.catalog ? (
        <CategoryStarterModal
          open
          categoryId={starterTarget.id}
          categoryName={starterTarget.name}
          title="Lista pronta"
          items={starterTarget.catalog}
          onClose={() => setStarterTarget(null)}
          onSuccess={() => {
            refresh()
            router.refresh()
          }}
        />
      ) : null}
    </div>
  )
}
