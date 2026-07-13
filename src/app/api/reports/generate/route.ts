import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { buildTenantReportRows, rowsToXlsxBuffer } from '@/lib/reports/build-tenant-report-xlsx'

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }
    const searchParams = request.nextUrl.searchParams
    const type = searchParams.get('type') || 'sales'
    const format = searchParams.get('format') || 'xlsx'
    const period = searchParams.get('period') || '30d'
    const startDateParam = searchParams.get('startDate')
    const endDateParam = searchParams.get('endDate')

    const data = await buildTenantReportRows(prisma, tenantId, {
      type,
      format,
      period,
      startDateParam,
      endDateParam,
    })

    if (format === 'xlsx') {
      const buffer = rowsToXlsxBuffer(data as Record<string, unknown>[])
      return new NextResponse(buffer, {
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="relatorio-${type}-${new Date().toISOString().split('T')[0]}.xlsx"`,
        },
      })
    }
    return NextResponse.json({ data })
  } catch (error) {
    console.error('Erro ao gerar relatório:', error)
    return NextResponse.json({ error: 'Erro ao gerar relatório' }, { status: 500 })
  }
}
