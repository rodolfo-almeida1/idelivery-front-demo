import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'
import { listPendingPrintJobs } from '@/lib/print-assistant/enqueue-job'
import { syncOrderPrintJobsForTenant } from '@/lib/print-assistant/sync-order-jobs'

/**
 * Lista trabalhos de impressão pendentes na fila.
 * Sincroniza pedidos novos/em produção antes de retornar a fila.
 */
export async function GET(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const sinceRaw = request.nextUrl.searchParams.get('since')
    const since = sinceRaw ? new Date(sinceRaw) : new Date(Date.now() - 60_000)
    if (Number.isNaN(since.getTime())) {
      return NextResponse.json({ error: 'Parâmetro since inválido' }, { status: 400 })
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: auth.tenantId },
      select: {
        kitchenMode: true,
        kitchenEnabled: true,
        printOnConfirm: true,
        printOnKitchen: true,
        thermalPrinterEnabled: true,
        kitchenThermalPrinterEnabled: true,
        kitchenThermalPrinterIP: true,
        printDevices: true,
        printChannel: true,
        businessType: true,
        printAssistantEnabled: true,
      },
    })
    if (!tenant) return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })

    if (tenant.printAssistantEnabled === true) {
      const prefs = {
        businessType: tenant.businessType,
        kitchenEnabled: tenant.kitchenEnabled,
        kitchenMode: tenant.kitchenMode,
        printOnKitchen: tenant.printOnKitchen,
        printOnConfirm: tenant.printOnConfirm,
        thermalPrinterEnabled: tenant.thermalPrinterEnabled,
        kitchenThermalPrinterEnabled: tenant.kitchenThermalPrinterEnabled,
        kitchenThermalPrinterIP: tenant.kitchenThermalPrinterIP,
        printDevices: tenant.printDevices,
        printChannel:
          tenant.printChannel === 'mobile'
            ? ('mobile' as const)
            : ('computer' as const),
      }
      await syncOrderPrintJobsForTenant(auth.tenantId, since, prefs)
    }

    const jobs = await listPendingPrintJobs(auth.tenantId, since)

    return NextResponse.json({
      serverTime: new Date().toISOString(),
      jobs,
    })
  } catch (e) {
    console.error('[GET /api/print-assistant/poll]', e)
    return NextResponse.json({ error: 'Erro no poll de impressão' }, { status: 500 })
  }
}
