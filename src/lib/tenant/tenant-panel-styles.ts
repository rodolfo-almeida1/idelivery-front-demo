import { cn } from '@/lib/utils'

/** Azul principal do painel lojista (alinhado ao Button default). */
export const tenantPanelAccent = {
  activeText: 'text-blue-600 dark:text-blue-400',
  activeBg: 'bg-blue-50 dark:bg-blue-900/25',
  activeBorder: 'border-blue-500 dark:border-blue-400',
  ring: 'focus-visible:ring-blue-500/40',
  switchOn: 'bg-blue-500',
  pillSelected:
    'border-blue-500 bg-blue-50 text-blue-700 shadow-sm shadow-blue-500/10 dark:border-blue-400 dark:bg-blue-950/50 dark:text-blue-300',
  pillIdle:
    'border-gray-200/80 bg-white text-gray-700 hover:border-blue-200 hover:bg-blue-50/50 dark:border-gray-600 dark:bg-gray-800/80 dark:text-gray-300 dark:hover:border-blue-800',
  tabActive: 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400',
  tabIdle:
    'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-800 dark:text-gray-400 dark:hover:border-gray-600 dark:hover:text-gray-200',
  btnPrimary: 'bg-blue-600 text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700 dark:shadow-blue-900/30',
} as const

export const tenantPanelInputClass =
  'rounded-xl border-gray-200/90 bg-white px-3.5 py-2.5 text-sm text-gray-900 shadow-sm transition-all placeholder:text-gray-400 hover:border-gray-300 focus-visible:border-blue-400 focus-visible:ring-2 focus-visible:ring-blue-500/25 focus-visible:ring-offset-0 dark:border-gray-600 dark:bg-gray-800/90 dark:text-gray-100 dark:placeholder:text-gray-500 dark:hover:border-gray-500'

export const tenantPanelInputDisabledClass =
  'rounded-xl border-gray-200/90 bg-gray-50/90 text-gray-600 shadow-sm dark:border-gray-600 dark:bg-gray-800/60 dark:text-gray-400'

/** @deprecated Use tenantPanelInputClass — mantido para imports existentes. */
export const storeAdminInputClass = tenantPanelInputClass

/** @deprecated Use tenantPanelInputDisabledClass */
export const storeAdminInputDisabledClass = tenantPanelInputDisabledClass

export const tenantPanelShellClass =
  'overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-lg shadow-gray-200/40 ring-1 ring-black/[0.02] dark:border-gray-800 dark:bg-gray-900 dark:shadow-none dark:ring-white/5'

export const tenantPanelShellBodyClass = 'min-w-0 p-5 sm:p-7'

export const tenantPanelSectionCardClass =
  'rounded-2xl border border-gray-200/80 bg-gray-50/50 p-5 shadow-sm dark:border-gray-700/80 dark:bg-gray-800/30 sm:p-6'

export const tenantPanelSectionTitleClass = 'text-lg font-semibold tracking-tight text-gray-900 dark:text-white'

export const tenantPanelSectionDescClass = 'mt-1 text-sm text-gray-600 dark:text-gray-400'

export const tenantPanelSettingRowClass =
  'flex items-center justify-between gap-4 rounded-xl border border-gray-200/60 bg-white px-4 py-3.5 shadow-sm transition-colors hover:border-gray-300/80 dark:border-gray-700/80 dark:bg-gray-900/40 dark:hover:border-gray-600'

export function tenantPanelTabLinkClass(active: boolean) {
  return cn(
    'relative shrink-0 border-b-2 px-3 py-3 text-sm font-medium transition-all duration-200 sm:px-4',
    active ? tenantPanelAccent.tabActive : tenantPanelAccent.tabIdle
  )
}

export function tenantPanelPillClass(selected: boolean) {
  return cn(
    'rounded-full border px-4 py-2.5 text-sm font-medium transition-all duration-200',
    selected ? tenantPanelAccent.pillSelected : tenantPanelAccent.pillIdle
  )
}

export function tenantSidebarSubmenuLinkClass(active: boolean, plainSub: boolean) {
  if (plainSub) {
    return cn(
      'relative block py-2 pl-9 pr-3 text-[13px] transition-all duration-200 ease-out',
      active
        ? cn('font-semibold', tenantPanelAccent.activeText)
        : 'text-gray-600 hover:translate-x-0.5 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200'
    )
  }
  return cn(
    'flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-all duration-200',
    active
      ? cn(tenantPanelAccent.activeBg, 'font-medium', tenantPanelAccent.activeText)
      : 'text-gray-600 hover:bg-gray-50 hover:translate-x-0.5 dark:text-gray-400 dark:hover:bg-gray-800/80'
  )
}
