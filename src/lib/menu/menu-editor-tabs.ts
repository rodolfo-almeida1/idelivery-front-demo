import {
  getMenuTemplate,
  inferMenuTemplateFromCategory,
  type MenuTemplateKey,
} from '@/lib/menu/menu-templates'

export type MenuEditorPaneTab = 'items' | 'model' | 'stages'

export type MenuEditorCategoryMeta = {
  id: string
  name: string
  description?: string | null
  order: number
  isActive: boolean
  menuTemplateKey?: string | null
  pizzaMultiFlavorEnabled?: boolean
  pizzaMultiFlavorMaxSlots?: number | null
  pizzaMultiFlavorPricingMode?: string | null
  defaultOptionGroups?: unknown
  salaoAutoSendKitchen?: boolean
  salaoPrepDestination?: 'NONE' | 'KITCHEN' | 'BAR'
  freeDelivery?: boolean
  salesChannel?: string | null
  _count?: { products: number }
}

export function isPizzaMenuCategory(category: MenuEditorCategoryMeta): boolean {
  const key =
    (category.menuTemplateKey as MenuTemplateKey | null) ||
    inferMenuTemplateFromCategory(category)
  return key === 'pizza_single' || key === 'pizza_multi_2' || key === 'pizza_multi_3'
}

export function getMenuEditorTabs(category: MenuEditorCategoryMeta): {
  id: MenuEditorPaneTab
  label: string
}[] {
  const pizza = isPizzaMenuCategory(category)
  const template = getMenuTemplate(
    (category.menuTemplateKey as MenuTemplateKey) || inferMenuTemplateFromCategory(category)
  )
  const hasStages =
    (Array.isArray(category.defaultOptionGroups) && category.defaultOptionGroups.length > 0) ||
    (template?.defaultGroups?.length ?? 0) > 0

  const tabs: { id: MenuEditorPaneTab; label: string }[] = [
    { id: 'items', label: pizza ? 'Sabores' : 'Produtos' },
    { id: 'model', label: 'Modelo' },
  ]
  if (hasStages) {
    tabs.push({ id: 'stages', label: pizza ? 'Bordas e etapas' : 'Complementos' })
  }
  return tabs
}

export function getNewItemLabel(category: MenuEditorCategoryMeta): string {
  return isPizzaMenuCategory(category) ? 'Novo sabor' : 'Novo produto'
}
