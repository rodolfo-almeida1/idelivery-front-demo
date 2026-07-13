import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { sendOrderToConsumerFiscal } from '@/lib/fiscal/consumer-fiscal'

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const orderId = String(body.orderId || '').trim()
    const force = Boolean(body.force)
    if (!orderId) return NextResponse.json({ error: 'Pedido obrigatório.' }, { status: 400 })

    const order = await prisma.order.findFirst({
      where: { id: orderId, tenantId },
      select: { id: true },
    })
    if (!order) return NextResponse.json({ error: 'Pedido não encontrado.' }, { status: 404 })

    const result = await sendOrderToConsumerFiscal(orderId, { force, requireDelivered: true })
    if (!result.ok) {
      return NextResponse.json({ error: result.error || 'Erro ao enviar pedido.' }, { status: 400 })
    }
    return NextResponse.json({ success: true, exportId: result.exportId })
  } catch (error) {
    console.error('[POST /api/tenant/fiscal/consumer/send]', error)
    return NextResponse.json({ error: 'Erro ao enviar pedido para Consumer.' }, { status: 500 })
  }
}
