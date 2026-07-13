import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'
import { loadTenantPrintDevices, parsePrintDevices, printersFromTenant } from '@/lib/print/printer-devices'

/** Configuração de impressão para o Assistente Windows (Bearer JWT). Fonte única: painel web. */
export async function GET(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const tenant = await prisma.tenant.findUnique({
      where: { id: auth.tenantId },
      select: {
        name: true,
        slug: true,
        kitchenMode: true,
        kitchenEnabled: true,
        printOnConfirm: true,
        printOnKitchen: true,
        thermalPrinterEnabled: true,
        thermalPrinterIP: true,
        thermalPaperWidth: true,
        kitchenThermalPrinterEnabled: true,
        kitchenThermalPrinterIP: true,
        printAssistantEnabled: true,
        autoConfirmOrders: true,
        autoSendToKitchen: true,
        presencialImprimirComanda: true,
        document: true,
        receiptShowCnpj: true,
        receiptShowCategory: true,
        receiptShowDescription: true,
        receiptPizzaDisplayMode: true,
        receiptAddonQuantityMode: true,
        printDevices: true,
        businessType: true,
      },
    })

    if (!tenant) return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })

    const prepStations = await prisma.prepStation.findMany({
      where: { tenantId: auth.tenantId, isActive: true },
      select: {
        slug: true,
        name: true,
        printerEnabled: true,
        printerIp: true,
        printerPort: true,
      },
      orderBy: { sortOrder: 'asc' },
    })

    const configuredPrinters =
      tenant.printDevices != null
        ? parsePrintDevices(tenant.printDevices)
        : printersFromTenant(tenant)

    const printers = loadTenantPrintDevices(tenant, prepStations)

    return NextResponse.json({
      tenantName: tenant.name,
      tenantSlug: tenant.slug,
      printAssistantEnabled: tenant.printAssistantEnabled === true,
      printOnConfirm: tenant.printOnConfirm === true,
      printOnKitchen: tenant.printOnKitchen === true,
      presencialImprimirComanda: tenant.presencialImprimirComanda === true,
      autoConfirmOrders: tenant.autoConfirmOrders === true,
      autoSendToKitchen: tenant.autoSendToKitchen !== false,
      kitchenMode: tenant.kitchenMode ?? 'dashboard',
      thermalPrinterEnabled: tenant.thermalPrinterEnabled,
      thermalPrinterIP: tenant.thermalPrinterIP,
      thermalPaperWidth: tenant.thermalPaperWidth ?? 80,
      kitchenThermalPrinterEnabled: tenant.kitchenThermalPrinterEnabled,
      kitchenThermalPrinterIP: tenant.kitchenThermalPrinterIP,
      suggestedMerchantIP: tenant.thermalPrinterIP,
      suggestedKitchenIP: tenant.kitchenThermalPrinterIP,
      configuredPrinters,
      printers,
      prepStations,
      receipt: {
        showCnpj: tenant.receiptShowCnpj === true,
        showCategory: tenant.receiptShowCategory === true,
        showDescription: tenant.receiptShowDescription === true,
        pizzaDisplayMode: tenant.receiptPizzaDisplayMode ?? 'full_name',
        addonQuantityMode: tenant.receiptAddonQuantityMode ?? 'group_keep',
      },
      configSource: 'panel',
    })
  } catch (e) {
    console.error('[GET /api/print-assistant/config]', e)
    return NextResponse.json({ error: 'Erro ao carregar configuração' }, { status: 500 })
  }
}
