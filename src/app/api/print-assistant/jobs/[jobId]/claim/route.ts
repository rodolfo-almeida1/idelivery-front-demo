import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { claimPrintAssistantJob } from '@/lib/print-assistant/enqueue-job'

/** Reserva job PENDING para este Assistente (evita 2 PCs imprimindo o mesmo pedido). */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ jobId: string }> }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const { jobId } = await params
    const claimed = await claimPrintAssistantJob(auth.tenantId, jobId)
    return NextResponse.json({ claimed })
  } catch (e) {
    console.error('[POST /api/print-assistant/jobs/[jobId]/claim]', e)
    return NextResponse.json({ error: 'Erro ao reservar impressão' }, { status: 500 })
  }
}
