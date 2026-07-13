import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'
import {
  defaultComputerPrinter,
  loadTenantPrintDevices,
  newPrintDeviceId,
  parsePrintDevices,
  syncLegacyPrinterFields,
  type PrintDevice,
} from '@/lib/print/printer-devices'

/** Vincula impressora descoberta (USB/rede) à configuração do painel — Assistente Windows. */
export async function POST(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
    }

    const ticketTarget = body.ticketTarget === 'kitchen' ? 'kitchen' : 'merchant'
    const connection = body.connection === 'usb' ? 'usb' : 'network'
    const deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim() : ''
    const ip = typeof body.ip === 'string' ? body.ip.trim() : undefined
    const usbName = typeof body.usbName === 'string' ? body.usbName.trim() : undefined
    const port = body.port != null ? Number(body.port) || 9100 : 9100
    const name =
      typeof body.name === 'string' && body.name.trim()
        ? body.name.trim()
        : ticketTarget === 'kitchen'
          ? 'Impressora cozinha'
          : 'Impressora caixa'

    if (connection === 'network' && !ip) {
      return NextResponse.json({ error: 'Informe o IP da impressora' }, { status: 400 })
    }
    if (connection === 'usb' && !usbName) {
      return NextResponse.json({ error: 'Informe o nome USB da impressora' }, { status: 400 })
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: auth.tenantId },
      select: { printDevices: true },
    })
    if (!tenant) return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })

    let devices = parsePrintDevices(tenant.printDevices ?? [])

    const patch: Partial<PrintDevice> = {
      connection,
      enabled: true,
      ip: connection === 'network' ? ip : undefined,
      usbName: connection === 'usb' ? usbName : undefined,
      port,
      name,
      ticketTarget,
      role: ticketTarget === 'kitchen' ? 'kitchen' : 'merchant',
    }

    if (deviceId) {
      const idx = devices.findIndex((d) => d.id === deviceId)
      if (idx >= 0) {
        devices[idx] = { ...devices[idx], ...patch }
      } else if (body.createIfMissing === true) {
        devices.push({
          ...defaultComputerPrinter(ticketTarget, name),
          id: deviceId,
          ...patch,
          copies: 1,
        })
      } else {
        return NextResponse.json({ error: 'Impressora não encontrada no painel' }, { status: 404 })
      }
    } else {
      devices.push({
        ...defaultComputerPrinter(ticketTarget, name),
        id: newPrintDeviceId(),
        ...patch,
        copies: 1,
      })
    }

    const legacy = syncLegacyPrinterFields(devices)

    await prisma.tenant.update({
      where: { id: auth.tenantId },
      data: {
        printDevices: devices,
        thermalPrinterEnabled: legacy.thermalPrinterEnabled,
        thermalPrinterIP: legacy.thermalPrinterIP,
        kitchenThermalPrinterEnabled: legacy.kitchenThermalPrinterEnabled,
        kitchenThermalPrinterIP: legacy.kitchenThermalPrinterIP,
      },
    })

    const prepStations = await prisma.prepStation.findMany({
      where: { tenantId: auth.tenantId, isActive: true },
      select: {
        slug: true,
        name: true,
        printerEnabled: true,
        printerIp: true,
        printerPort: true,
      },
    })

    return NextResponse.json({
      ok: true,
      configuredPrinters: devices,
      printers: loadTenantPrintDevices({ printDevices: devices }, prepStations),
    })
  } catch (e) {
    console.error('[POST /api/print-assistant/bind-device]', e)
    return NextResponse.json({ error: 'Erro ao vincular impressora' }, { status: 500 })
  }
}
