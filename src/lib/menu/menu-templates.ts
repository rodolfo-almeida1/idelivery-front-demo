/**
 * Modelos de cardápio reutilizáveis (Fase 1–2).
 * Produtos existentes não são alterados até o lojista aplicar o modelo na categoria.
 */

export type MenuTemplateKey =
  | 'simple'
  | 'addons'
  | 'burger'
  | 'pizza_single'
  | 'pizza_multi_2'
  | 'pizza_multi_3'

export type TemplateSelectionType = 'CHECKBOX' | 'RADIO' | 'QUANTITY'

/** Formato salvo em Category.defaultOptionGroups e Product.buildYourOwnCustomGroups */
export type StoredOptionGroup = {
  key: string
  name: string
  selectionType?: TemplateSelectionType
  minRequired?: number | null
  maxAllowed?: number | null
  maxIncluded?: number | null
  includedCount?: number | null
  allowExtra?: boolean
  maxExtraCount?: number | null
  extraUnitPrice?: number | null
  pricePerExtra?: number | null
  autoAdvance?: boolean
  showPriceOnlyAfterIncluded?: boolean
  order?: number
  /** Sugestões de itens ao aplicar o modelo (o lojista edita depois) */
  placeholderItems?: string[]
  /** Tamanhos de pizza (aba Tamanhos do editor) */
  pizzaSizeItems?: import('@/lib/menu/pizza-size-config').PizzaSizeRow[]
  /** Bordas, massas etc. (abas do editor pizza) */
  pizzaOptionItems?: import('@/lib/menu/pizza-option-config').PizzaOptionRow[]
  pricingMode?: import('@/lib/menu/complement-pricing').ComplementPricingMode
  priceTiers?: import('@/lib/menu/complement-pricing').ComplementPriceTier[]
  libraryGroupId?: string
}

export type MenuTemplate = {
  key: MenuTemplateKey
  label: string
  shortLabel: string
  description: string
  icon: string
  productMode: 'simple' | 'options'
  categoryPizza?: {
    pizzaMultiFlavorEnabled: boolean
    pizzaMultiFlavorMaxSlots: 2 | 3
    pizzaMultiFlavorPricingMode: 'HIGHEST' | 'AVERAGE'
    pizzaMultiFlavorRestrictToSameCategory?: boolean
  }
  defaultGroups?: StoredOptionGroup[]
  /** Variantes sugeridas ao cadastrar sabores (ex.: tamanhos de pizza) */
  suggestedSizeVariants?: string[]
}

export const MENU_TEMPLATES: MenuTemplate[] = [
  {
    key: 'simple',
    label: 'Itens simples',
    shortLabel: 'Simples',
    description: 'Produtos com preço fixo, sem etapas (bebidas, porções).',
    icon: '📦',
    productMode: 'simple',
  },
  {
    key: 'addons',
    label: 'Com adicionais',
    shortLabel: 'Adicionais',
    description: 'Preço base + etapa opcional de complementos.',
    icon: '➕',
    productMode: 'options',
    defaultGroups: [
      {
        key: 'adicionais',
        name: 'Adicionais',
        selectionType: 'CHECKBOX',
        minRequired: 0,
        maxAllowed: null,
        includedCount: 0,
        order: 0,
        placeholderItems: ['Extra 1', 'Extra 2'],
      },
    ],
  },
  {
    key: 'burger',
    label: 'Montável (burger, açaí…)',
    shortLabel: 'Montável',
    description: 'Etapas: ponto/preparo, adicionais e molhos.',
    icon: '🍔',
    productMode: 'options',
    defaultGroups: [
      {
        key: 'preparo',
        name: 'Como prefere?',
        selectionType: 'RADIO',
        minRequired: 1,
        maxAllowed: 1,
        includedCount: 1,
        autoAdvance: true,
        order: 0,
        placeholderItems: ['Padrão', 'Bem passado'],
      },
      {
        key: 'adicionais',
        name: 'Adicionais',
        selectionType: 'CHECKBOX',
        minRequired: 0,
        maxAllowed: null,
        includedCount: 0,
        order: 1,
        placeholderItems: ['Bacon', 'Queijo extra', 'Ovo'],
      },
      {
        key: 'molhos',
        name: 'Molhos',
        selectionType: 'CHECKBOX',
        minRequired: 0,
        maxAllowed: 3,
        includedCount: 0,
        order: 2,
        placeholderItems: ['Maionese', 'Ketchup', 'Barbecue'],
      },
    ],
  },
  {
    key: 'pizza_single',
    label: 'Pizza 1 sabor',
    shortLabel: 'Pizza 1',
    description: 'Um sabor por pizza; cadastre cada sabor como produto com tamanhos.',
    icon: '🍕',
    productMode: 'simple',
    categoryPizza: {
      pizzaMultiFlavorEnabled: false,
      pizzaMultiFlavorMaxSlots: 2,
      pizzaMultiFlavorPricingMode: 'HIGHEST',
    },
    suggestedSizeVariants: ['Pequena', 'Média', 'Grande', 'Família'],
    defaultGroups: [
      {
        key: 'borda',
        name: 'Bordas recheadas',
        selectionType: 'CHECKBOX',
        minRequired: 0,
        maxAllowed: 1,
        includedCount: 0,
        order: 0,
        placeholderItems: ['Catupiry', 'Cheddar', 'Chocolate'],
      },
    ],
  },
  {
    key: 'pizza_multi_2',
    label: 'Pizza 2 sabores',
    shortLabel: 'Pizza ½½',
    description: 'Meio a meio; preço pelo maior valor entre os sabores.',
    icon: '🍕',
    productMode: 'simple',
    categoryPizza: {
      pizzaMultiFlavorEnabled: true,
      pizzaMultiFlavorMaxSlots: 2,
      pizzaMultiFlavorPricingMode: 'HIGHEST',
    },
    suggestedSizeVariants: ['Pequena', 'Média', 'Grande', 'Família'],
    defaultGroups: [
      {
        key: 'borda',
        name: 'Bordas recheadas',
        selectionType: 'CHECKBOX',
        minRequired: 0,
        maxAllowed: 1,
        includedCount: 0,
        order: 0,
        placeholderItems: ['Catupiry', 'Cheddar'],
      },
    ],
  },
  {
    key: 'pizza_multi_3',
    label: 'Pizza 3 sabores',
    shortLabel: 'Pizza ⅓',
    description: 'Até 3 sabores; preço pelo maior valor (ou média na categoria).',
    icon: '🍕',
    productMode: 'simple',
    categoryPizza: {
      pizzaMultiFlavorEnabled: true,
      pizzaMultiFlavorMaxSlots: 3,
      pizzaMultiFlavorPricingMode: 'HIGHEST',
    },
    suggestedSizeVariants: ['Pequena', 'Média', 'Grande', 'Família'],
    defaultGroups: [
      {
        key: 'borda',
        name: 'Bordas recheadas',
        selectionType: 'CHECKBOX',
        minRequired: 0,
        maxAllowed: 1,
        includedCount: 0,
        order: 0,
        placeholderItems: ['Catupiry', 'Cheddar'],
      },
    ],
  },
]

export function getMenuTemplate(key: string | null | undefined): MenuTemplate | null {
  if (!key) return null
  return MENU_TEMPLATES.find((t) => t.key === key) ?? null
}

export function inferMenuTemplateFromCategory(category: {
  name?: string | null
  pizzaMultiFlavorEnabled?: boolean
  pizzaMultiFlavorMaxSlots?: number | null
  menuTemplateKey?: string | null
}): MenuTemplateKey | null {
  if (category.menuTemplateKey) {
    const t = getMenuTemplate(category.menuTemplateKey)
    if (t) return t.key
  }
  if (category.pizzaMultiFlavorEnabled) {
    const slots = category.pizzaMultiFlavorMaxSlots === 3 ? 3 : 2
    return slots >= 3 ? 'pizza_multi_3' : 'pizza_multi_2'
  }
  const n = (category.name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (/pizza/.test(n)) return 'pizza_single'
  if (/burger|hamburg|lanche/.test(n)) return 'burger'
  return null
}

/** Aplica configuração de pizza da categoria a partir do modelo */
export function categoryPizzaFieldsFromTemplate(template: MenuTemplate) {
  if (!template.categoryPizza) return {}
  return {
    pizzaMultiFlavorEnabled: template.categoryPizza.pizzaMultiFlavorEnabled,
    pizzaMultiFlavorMaxSlots: template.categoryPizza.pizzaMultiFlavorMaxSlots,
    pizzaMultiFlavorPricingMode: template.categoryPizza.pizzaMultiFlavorPricingMode,
    pizzaMultiFlavorRestrictToSameCategory:
      template.categoryPizza.pizzaMultiFlavorRestrictToSameCategory ?? false,
  }
}

export function cloneDefaultGroups(template: MenuTemplate): StoredOptionGroup[] {
  if (!template.defaultGroups?.length) return []
  return template.defaultGroups.map((g, idx) => ({
    ...g,
    order: g.order ?? idx,
  }))
}

/** Converte etapas salvas (categoria/produto) para o editor visual do compositor */
export function storedGroupsToComposerDraft(
  stored: StoredOptionGroup[]
): Array<{
  key: string
  name: string
  selectionType: TemplateSelectionType
  minRequired: string
  maxAllowed: string
  includedCount: string
  allowExtra: boolean
  maxExtraCount: string
  extraUnitPrice: string
  autoAdvance: boolean
  showPriceOnlyAfterIncluded: boolean
  items: Array<{ name: string; price: string }>
}> {
  return stored.map((g, idx) => ({
    key: g.key || `etapa-${idx + 1}`,
    name: g.name || `Etapa ${idx + 1}`,
    selectionType: g.selectionType === 'RADIO' || g.selectionType === 'QUANTITY' ? g.selectionType : 'CHECKBOX',
    minRequired: g.minRequired != null ? String(g.minRequired) : '',
    maxAllowed: g.maxAllowed != null ? String(g.maxAllowed) : '',
    includedCount:
      g.includedCount != null
        ? String(g.includedCount)
        : g.maxIncluded != null
          ? String(g.maxIncluded)
          : '',
    allowExtra: Boolean(g.allowExtra),
    maxExtraCount: g.maxExtraCount != null ? String(g.maxExtraCount) : '',
    extraUnitPrice:
      g.extraUnitPrice != null
        ? String(g.extraUnitPrice)
        : g.pricePerExtra != null
          ? String(g.pricePerExtra)
          : '',
    autoAdvance: Boolean(g.autoAdvance),
    showPriceOnlyAfterIncluded: Boolean(g.showPriceOnlyAfterIncluded),
    items: (g.placeholderItems || []).map((name) => ({ name, price: '' })),
  }))
}
