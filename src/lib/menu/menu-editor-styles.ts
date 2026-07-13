import { cn } from '@/lib/utils'

/** Fundo da área (cinza claro / escuro no dark mode) */
export const menuEditorPage = 'w-full min-w-0'

export const menuEditorPageInner = cn(
  'rounded-xl border p-4',
  'border-gray-200/80 bg-[#f0f0f0]',
  'dark:border-gray-700 dark:bg-gray-950',
  'max-lg:rounded-none max-lg:border-0 max-lg:bg-transparent max-lg:p-0 dark:max-lg:bg-transparent'
)

/**
 * Desktop: 2 colunas lado a lado (inalterado).
 * Mobile (max-lg): coluna com categorias compactas no topo.
 */
export const menuEditorColumns = cn(
  'flex w-full min-w-0 flex-row items-stretch gap-4',
  'h-[calc(100vh-11rem)] min-h-[560px] max-h-[calc(100vh-8rem)]',
  'max-lg:h-[calc(100dvh-4rem)] max-lg:min-h-[calc(100dvh-4rem)] max-lg:max-h-none max-lg:flex-col max-lg:gap-0'
)

/** Card esquerdo — Categorias (~300px no desktop); oculto no mobile (seletor no painel). */
export const menuEditorCategoriesColumn = cn(
  'flex h-full w-[300px] shrink-0 flex-col overflow-hidden rounded-xl border shadow-sm',
  'border-gray-200 bg-white',
  'dark:border-gray-700 dark:bg-gray-800',
  'max-lg:hidden'
)

/** Card direito — Produtos (ocupa o resto) */
export const menuEditorProductsColumn = cn(
  'flex h-full min-w-0 flex-1 flex-col overflow-hidden rounded-xl border shadow-sm',
  'border-gray-200 bg-white',
  'dark:border-gray-700 dark:bg-gray-800',
  'max-lg:min-h-0 max-lg:w-full max-lg:flex-1 max-lg:rounded-none max-lg:border-0 max-lg:shadow-none'
)

export const menuEditorCategoriesHeader = cn(
  'flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3',
  'border-gray-100 bg-white dark:border-gray-700 dark:bg-gray-800'
)

export const menuEditorCategoriesList = cn(
  'min-h-0 flex-1 overflow-y-auto px-3 py-3',
  'bg-white dark:bg-gray-800'
)

export const menuEditorCardList = 'menu-editor-category-list flex flex-col gap-3'

export function menuEditorCategoryCard(selected: boolean) {
  return cn(
    'flex min-h-[52px] items-center gap-2 rounded-lg border px-2.5 py-2.5 transition-all',
    'bg-white dark:bg-gray-800/80',
    selected
      ? 'border-blue-600 ring-1 ring-blue-600/30'
      : 'border-gray-200 hover:border-gray-300 dark:border-gray-600 dark:hover:border-gray-500'
  )
}

export function menuEditorProductCard() {
  return cn(
    'flex min-h-[72px] items-center gap-3 rounded-lg border px-3 py-3 transition-shadow',
    'border-gray-200 bg-white hover:shadow-sm',
    'dark:border-gray-600 dark:bg-gray-800/80 dark:hover:shadow-md',
    'max-lg:min-h-[88px] max-lg:gap-2 max-lg:rounded-xl max-lg:border-gray-100 max-lg:px-2 max-lg:py-2.5',
    'max-lg:shadow-sm dark:max-lg:border-gray-600 dark:max-lg:bg-gray-800/90'
  )
}

/** Espaçamento dos cards no mobile (flex herdado do card). */
export const menuEditorProductCardMobileLayout = 'max-lg:gap-2'

/** Abas principais do card direito (Produtos, Complementos…) */
export const menuEditorMainTabsRow = cn(
  'flex shrink-0 gap-6 border-b px-5',
  'border-gray-100 bg-white dark:border-gray-700 dark:bg-gray-800',
  'max-lg:gap-4 max-lg:overflow-x-auto max-lg:px-3 scrollbar-none'
)

export const menuEditorMainTabActive = cn(
  'border-b-2 border-blue-600 py-3 text-sm font-semibold text-blue-600',
  'dark:border-blue-500 dark:text-blue-400'
)

export const menuEditorMainTabInactive = cn(
  'border-b-2 border-transparent py-3 text-sm font-medium text-gray-500 hover:text-gray-800',
  'dark:text-gray-400 dark:hover:text-gray-200'
)

export const menuEditorToolbar = cn(
  'flex shrink-0 flex-wrap items-center gap-3 border-b px-5 py-3',
  'border-gray-100 bg-white dark:border-gray-700 dark:bg-gray-800',
  'max-lg:hidden'
)

export const menuEditorCategoryBlock = cn(
  'shrink-0 border-b px-5 py-3',
  'border-gray-100 bg-white dark:border-gray-700 dark:bg-gray-800',
  'max-lg:px-3 max-lg:py-2.5'
)

/** Cabeçalho da categoria no mobile (nome + busca de sabor). */
export const menuEditorCategoryMobileHeader = cn(
  'flex flex-col gap-2 border-b border-gray-100 bg-white px-3 py-2.5 lg:hidden',
  'dark:border-gray-700 dark:bg-gray-800'
)

export const menuEditorPanelHeader = cn(
  'shrink-0 border-b px-5 pb-0 pt-2',
  'border-gray-100 bg-white dark:border-gray-700 dark:bg-gray-800'
)

export const menuEditorContent = cn(
  'min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-5 py-4',
  'bg-[#fafafa] dark:bg-gray-900/40',
  'max-lg:px-3 max-lg:py-3'
)

/** Espaço no rodapé para barra fixa de pizza (somente mobile). */
export const menuEditorContentPizzaMobilePad =
  'max-lg:pb-[calc(3.25rem+env(safe-area-inset-bottom,0px))]'

export const menuEditorSearchInput = cn(
  'h-10 w-full rounded-lg border px-3 pl-9 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20',
  'border-gray-200 bg-white text-gray-900 placeholder:text-gray-400',
  'dark:border-gray-600 dark:bg-gray-800 dark:text-white dark:placeholder:text-gray-500'
)

export const menuEditorTabActive = cn(
  'border-b-2 border-gray-900 pb-2 text-sm font-semibold',
  'text-gray-900 dark:border-gray-100 dark:text-white'
)

export const menuEditorTabInactive = cn(
  'border-b-2 border-transparent pb-2 text-sm font-medium',
  'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
)

/** Abas de pizza — inline desktop */
export const menuEditorPizzaTabActive = cn(
  'font-semibold text-gray-900 dark:text-white',
  'border-b-2 border-gray-900 dark:border-gray-100'
)

export const menuEditorPizzaTabInactive = cn(
  'font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200',
  'border-b-2 border-transparent'
)
