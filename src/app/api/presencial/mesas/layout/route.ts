import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { clampLayoutPercent } from '@/lib/presencial/mesa-layout'
import {
  forbidUnlessTenant,
  requirePresencialEnabled,
} from '@/lib/presencial/presencial-api-access'

type LayoutItem = { id: string; layoutX: number; layoutY: number }

export async function PUT(request: NextRequest) {
  try {
    const gate = await requirePresencialEnabled(request)
    if (!gate.ok) return gate.response
    const denied = forbidUnlessTenant(gate.access)
    if (denied) return denied

    const body = await request.json().catch(() => ({}))
    const items = Array.isArray(body.positions) ? (body.positions as LayoutItem[]) : null
    if (!items || items.length === 0) {
      return NextResponse.json({ error: 'Informe positions: [{ id, layoutX, layoutY }]' }, { status: 400 })
    }
    if (items.length > 200) {
      return NextResponse.json({ error: 'Muitas mesas de uma vez' }, { status: 400 })
    }

    const ids = items.map((i) => i.id).filter((id) => typeof id === 'string')
    const mesas = await prisma.mesa.findMany({
      where: { tenantId: gate.access.tenantId, id: { in: ids } },
      select: { id: true },
    })
    const valid = new Set(mesas.map((m) => m.id))

    await prisma.$transaction(
      items
        .filter((i) => valid.has(i.id))
        .map((i) =>
          prisma.mesa.update({
            where: { id: i.id },
            data: {
              layoutX: clampLayoutPercent(Number(i.layoutX)),
              layoutY: clampLayoutPercent(Number(i.layoutY)),
            },
          })
        )
    )

    const updated = await prisma.mesa.findMany({
      where: { tenantId: gate.access.tenantId },
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
    })

    return NextResponse.json({ mesas: updated })
  } catch (error) {
    console.error('[mesas/layout PUT]', error)
    return NextResponse.json({ error: 'Erro ao salvar layout' }, { status: 500 })
  }
}
