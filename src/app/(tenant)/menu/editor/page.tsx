import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { getEffectiveTenantIdForLayout } from '@/lib/auth/impersonation'
import { getCategoriesByTenant } from '@/server/queries/category'
import { MenuEditorClient } from '@/components/tenant/MenuEditorClient'
import type { MenuEditorCategoryMeta } from '@/lib/menu/menu-editor-tabs'

export default async function MenuEditorPage() {
  const tenantId = await getEffectiveTenantIdForLayout()
  if (!tenantId) {
    redirect('/login')
  }

  const result = await getCategoriesByTenant(tenantId, {
    page: 1,
    limit: 2000,
  })

  const categories: MenuEditorCategoryMeta[] = (result.categories || []).map((c) => ({
    id: c.id,
    name: c.name,
    description: c.description,
    order: c.order,
    isActive: c.isActive,
    menuTemplateKey: c.menuTemplateKey,
    pizzaMultiFlavorEnabled: c.pizzaMultiFlavorEnabled,
    pizzaMultiFlavorMaxSlots: c.pizzaMultiFlavorMaxSlots,
    pizzaMultiFlavorPricingMode: c.pizzaMultiFlavorPricingMode,
    defaultOptionGroups: c.defaultOptionGroups,
    freeDelivery: Boolean(c.freeDelivery),
    salesChannel: c.salesChannel ?? 'BOTH',
    _count: c._count,
  }))

  return (
    <Suspense
      fallback={
        <div className="flex min-h-[400px] items-center justify-center text-gray-500">Carregando editor…</div>
      }
    >
      <MenuEditorClient initialCategories={categories} />
    </Suspense>
  )
}
