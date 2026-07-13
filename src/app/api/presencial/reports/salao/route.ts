import { NextRequest, NextResponse } from 'next/server'
import { ComandaStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { requirePresencialComandasApi } from '@/lib/presencial/presencial-api-access'

function parseDayStart(iso: string): Date | null {
  const d = new Date(`${iso}T00:00:00.000Z`)
  return Number.isNaN(d.getTime()) ? null : d
}

function parseDayEnd(iso: string): Date | null {
  const d = new Date(`${iso}T23:59:59.999Z`)
  return Number.isNaN(d.getTime()) ? null : d
}

export async function GET(request: NextRequest) {
  try {
    const gate = await requirePresencialComandasApi(request)
    if (!gate.ok) return gate.response
    if (gate.access.kind === 'waiter') {
      return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
    }

    const { searchParams } = request.nextUrl
    const today = new Date()
    const defaultFrom = today.toISOString().slice(0, 10)
    const from = parseDayStart(searchParams.get('from') || defaultFrom)
    const to = parseDayEnd(searchParams.get('to') || defaultFrom)
    if (!from || !to) {
      return NextResponse.json({ error: 'Período inválido' }, { status: 400 })
    }

    const comandas = await prisma.comanda.findMany({
      where: {
        tenantId: gate.access.tenantId,
        status: ComandaStatus.CLOSED,
        closedAt: { gte: from, lte: to },
      },
      select: {
        id: true,
        total: true,
        mesaId: true,
        mesa: { select: { id: true, name: true } },
        items: {
          select: {
            quantity: true,
            totalPrice: true,
            addedByWaiterId: true,
            addedByWaiter: { select: { id: true, name: true } },
          },
        },
      },
    })

    const byWaiterMap = new Map<
      string,
      { waiterId: string; name: string; itemsQty: number; revenue: number }
    >()
    const byMesaMap = new Map<
      string,
      { mesaId: string; name: string; comandasCount: number; revenue: number }
    >()
    let itemsQty = 0
    let revenue = 0

    for (const comanda of comandas) {
      revenue += comanda.total
      if (comanda.mesaId && comanda.mesa) {
        const row = byMesaMap.get(comanda.mesaId) ?? {
          mesaId: comanda.mesaId,
          name: comanda.mesa.name,
          comandasCount: 0,
          revenue: 0,
        }
        row.comandasCount += 1
        row.revenue += comanda.total
        byMesaMap.set(comanda.mesaId, row)
      }

      for (const item of comanda.items) {
        itemsQty += item.quantity
        const wid = item.addedByWaiterId ?? '__pdv__'
        const wname = item.addedByWaiter?.name ?? 'PDV / QR / sistema'
        const wrow = byWaiterMap.get(wid) ?? {
          waiterId: wid,
          name: wname,
          itemsQty: 0,
          revenue: 0,
        }
        wrow.itemsQty += item.quantity
        wrow.revenue += item.totalPrice
        byWaiterMap.set(wid, wrow)
      }
    }

    const byWaiter = [...byWaiterMap.values()].sort((a, b) => b.revenue - a.revenue)
    const byMesa = [...byMesaMap.values()].sort((a, b) => b.revenue - a.revenue)

    return NextResponse.json({
      from: from.toISOString(),
      to: to.toISOString(),
      summary: {
        comandasClosed: comandas.length,
        revenue,
        itemsQty,
      },
      byWaiter,
      byMesa,
    })
  } catch (error) {
    console.error('salao report:', error)
    return NextResponse.json({ error: 'Erro ao gerar relatório' }, { status: 500 })
  }
}
