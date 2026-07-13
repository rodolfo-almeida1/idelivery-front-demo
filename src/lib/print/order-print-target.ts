import {
  computerPrintDevices,
  defaultDevicePrintTrigger,
  deviceTicketTarget,
  parsePrintDevices,
  type DevicePrintTrigger,
  type PrintDevice,
} from '@/lib/print/printer-devices'
import type { TenantPrintPrefsInput } from '@/lib/tenant-print-policy'
import {
  getProductionPrintTarget,
  shouldAutoPrintOnManualOrderCreate,
  shouldPrintOnNewOrder,
  shouldTriggerPrintOnSendToProduction,
} from '@/lib/tenant-print-policy'

export type OrderPrintEvent = 'on_receive' | 'on_production'

export function tenantPrintDevices(prefs: TenantPrintPrefsInput): PrintDevice[] {
  return parsePrintDevices(prefs.printDevices ?? [])
}

function activePrintDevicesForPrefs(prefs: TenantPrintPrefsInput): PrintDevice[] {
  const devices = tenantPrintDevices(prefs)
  if (prefs.printChannel === 'mobile') {
    const mobile = devices.filter((d) => d.role === 'mobile' && d.enabled !== false)
    if (mobile.length) return mobile
  }
  return computerPrintDevices(devices)
}

export function hasActivePrintDevices(prefs: TenantPrintPrefsInput): boolean {
  return activePrintDevicesForPrefs(prefs).length > 0
}

export function devicesForOrderPrintEvent(
  devices: PrintDevice[],
  event: OrderPrintEvent,
  prefs?: TenantPrintPrefsInput
): PrintDevice[] {
  const active = prefs ? activePrintDevicesForPrefs(prefs) : computerPrintDevices(devices)
  return active.filter((d) => deviceMatchesPrintEvent(d, event))
}

export function deviceMatchesPrintEvent(
  device: PrintDevice,
  event: OrderPrintEvent
): boolean {
  const trigger = device.printTrigger ?? defaultDevicePrintTrigger(device)
  if (trigger === 'both') return true
  return trigger === event
}

/** Alvo de cupom (caixa/cozinha/ambos) para um momento do pedido. */
export function resolveOrderPrintTargetForEvent(
  prefs: TenantPrintPrefsInput,
  event: OrderPrintEvent
): 'merchant' | 'kitchen' | 'both' | null {
  const devices = tenantPrintDevices(prefs)
  const matched = devicesForOrderPrintEvent(devices, event, prefs)

  if (matched.length > 0) {
    const hasMobile = matched.some((d) => d.role === 'mobile')
    if (hasMobile) return 'merchant'
    const hasMerchant = matched.some((d) => deviceTicketTarget(d) === 'merchant')
    const hasKitchen = matched.some((d) => deviceTicketTarget(d) === 'kitchen')
    if (!hasMerchant && !hasKitchen) return null
    if (hasMerchant && hasKitchen) return 'both'
    return hasMerchant ? 'merchant' : 'kitchen'
  }

  if (event === 'on_receive') {
    return shouldPrintOnNewOrder(prefs) ? 'merchant' : null
  }

  return getProductionPrintTarget(prefs)
}

export function shouldAutoPrintOnNewOrderArrival(prefs: TenantPrintPrefsInput): boolean {
  return resolveOrderPrintTargetForEvent(prefs, 'on_receive') !== null
}

export function shouldAutoPrintOnProduction(prefs: TenantPrintPrefsInput): boolean {
  return resolveOrderPrintTargetForEvent(prefs, 'on_production') !== null
}

export function shouldAutoPrintOnManualOrderCreateResolved(
  prefs: TenantPrintPrefsInput
): boolean {
  if (hasActivePrintDevices(prefs)) {
    return resolveOrderPrintTargetForEvent(prefs, 'on_production') !== null
  }
  return shouldAutoPrintOnManualOrderCreate(prefs)
}

export function shouldTriggerPrintOnSendToProductionResolved(
  prefs: TenantPrintPrefsInput
): boolean {
  if (hasActivePrintDevices(prefs)) {
    return shouldAutoPrintOnProduction(prefs)
  }
  return shouldTriggerPrintOnSendToProduction(prefs)
}
