import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const { id } = params
    const body = await request.json().catch(() => ({}))

    const area = await prisma.deliveryZone.findUnique({ where: { id } })

    if (!area || area.tenantId !== tenantId) {
      return NextResponse.json({ error: 'Área de entrega não encontrada' }, { status: 404 })
    }

    const updateData: Record<string, unknown> = {}

    if (body.name !== undefined) updateData.name = String(body.name).trim() || area.name
    if (body.city !== undefined) updateData.city = String(body.city || '').trim() || null
    if (body.state !== undefined) updateData.state = String(body.state || '').trim().toUpperCase() || null
    if (body.isActive !== undefined) updateData.isActive = Boolean(body.isActive)

    if (body.deliveryFee !== undefined) {
      const fee = Number(body.deliveryFee)
      if (Number.isFinite(fee)) updateData.price = fee
    }
    if (body.minOrderValue !== undefined) {
      updateData.minOrderValue = body.minOrderValue === '' || body.minOrderValue === null
        ? null
        : Number.isFinite(Number(body.minOrderValue)) ? Number(body.minOrderValue) : area.minOrderValue
    }
    if (body.estimatedTime !== undefined) {
      updateData.estimatedTime = body.estimatedTime === '' || body.estimatedTime === null
        ? null
        : Number.isFinite(Number(body.estimatedTime)) ? Number(body.estimatedTime) : area.estimatedTime
    }

    // NEIGHBORHOOD specific
    if (body.neighborhoods !== undefined) {
      updateData.neighborhoods = Array.isArray(body.neighborhoods)
        ? body.neighborhoods.map((n: unknown) => String(n || '').trim()).filter(Boolean)
        : []
    }

    // RADIUS / CUSTOM specific
    if (body.centerLatitude !== undefined) {
      const v = Number(body.centerLatitude)
      updateData.centerLatitude = Number.isFinite(v) ? v : null
    }
    if (body.centerLongitude !== undefined) {
      const v = Number(body.centerLongitude)
      updateData.centerLongitude = Number.isFinite(v) ? v : null
    }
    if (body.radiusKm !== undefined) {
      const v = Number(body.radiusKm)
      updateData.radiusKm = Number.isFinite(v) && v > 0 ? v : null
    }
    // CUSTOM polygon points stored as "lat,lng" strings in neighborhoods array
    if (body.polygonPoints !== undefined && Array.isArray(body.polygonPoints)) {
      updateData.neighborhoods = body.polygonPoints.map((p: { lat: number; lng: number }) => `${p.lat},${p.lng}`)
    }

    const updated = await prisma.deliveryZone.update({ where: { id }, data: updateData })

    return NextResponse.json({
      area: {
        id: updated.id,
        name: updated.name,
        type: updated.type,
        city: updated.city || '',
        state: updated.state || '',
        neighborhoods: updated.neighborhoods || [],
        deliveryFee: updated.price,
        minOrderValue: updated.minOrderValue,
        estimatedTime: updated.estimatedTime,
        isActive: updated.isActive,
        centerLatitude: updated.centerLatitude,
        centerLongitude: updated.centerLongitude,
        radiusKm: updated.radiusKm,
      },
    })
  } catch (error) {
    console.error('Error updating delivery area:', error)
    return NextResponse.json({ error: 'Erro ao atualizar área de entrega' }, { status: 500 })
  }
}

// Keep PUT as alias for PATCH for backward compatibility
export const PUT = PATCH

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const { id } = params

    const area = await prisma.deliveryZone.findUnique({ where: { id } })

    if (!area || area.tenantId !== tenantId) {
      return NextResponse.json({ error: 'Área de entrega não encontrada' }, { status: 404 })
    }

    await prisma.deliveryZone.delete({ where: { id } })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error deleting delivery area:', error)
    return NextResponse.json({ error: 'Erro ao excluir área de entrega' }, { status: 500 })
  }
}
