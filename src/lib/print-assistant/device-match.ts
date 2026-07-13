import { deviceMatchesPrintEvent } from '@/lib/print/order-print-target'
import {
  computerPrintDevices,
  dedupeDevicesForPrint,
  deviceTicketTarget,
  type PrintDevice,
} from '@/lib/print/printer-devices'
import type { PrintAssistantPollJob } from '@/lib/print-assistant/job-types'

export type PrintScope =
  | 'order_merchant'
  | 'order_kitchen'
  | 'comanda_conta'
  | 'comanda_cozinha'
  | 'day_closing'
  | 'prep_station'

function deviceScopes(device: PrintDevice): PrintScope[] {
  if (Array.isArray(device.printScopes) && device.printScopes.length > 0) {
    return device.printScopes
  }
  const ticket = deviceTicketTarget(device)
  if (device.prepStationSlug) return ['prep_station', 'order_kitchen', 'comanda_cozinha']
  if (ticket === 'kitchen') return ['order_kitchen', 'comanda_cozinha']
  return ['order_merchant', 'comanda_conta', 'day_closing']
}

function devicesWithScope(devices: PrintDevice[], scope: PrintScope): PrintDevice[] {
  return dedupeDevicesForPrint(
    devices.filter((d) => d.enabled !== false && deviceScopes(d).includes(scope))
  )
}

function devicesMatchingTarget(
  devices: PrintDevice[],
  target: 'merchant' | 'kitchen' | 'both'
): PrintDevice[] {
  const active = computerPrintDevices(devices)
  if (target === 'both') return dedupeDevicesForPrint(active)
  return dedupeDevicesForPrint(active.filter((d) => deviceTicketTarget(d) === target))
}

function filterDevicesByOrderReason(
  devices: PrintDevice[],
  reason?: string | null
): PrintDevice[] {
  if (reason === 'new_order') {
    return devices.filter((d) => deviceMatchesPrintEvent(d, 'on_receive'))
  }
  if (reason === 'production') {
    return devices.filter((d) => deviceMatchesPrintEvent(d, 'on_production'))
  }
  return devices
}

export function devicesForPrintJob(
  devices: PrintDevice[],
  job: Pick<
    PrintAssistantPollJob,
    'jobType' | 'target' | 'comandaType' | 'prepStationSlug' | 'reason'
  >
): PrintDevice[] {
  switch (job.jobType) {
    case 'order': {
      const target = (job.target ?? 'merchant') as 'merchant' | 'kitchen' | 'both'
      const scoped =
        target === 'kitchen' || target === 'both'
          ? devicesWithScope(devices, 'order_kitchen')
          : devicesWithScope(devices, 'order_merchant')
      const triggerFiltered = filterDevicesByOrderReason(
        scoped.length ? scoped : devicesMatchingTarget(devices, target),
        job.reason
      )
      if (triggerFiltered.length) return dedupeDevicesForPrint(triggerFiltered)
      if (scoped.length) return scoped
      return devicesMatchingTarget(devices, target)
    }
    case 'comanda': {
      if (job.comandaType === 'conta') {
        const scoped = devicesWithScope(devices, 'comanda_conta')
        return scoped.length ? scoped : devicesMatchingTarget(devices, 'merchant')
      }
      const scoped = devicesWithScope(devices, 'comanda_cozinha')
      return scoped.length ? scoped : devicesMatchingTarget(devices, 'kitchen')
    }
    case 'prep_station': {
      const slug = job.prepStationSlug
      if (slug) {
        const stationDevices = dedupeDevicesForPrint(
          devices.filter(
            (d) =>
              d.enabled !== false &&
              d.prepStationSlug === slug &&
              deviceScopes(d).includes('prep_station')
          )
        )
        if (stationDevices.length) return stationDevices
        const stationById = dedupeDevicesForPrint(
          devices.filter(
            (d) => d.enabled !== false && d.id === `prep-station-${slug}`
          )
        )
        if (stationById.length) return stationById
      }
      const kitchen = devicesWithScope(devices, 'prep_station')
      if (kitchen.length) return kitchen
      return devicesMatchingTarget(devices, 'kitchen')
    }
    case 'day_closing': {
      const scoped = devicesWithScope(devices, 'day_closing')
      return scoped.length ? scoped : devicesMatchingTarget(devices, 'merchant')
    }
    default:
      return devicesMatchingTarget(devices, 'merchant')
  }
}
