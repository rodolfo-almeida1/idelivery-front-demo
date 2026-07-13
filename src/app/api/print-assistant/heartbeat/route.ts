import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'

/** Assistente Windows — mantém status "aberto" no painel. */
export async function POST(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    await prisma.tenant.update({
      where: { id: auth.tenantId },
      data: { printAssistantLastSeenAt: new Date() },
    })

    return NextResponse.json({ ok: true, serverTime: new Date().toISOString() })
  } catch (e) {
    console.error('[POST /api/print-assistant/heartbeat]', e)
    return NextResponse.json({ error: 'Erro no heartbeat' }, { status: 500 })
  }
}
