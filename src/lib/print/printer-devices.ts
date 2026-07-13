export type PrintChannel = 'computer' | 'mobile'
export type PrinterConnection = 'network' | 'usb'
export type PrinterRole = 'merchant' | 'kitchen' | 'mobile'
export type PrintTicketTarget = 'merchant' | 'kitchen'

/** Quando imprimir automaticamente (por impressora). */
export type DevicePrintTrigger = 'on_receive' | 'on_production' | 'both'

export type PrintScope =
  | 'order_merchant'
  | 'order_kitchen'
  | 'comanda_conta'
  | 'comanda_cozinha'
  | 'day_closing'
  | 'prep_station'

export type PrintDevice = {
  id: string
  name: string
  role: PrinterRole
  /** Tipo de cupom enviado a esta impressora */
  ticketTarget: PrintTicketTarget
  connection: PrinterConnection
  ip?: string
  port?: number
  usbName?: string
  /** Quantidade de vias (1–5) */
  copies: number
  enabled: boolean
  /** Estação de preparo (impressora dedicada por estação) */
  prepStationSlug?: string | null
  /** App Android usado quando `role === 'mobile'`. */
  mobileApp?: 'auto' | 'rawbt' | 'bluetooth_printer' | null
  /** Escopos de impressão; se vazio, inferido pelo ticketTarget */
  printScopes?: PrintScope[] | null
  /** Momento da impressão automática desta impressora */
  printTrigger?: DevicePrintTrigger
}

export type PrepStationPrinterRow = {
  slug: string
  name: string
  printerEnabled: boolean
  printerIp?: string | null
  printerPort?: number | null
}

const MAX_COPIES = 5

export function parseDevicePrintTrigger(
  raw: unknown,
  device: Pick<PrintDevice, 'ticketTarget' | 'role' | 'prepStationSlug'>
): DevicePrintTrigger {
  if (raw === 'on_receive' || raw === 'on_production' || raw === 'both') return raw
  return defaultDevicePrintTrigger(device)
}

export function defaultDevicePrintTrigger(
  device: Pick<PrintDevice, 'ticketTarget' | 'role' | 'prepStationSlug'>
): DevicePrintTrigger {
  if (device.prepStationSlug || deviceTicketTarget(device) === 'kitchen') {
    return 'on_production'
  }
  return 'both'
}

export function clampCopies(value: unknown): number {
  const n = Math.floor(Number(value))
  if (!Number.isFinite(n) || n < 1) return 1
  return Math.min(n, MAX_COPIES)
}

/** Chave estável da impressora física (evita 2 vias por cadastro duplicado no mesmo IP/USB). */
export function physicalPrinterKey(device: Pick<PrintDevice, 'connection' | 'ip' | 'port' | 'usbName'>): string {
  if (device.connection === 'usb') {
    return `usb:${String(device.usbName ?? '').trim().toLowerCase()}`
  }
  const ip = String(device.ip ?? '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
  return `net:${ip}:${device.port ?? 9100}`
}

/**
 * Mesma impressora + mesmo tipo de cupom cadastrados duas vezes → uma só entrada (respeita `copies`).
 */
export function dedupeDevicesForPrint(devices: PrintDevice[]): PrintDevice[] {
  const map = new Map<string, PrintDevice>()
  for (const raw of devices) {
    const d = { ...raw, copies: clampCopies(raw.copies) }
    const key = `${physicalPrinterKey(d)}:${deviceTicketTarget(d)}`
    const existing = map.get(key)
    if (!existing) {
      map.set(key, d)
      continue
    }
    const preferNew =
      existing.id.includes('legacy') && !d.id.includes('legacy') ? d : existing
    map.set(key, {
      ...preferNew,
      copies: clampCopies(preferNew.copies),
    })
  }
  return [...map.values()]
}

export function deviceTicketTarget(device: Pick<PrintDevice, 'ticketTarget' | 'role'>): PrintTicketTarget {
  if (device.ticketTarget === 'kitchen' || device.role === 'kitchen') return 'kitchen'
  return 'merchant'
}

export function computerPrintDevices(devices: PrintDevice[]): PrintDevice[] {
  return devices.filter((d) => d.role !== 'mobile' && d.enabled !== false)
}

export function devicesMatchingTarget(
  devices: PrintDevice[],
  target: 'merchant' | 'kitchen' | 'both'
): PrintDevice[] {
  const active = computerPrintDevices(devices)
  if (target === 'both') return active
  return active.filter((d) => deviceTicketTarget(d) === target)
}

export function parsePrintDevices(raw: unknown): PrintDevice[] {
  if (!Array.isArray(raw)) return []
  const out: PrintDevice[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const r = row as Record<string, unknown>
    const id = String(r.id || '').trim()
    const name = String(r.name || '').trim()
    const roleRaw = String(r.role || 'merchant')
    const role: PrinterRole =
      roleRaw === 'kitchen' || roleRaw === 'mobile' ? roleRaw : 'merchant'
    if (!id || !name) continue
    const connection = r.connection === 'usb' ? 'usb' : 'network'
    const ticketRaw = String(r.ticketTarget ?? r.role ?? 'merchant')
    const ticketTarget: PrintTicketTarget = ticketRaw === 'kitchen' ? 'kitchen' : 'merchant'
    const scopesRaw = r.printScopes
    const printScopes = Array.isArray(scopesRaw)
      ? scopesRaw.filter((s): s is PrintScope => typeof s === 'string')
      : undefined
    const base: Pick<
      PrintDevice,
      | 'id'
      | 'name'
      | 'role'
      | 'ticketTarget'
      | 'connection'
      | 'ip'
      | 'port'
      | 'usbName'
      | 'copies'
      | 'enabled'
      | 'prepStationSlug'
      | 'mobileApp'
      | 'printScopes'
    > = {
      id,
      name,
      role,
      ticketTarget,
      connection: connection as PrinterConnection,
      ip: r.ip != null ? String(r.ip) : undefined,
      port: r.port != null ? Number(r.port) || 9100 : 9100,
      usbName: r.usbName != null ? String(r.usbName) : undefined,
      copies: clampCopies(r.copies),
      enabled: r.enabled !== false,
      prepStationSlug:
        r.prepStationSlug != null ? String(r.prepStationSlug) : undefined,
      mobileApp: (() => {
        const v = r.mobileApp == null ? null : String(r.mobileApp)
        if (v === 'auto' || v === 'rawbt' || v === 'bluetooth_printer') return v
        return undefined
      })(),
      printScopes,
    }
    out.push({
      ...base,
      printTrigger: parseDevicePrintTrigger(r.printTrigger, base),
    })
  }
  return out
}

/** Impressoras de estações de preparo (configuradas no painel → salão / KDS). */
export function mergePrepStationPrinters(
  devices: PrintDevice[],
  prepStations: PrepStationPrinterRow[]
): PrintDevice[] {
  const out = [...devices]
  for (const s of prepStations) {
    if (!s.printerEnabled || !String(s.printerIp ?? '').trim()) continue
    out.push({
      id: `prep-station-${s.slug}`,
      name: `${s.name} (estação)`,
      role: 'kitchen',
      ticketTarget: 'kitchen',
      prepStationSlug: s.slug,
      printScopes: ['prep_station'],
      connection: 'network',
      ip: String(s.printerIp).trim(),
      port: s.printerPort ?? 9100,
      copies: 1,
      enabled: true,
      printTrigger: 'on_production',
    })
  }
  return dedupeDevicesForPrint(out)
}

export function loadTenantPrintDevices(
  tenant: LegacyTenantPrint,
  prepStations?: PrepStationPrinterRow[]
): PrintDevice[] {
  const base = printersFromTenant(tenant)
  if (!prepStations?.length) return base
  return mergePrepStationPrinters(base, prepStations)
}

type LegacyTenantPrint = {
  thermalPrinterEnabled?: boolean
  thermalPrinterIP?: string | null
  kitchenThermalPrinterEnabled?: boolean
  kitchenThermalPrinterIP?: string | null
  printDevices?: unknown
}

export function printersFromTenant(tenant: LegacyTenantPrint): PrintDevice[] {
  // Lista vazia salva pelo lojista não deve recriar impressoras a partir de IPs legados.
  if (tenant.printDevices != null) {
    return parsePrintDevices(tenant.printDevices)
  }

  const out: PrintDevice[] = []
  if (tenant.thermalPrinterEnabled && tenant.thermalPrinterIP?.trim()) {
    out.push({
      id: 'merchant-legacy',
      name: 'Impressora caixa',
      role: 'merchant',
      ticketTarget: 'merchant',
      connection: 'network',
      ip: tenant.thermalPrinterIP.trim(),
      port: 9100,
      copies: 1,
      enabled: true,
      printTrigger: 'both',
    })
  }
  if (tenant.kitchenThermalPrinterEnabled && tenant.kitchenThermalPrinterIP?.trim()) {
    out.push({
      id: 'kitchen-legacy',
      name: 'Impressora cozinha',
      role: 'kitchen',
      ticketTarget: 'kitchen',
      connection: 'network',
      ip: tenant.kitchenThermalPrinterIP.trim(),
      port: 9100,
      copies: 1,
      enabled: true,
      printTrigger: 'on_production',
    })
  }
  return out
}

/** Mantém colunas legadas sincronizadas para APIs antigas e assistente. */
export function syncLegacyPrinterFields(devices: PrintDevice[]) {
  const active = devices.filter((d) => d.enabled !== false && d.role !== 'mobile')
  const merchant = active.find((d) => deviceTicketTarget(d) === 'merchant')
  const kitchen = active.find((d) => deviceTicketTarget(d) === 'kitchen')
  const mobile = devices.find((d) => d.role === 'mobile')

  return {
    thermalPrinterEnabled: Boolean(merchant?.ip || merchant?.usbName),
    thermalPrinterIP: merchant?.connection === 'network' ? merchant.ip ?? null : null,
    kitchenThermalPrinterEnabled: Boolean(kitchen?.ip || kitchen?.usbName),
    kitchenThermalPrinterIP: kitchen?.connection === 'network' ? kitchen.ip ?? null : null,
    printDevices: devices,
    ...(mobile?.ip
      ? { thermalPrinterEnabled: true, thermalPrinterIP: mobile.ip }
      : {}),
  }
}

export function newPrintDeviceId(): string {
  return `pr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function defaultComputerPrinter(
  ticketTarget: PrintTicketTarget = 'merchant',
  name?: string
): PrintDevice {
  const isKitchen = ticketTarget === 'kitchen'
  return {
    id: newPrintDeviceId(),
    name: name ?? (isKitchen ? 'Impressora cozinha' : 'Impressora caixa'),
    role: isKitchen ? 'kitchen' : 'merchant',
    ticketTarget,
    connection: 'network',
    port: 9100,
    copies: 1,
    enabled: true,
    printTrigger: isKitchen ? 'on_production' : 'both',
  }
}

export function defaultMobilePrinter(): PrintDevice {
  return {
    id: 'mobile-primary',
    name: 'Impressora principal do celular',
    role: 'mobile',
    ticketTarget: 'merchant',
    connection: 'network',
    ip: '',
    port: 9100,
    copies: 1,
    enabled: true,
    printTrigger: 'both',
    mobileApp: 'auto',
  }
}

export const DEVICE_PRINT_TRIGGER_OPTIONS: {
  value: DevicePrintTrigger
  label: string
  hint: string
}[] = [
  {
    value: 'both',
    label: 'Automático (receber + produção)',
    hint: 'Imprime ao chegar o pedido e de novo ao enviar para produção.',
  },
  {
    value: 'on_receive',
    label: 'Ao receber (análise / mesa)',
    hint: 'Quando o pedido entra em análise ou na mesa.',
  },
  {
    value: 'on_production',
    label: 'Apenas na produção',
    hint: 'Somente ao enviar para cozinha / preparo.',
  },
]

export const COPY_OPTIONS = [1, 2, 3, 4, 5] as const

export type PrepStationOption = { slug: string; name: string; isActive?: boolean }

/** Valor do select "Tipo de cupom" no painel. */
export function printerTicketSelectValue(
  device: Pick<PrintDevice, 'ticketTarget' | 'role' | 'prepStationSlug'>
): string {
  if (device.prepStationSlug) return `station:${device.prepStationSlug}`
  return deviceTicketTarget(device) === 'kitchen' ? 'kitchen' : 'merchant'
}

export function applyPrinterTicketSelect(
  value: string,
  prepStations?: PrepStationOption[]
): Partial<
  Pick<
    PrintDevice,
    'ticketTarget' | 'role' | 'prepStationSlug' | 'printScopes' | 'name' | 'printTrigger'
  >
> {
  if (value === 'merchant') {
    return {
      ticketTarget: 'merchant',
      role: 'merchant',
      prepStationSlug: undefined,
      printScopes: undefined,
    }
  }
  if (value === 'kitchen') {
    return {
      ticketTarget: 'kitchen',
      role: 'kitchen',
      prepStationSlug: undefined,
      printScopes: undefined,
    }
  }
  if (value.startsWith('station:')) {
    const slug = value.slice('station:'.length)
    const station = prepStations?.find((s) => s.slug === slug)
    return {
      ticketTarget: 'kitchen',
      role: 'kitchen',
      prepStationSlug: slug,
      printScopes: ['prep_station'],
      printTrigger: 'on_production',
      ...(station ? { name: `Impressora ${station.name}` } : {}),
    }
  }
  return { ticketTarget: 'merchant', role: 'merchant' }
}

export function printerTicketLabel(
  device: PrintDevice,
  prepStations?: PrepStationOption[]
): string {
  if (device.prepStationSlug) {
    const station = prepStations?.find((s) => s.slug === device.prepStationSlug)
    return station?.name ?? device.prepStationSlug
  }
  return deviceTicketTarget(device) === 'kitchen' ? 'Cozinha (geral)' : 'Caixa'
}

/** IDs sintéticos vindos da configuração de estação no salão. */
export function isMergedPrepStationDeviceId(id: string): boolean {
  return id.startsWith('prep-station-')
}

/** Converte impressoras mescladas do salão em entradas persistidas em printDevices. */
export function devicesForPersistence(devices: PrintDevice[]): PrintDevice[] {
  return devices.map((d) =>
    isMergedPrepStationDeviceId(d.id) ? { ...d, id: newPrintDeviceId() } : d
  )
}
