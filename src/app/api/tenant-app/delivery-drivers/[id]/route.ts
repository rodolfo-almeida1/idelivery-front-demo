import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const exists = await prisma.deliveryDriver.findFirst({ where: { id: params.id, tenantId: auth.tenantId } })
    if (!exists) return NextResponse.json({ error: 'Entregador não encontrado' }, { status: 404 })

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const data: Record<string, unknown> = {}
    for (const key of ['name', 'phone', 'email', 'vehicleType', 'vehiclePlate', 'commissionRate', 'isActive', 'status']) {
      if (body[key] !== undefined) data[key] = body[key]
    }

    const driver = await prisma.deliveryDriver.update({ where: { id: params.id }, data })
    return NextResponse.json({ driver })
  } catch (e) {
    console.error('[PATCH /api/tenant-app/delivery-drivers/[id]]', e)
    return NextResponse.json({ error: 'Erro ao atualizar entregador' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const exists = await prisma.deliveryDriver.findFirst({ where: { id: params.id, tenantId: auth.tenantId } })
    if (!exists) return NextResponse.json({ error: 'Entregador não encontrado' }, { status: 404 })

    await prisma.deliveryDriver.delete({ where: { id: params.id } })
    return NextResponse.json({ success: true })
  } catch (e) {
    console.error('[DELETE /api/tenant-app/delivery-drivers/[id]]', e)
    return NextResponse.json({ error: 'Erro ao excluir entregador' }, { status: 500 })
  }
}
