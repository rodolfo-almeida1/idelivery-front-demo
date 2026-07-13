import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { formatReceiptBrowserHtml, formatThermalPreview } from '@/lib/printers/thermal-printer'
import { dispatchThermalPrint, type PrintTarget } from '@/lib/print/dispatch-thermal-print'
import { dispatchToPrintDevices } from '@/lib/print/dispatch-print-devices'
import { mapOrderToPrintData } from '@/lib/print/map-order-to-print-data'
import { normalizeThermalPaperWidth } from '@/lib/print/paper-width'
import { printersFromTenant } from '@/lib/print/printer-devices'

function parseTarget(value: unknown): PrintTarget {
  const v = String(value ?? 'merchant').toLowerCase()
  if (v === 'both' || v === 'kitchen') return v
  return 'merchant'
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const { orderId, printerIP, paperWidth } = body
    const target = parseTarget(body.target)
    const clientChannel = String(body.clientChannel ?? 'computer').toLowerCase()
    const printEvent =
      body.printEvent === 'on_receive' || body.printEvent === 'on_production'
        ? body.printEvent
        : undefined

    if (!orderId) {
      return NextResponse.json({ error: 'ID do pedido é obrigatório' }, { status: 400 })
    }

    const order = await prisma.order.findFirst({
      where: { id: orderId, tenantId },
      include: {
        items: {
          include: { product: true, variants: true, extras: true },
        },
        user: { select: { name: true, phone: true } },
        tenant: { select: { name: true } },
      },
    })

    if (!order) {
      return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 })
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        thermalPrinterEnabled: true,
        thermalPrinterIP: true,
        thermalPaperWidth: true,
        kitchenThermalPrinterEnabled: true,
        kitchenThermalPrinterIP: true,
        printDevices: true,
        name: true,
      },
    })

    const printDevices = printersFromTenant(tenant ?? {})
    const printData = mapOrderToPrintData({
      ...order,
      tenant: { name: tenant?.name ?? order.tenant?.name ?? 'Loja' },
    })

    const pw = normalizeThermalPaperWidth(paperWidth ?? tenant?.thermalPaperWidth)
    const networkDevices = printDevices.filter(
      (d) => d.enabled !== false && d.role !== 'mobile' && d.connection === 'network' && d.ip?.trim()
    )

    const printOpts = { paperWidth: pw }
    const browserHtml = formatReceiptBrowserHtml(printData, printOpts)
    const plainText = formatThermalPreview(printData, printOpts)

    if (clientChannel === 'mobile') {
      return NextResponse.json({
        success: false,
        rawbt: true,
        browserHtml,
        printContent: plainText,
        message: 'Cupom pronto para o RawBT.',
      })
    }

    if (networkDevices.length > 0) {
      const result = await dispatchToPrintDevices(
        printData,
        target,
        printDevices,
        pw,
        printEvent
      )
      if (result.success) {
        return NextResponse.json({
          success: true,
          message: result.message || 'Pedido enviado para impressão',
        })
      }
      return NextResponse.json({
        success: false,
        error: result.error,
        browserHtml,
        printContent: plainText,
        manualOnly: true,
        message: result.message || result.error || 'Não foi possível conectar com a impressora.',
      })
    }

    const merchantIP = printerIP || tenant?.thermalPrinterIP
    const merchantEnabled = Boolean(tenant?.thermalPrinterEnabled) || Boolean(printerIP)

    const merchantConfig = {
      enabled: merchantEnabled,
      ip: merchantIP,
      paperWidth: pw,
    }
    const kitchenConfig = {
      enabled: Boolean(tenant?.kitchenThermalPrinterEnabled),
      ip: tenant?.kitchenThermalPrinterIP,
      paperWidth: pw,
    }

    const needsMerchant = target === 'merchant' || target === 'both'
    const needsKitchen = target === 'kitchen' || target === 'both'

    if (needsMerchant && !merchantEnabled && !needsKitchen) {
      return NextResponse.json({
        success: false,
        manualOnly: true,
        browserHtml,
        printContent: plainText,
        message:
          'Impressora do caixa desativada. Abrindo impressão no navegador para você escolher a impressora.',
      })
    }

    if (needsMerchant && merchantEnabled && !merchantIP) {
      return NextResponse.json({
        success: false,
        manualOnly: true,
        browserHtml,
        printContent: plainText,
        message: 'IP da impressora do caixa não configurado.',
      })
    }

    if (target === 'kitchen' && !kitchenConfig.enabled) {
      return NextResponse.json({
        success: false,
        manualOnly: true,
        browserHtml,
        printContent: plainText,
        message: 'Impressora da cozinha não configurada.',
      })
    }

    const result = await dispatchThermalPrint(printData, target, merchantConfig, kitchenConfig)

    if (result.success) {
      return NextResponse.json({
        success: true,
        message: result.message || 'Pedido enviado para impressão',
        merchant: result.merchant,
        kitchen: result.kitchen,
      })
    }

    return NextResponse.json({
      success: false,
      error: result.error,
      merchant: result.merchant,
      kitchen: result.kitchen,
      browserHtml,
      printContent: result.printContent || plainText,
      manualOnly: true,
      message: result.message || 'Não foi possível conectar com a impressora.',
    })
  } catch (error: unknown) {
    console.error('Error printing order:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro ao imprimir pedido' },
      { status: 500 }
    )
  }
}
