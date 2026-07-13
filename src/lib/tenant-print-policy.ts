/** Preferências de impressão do tenant (cozinha / pedido manual). */

import { isTenantKitchenPanelEnabled } from '@/lib/tenant/kitchen-panel'

export type TenantPrintPrefsInput = {
  businessType?: string | null
  kitchenEnabled?: boolean | null
  kitchenMode?: string | null
  printOnKitchen?: boolean | null
  /** Imprimir ao receber pedido (análise / confirmado). */
  printOnConfirm?: boolean | null
  printAssistantEnabled?: boolean | null
  printChannel?: 'computer' | 'mobile' | null
  printDevices?: unknown
  thermalPrinterEnabled?: boolean | null
  thermalPrinterIP?: string | null
  /** 58 ou 80 (mm) */
  thermalPaperWidth?: number | null
  kitchenThermalPrinterEnabled?: boolean | null
  kitchenThermalPrinterIP?: string | null
}

/** Impressão automática quando o pedido chega (antes de ir para produção). */
export function shouldPrintOnNewOrder(prefs: TenantPrintPrefsInput): boolean {
  return prefs.printOnConfirm === true
}

export function isKitchenPanelActiveForPrint(prefs: TenantPrintPrefsInput): boolean {
  return isTenantKitchenPanelEnabled({
    businessType: prefs.businessType,
    kitchenEnabled: prefs.kitchenEnabled,
  })
}

export function shouldAutoPrintOnSendToProduction(prefs: TenantPrintPrefsInput): boolean {
  const mode = (prefs.kitchenMode ?? 'dashboard').toLowerCase()
  if (mode !== 'print' && mode !== 'both') return false
  return prefs.printOnKitchen === true
}

/** Dispara impressão no navegador ao enviar pedido para produção (PREPARING). */
export function shouldTriggerPrintOnSendToProduction(prefs: TenantPrintPrefsInput): boolean {
  if (prefs.printOnKitchen === true) return true
  const mode = (prefs.kitchenMode ?? 'dashboard').toLowerCase()
  if (mode === 'print' || mode === 'both') {
    return shouldAutoPrintOnSendToProduction(prefs)
  }
  return false
}

/** Imprime cupom completo no caixa + cupom de cozinha em IPs distintos. */
export function shouldDualPrintOnSendToProduction(prefs: TenantPrintPrefsInput): boolean {
  if (!isKitchenPanelActiveForPrint(prefs)) return false
  return (
    prefs.kitchenThermalPrinterEnabled === true &&
    Boolean(String(prefs.kitchenThermalPrinterIP ?? '').trim())
  )
}

export type ProductionPrintTarget = 'merchant' | 'both'

export function getProductionPrintTarget(prefs: TenantPrintPrefsInput): ProductionPrintTarget | null {
  if (!shouldTriggerPrintOnSendToProduction(prefs)) return null
  if (shouldDualPrintOnSendToProduction(prefs)) return 'both'
  return 'merchant'
}

export function shouldAutoPrintOnManualOrderCreate(prefs: TenantPrintPrefsInput): boolean {
  const mode = (prefs.kitchenMode ?? 'dashboard').toLowerCase()
  if (mode !== 'print' && mode !== 'both') return false
  return prefs.printOnConfirm === true
}
