import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'

const ONLINE_MS = 90_000

/** Status do Assistente Windows para o painel web. */
export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { printAssistantLastSeenAt: true, printAssistantEnabled: true },
    })
    if (!tenant) return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })

    const last = tenant.printAssistantLastSeenAt
    const online = last ? Date.now() - last.getTime() < ONLINE_MS : false

    return NextResponse.json({
      enabled: tenant.printAssistantEnabled === true,
      online,
      lastSeenAt: last?.toISOString() ?? null,
      label: online ? 'Conectado' : 'Desconectado',
    })
  } catch (e) {
    console.error('[GET /api/print-assistant/status]', e)
    return NextResponse.json({ error: 'Erro ao consultar status' }, { status: 500 })
  }
}
