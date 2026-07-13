import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { failPrintAssistantJob } from '@/lib/print-assistant/enqueue-job'

/** Marca job como falho para parar retentativas no Assistente. */
export async function POST(
  request: NextRequest,
  { params }: { params: { jobId: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const jobId = params.jobId?.trim()
    if (!jobId) return NextResponse.json({ error: 'Job inválido' }, { status: 400 })

    const ok = await failPrintAssistantJob(auth.tenantId, jobId)
    if (!ok) return NextResponse.json({ error: 'Job não encontrado' }, { status: 404 })

    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[POST /api/print-assistant/jobs/[jobId]/fail]', e)
    return NextResponse.json({ error: 'Erro ao encerrar job' }, { status: 500 })
  }
}
