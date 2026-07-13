import { NextRequest, NextResponse } from 'next/server'
import { getDriverSessionFromRequest } from '@/lib/driver-app/auth'
import { acceptPoolOffer } from '@/lib/driver-app/pool'
import { notifyDriverNewOutForDelivery } from '@/lib/driver-app/notify-driver-push'

export async function POST(
  request: NextRequest,
  { params }: { params: { orderId: string } }
) {
  const session = getDriverSessionFromRequest(request)
  if (!session || session.mode !== 'pool') {
    return NextResponse.json({ error: 'Somente entregadores da rede' }, { status: 403 })
  }

  try {
    const result = await acceptPoolOffer(params.orderId, session.driverAccountId)
    try {
      await notifyDriverNewOutForDelivery(result.driver.id, {
        orderNumber: result.order.orderNumber,
        address: result.order.deliveryAddress || 'Endereço não informado',
      })
    } catch {
      /* push opcional */
    }
    return NextResponse.json({
      ok: true,
      orderId: result.order.id,
      tenantName: result.tenantName,
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Erro ao aceitar corrida'
    const status = msg.includes('já') ? 409 : 400
    return NextResponse.json({ error: msg }, { status })
  }
}
