import { NextRequest, NextResponse } from 'next/server'
import { OrderSource } from '@prisma/client'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { getValidIfoodAccessTokenForIntegration } from '@/lib/ifood/ifood-access-token'
import { fetchIfoodCancellationReasons } from '@/lib/ifood/cancellation-reasons'
import { prisma } from '@/lib/prisma/client'

export async function GET(
  request: NextRequest,
  { params }: { params: { orderId: string } }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const order = await prisma.order.findFirst({
      where: { id: params.orderId, tenantId },
      select: { orderSource: true, externalOrderId: true },
    })
    if (!order) {
      return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 })
    }
    if (order.orderSource !== OrderSource.IFOOD || !order.externalOrderId?.trim()) {
      return NextResponse.json({ error: 'Pedido não é do iFood' }, { status: 400 })
    }

    const integ = await prisma.tenantIfoodIntegration.findUnique({
      where: { tenantId },
      select: { id: true, enabled: true },
    })
    if (!integ?.enabled) {
      return NextResponse.json({ error: 'Integração iFood inativa' }, { status: 400 })
    }

    const token = await getValidIfoodAccessTokenForIntegration(integ.id)
    if (!token) {
      return NextResponse.json(
        { error: 'Sem token OAuth da loja — revincule em Integrações' },
        { status: 400 }
      )
    }

    const result = await fetchIfoodCancellationReasons(order.externalOrderId.trim(), token)
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error || 'Erro ao buscar motivos de cancelamento' },
        { status: result.status || 502 }
      )
    }

    return NextResponse.json({ reasons: result.reasons })
  } catch (e) {
    console.error('[GET ifood-cancellation-reasons]', e)
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}
