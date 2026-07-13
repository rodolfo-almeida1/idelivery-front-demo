import {
  formatKitchenThermalPrint,
  formatThermalPrint,
  sendToThermalPrinter,
  type OrderPrintData,
  type ThermalPrintOptions,
} from '@/lib/printers/thermal-printer'
import { deviceMatchesPrintEvent, type OrderPrintEvent } from '@/lib/print/order-print-target'
import {
  clampCopies,
  dedupeDevicesForPrint,
  deviceTicketTarget,
  devicesMatchingTarget,
  type PrintDevice,
} from '@/lib/print/printer-devices'
import type { PrintTarget } from '@/lib/print/dispatch-thermal-print'

export type DevicePrintResult = {
  deviceId: string
  deviceName: string
  copy: number
  success: boolean
  error?: string
}

export type DispatchPrintDevicesResult = {
  success: boolean
  results: DevicePrintResult[]
  message?: string
  error?: string
}

function devicePrintOpts(device: PrintDevice, paperWidth: 58 | 80): ThermalPrintOptions | null {
  if (device.connection === 'usb') return null
  const ip = String(device.ip ?? '').trim()
  if (!ip) return null
  return {
    printerIP: ip,
    printerPort: device.port ?? 9100,
    paperWidth,
  }
}

async function printDeviceCopies(
  printData: OrderPrintData,
  device: PrintDevice,
  paperWidth: 58 | 80
): Promise<DevicePrintResult[]> {
  const opts = devicePrintOpts(device, paperWidth)
  const results: DevicePrintResult[] = []
  if (!opts) {
    results.push({
      deviceId: device.id,
      deviceName: device.name,
      copy: 1,
      success: false,
      error: device.connection === 'usb' ? 'USB — use o Assistente Windows' : 'IP não configurado',
    })
    return results
  }

  const variant = deviceTicketTarget(device)
  const escPos =
    variant === 'kitchen'
      ? formatKitchenThermalPrint(printData, opts)
      : formatThermalPrint(printData, opts)

  const copies = clampCopies(device.copies)
  for (let copy = 1; copy <= copies; copy++) {
    const r = await sendToThermalPrinter(escPos, opts)
    results.push({
      deviceId: device.id,
      deviceName: device.name,
      copy,
      success: r.success,
      error: r.error,
    })
    if (!r.success) break
  }
  return results
}

function devicesForTargetAndEvent(
  devices: PrintDevice[],
  target: PrintTarget,
  event?: OrderPrintEvent
): PrintDevice[] {
  const matched = dedupeDevicesForPrint(devicesMatchingTarget(devices, target))
  if (!event) return matched
  return matched.filter((d) => deviceMatchesPrintEvent(d, event))
}

/** Envia cupom para todas as impressoras de rede que correspondem ao alvo. */
export async function dispatchToPrintDevices(
  printData: OrderPrintData,
  target: PrintTarget,
  devices: PrintDevice[],
  paperWidth: 58 | 80 = 80,
  event?: OrderPrintEvent
): Promise<DispatchPrintDevicesResult> {
  const matched = devicesForTargetAndEvent(devices, target, event)
  if (!matched.length) {
    return {
      success: false,
      results: [],
      error: 'Nenhuma impressora configurada para este tipo de cupom.',
    }
  }

  const allResults: DevicePrintResult[] = []
  for (const device of matched) {
    const batch = await printDeviceCopies(printData, device, paperWidth)
    allResults.push(...batch)
  }

  const anySuccess = allResults.some((r) => r.success)
  const allSuccess = allResults.length > 0 && allResults.every((r) => r.success)

  if (allSuccess) {
    const names = [...new Set(matched.map((d) => d.name))].join(', ')
    return {
      success: true,
      results: allResults,
      message: `Enviado para: ${names}.`,
    }
  }

  if (anySuccess) {
    const failed = allResults.filter((r) => !r.success)
    return {
      success: true,
      results: allResults,
      message: `Parcial: ${failed.map((f) => `${f.deviceName}${f.copy > 1 ? ` (via ${f.copy})` : ''}`).join(', ')} falhou.`,
    }
  }

  const firstErr = allResults.find((r) => r.error)?.error
  return {
    success: false,
    results: allResults,
    error: firstErr || 'Não foi possível imprimir.',
  }
}
