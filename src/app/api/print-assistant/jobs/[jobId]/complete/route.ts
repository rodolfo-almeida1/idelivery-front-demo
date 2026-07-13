import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { completePrintAssistantJob } from '@/lib/print-assistant/enqueue-job'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ jobId: string }> }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const { jobId } = await params
    const ok = await completePrintAssistantJob(auth.tenantId, jobId)
    if (!ok) return NextResponse.json({ error: 'Trabalho não encontrado' }, { status: 404 })

    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[POST /api/print-assistant/jobs/[jobId]/complete]', e)
    return NextResponse.json({ error: 'Erro ao concluir impressão' }, { status: 500 })
  }
}
