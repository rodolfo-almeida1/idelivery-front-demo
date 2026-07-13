import { cn } from '@/lib/utils'

/** Overlay de modal/sheet no app nativo garçom (topo abaixo do relógio via CSS var). */
export function waiterNativeOverlayClass(extra?: string) {
  return cn('waiter-native-overlay', extra)
}

/** Painel do modal no app nativo garçom. */
export function waiterNativePanelClass(extra?: string) {
  return cn('waiter-native-panel', extra)
}

/** Cabeçalho dos modais no app garçom. */
export function waiterNativeModalHeaderClass(extra?: string) {
  return cn(
    'bg-gradient-to-r from-blue-600 to-blue-700 text-white px-4 sm:px-5 py-3 shrink-0',
    extra
  )
}
