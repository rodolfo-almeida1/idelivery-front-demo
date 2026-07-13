import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'
import { buildPrintJobPayload } from '@/lib/print-assistant/build-job-payload'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ jobId: string }> }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const { jobId } = await params
    const job = await prisma.printAssistantJob.findFirst({
      where: { id: jobId, tenantId: auth.tenantId },
    })
    if (!job) return NextResponse.json({ error: 'Trabalho não encontrado' }, { status: 404 })

    const itemIds = Array.isArray(job.itemIds)
      ? job.itemIds.filter((id): id is string => typeof id === 'string')
      : null

    const payload = await buildPrintJobPayload(auth.tenantId, {
      jobType: job.jobType,
      orderId: job.orderId,
      target: job.target,
      comandaId: job.comandaId,
      comandaType: job.comandaType,
      prepStationSlug: job.prepStationSlug,
      itemIds,
      closingDate: job.closingDate,
    })

    return NextResponse.json({
      jobId: job.id,
      jobType: job.jobType,
      label: payload.label,
      paperWidth: payload.paperWidth,
      merchantEscposBase64: payload.merchantEscposBase64,
      kitchenEscposBase64: payload.kitchenEscposBase64,
    })
  } catch (e) {
    console.error('[GET /api/print-assistant/jobs/[jobId]/payload]', e)
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Erro ao gerar cupom' },
      { status: 500 }
    )
  }
}
