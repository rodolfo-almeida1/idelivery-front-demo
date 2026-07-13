import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { requirePresencialComandasApi } from '@/lib/presencial/presencial-api-access'
import { suggestNextBalcaoLabel } from '@/lib/presencial/balcao-display'
import { allocateNextComandaDisplayNumber } from '@/lib/presencial/comanda-display-number'

export async function GET(request: NextRequest) {
  try {
    const gate = await requirePresencialComandasApi(request)
    if (!gate.ok) return gate.response

    const { searchParams } = request.nextUrl
    const status = searchParams.get('status')

    const where: { tenantId: string; status?: 'OPEN' | 'CLOSED' } = {
      tenantId: gate.access.tenantId,
    }
    if (gate.access.kind === 'waiter') {
      where.status = 'OPEN'
    } else if (status === 'OPEN' || status === 'CLOSED') {
      where.status = status
    }

    const take = gate.access.kind === 'waiter' ? 80 : 300
    const comandas = await prisma.comanda.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      take,
      include: {
        mesa: { select: { id: true, name: true } },
        items: {
          include: { product: { select: { id: true, name: true } } },
        },
      },
    })
    return NextResponse.json({ comandas })
  } catch (error) {
    console.error('Error listing comandas:', error)
    return NextResponse.json({ error: 'Erro ao listar comandas' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const gate = await requirePresencialComandasApi(request)
    if (!gate.ok) return gate.response

    const body = await request.json().catch(() => ({}))
    const mesaId =
      typeof body.mesaId === 'string' && body.mesaId.trim()
        ? body.mesaId.trim()
        : null
    const labelRaw =
      typeof body.label === 'string' ? body.label.trim().slice(0, 80) : ''

    const comanda = await prisma.$transaction(
      async (tx) => {
        if (mesaId) {
          const mesa = await tx.mesa.findFirst({
            where: { id: mesaId, tenantId: gate.access.tenantId },
            select: { id: true },
          })
          if (!mesa) throw new Error('MESA_NOT_FOUND')

          const existingOpen = await tx.comanda.findFirst({
            where: { tenantId: gate.access.tenantId, mesaId, status: 'OPEN' },
            include: {
              mesa: { select: { id: true, name: true } },
              items: true,
            },
            orderBy: { createdAt: 'asc' },
          })
          if (existingOpen) return existingOpen
        }

        let label: string | null = labelRaw || null
        if (!mesaId && !label) {
          const openBalcao = await tx.comanda.count({
            where: { tenantId: gate.access.tenantId, mesaId: null, status: 'OPEN' },
          })
          label = suggestNextBalcaoLabel(openBalcao)
        }

        const displayNumber = await allocateNextComandaDisplayNumber(tx, gate.access.tenantId)
        const created = await tx.comanda.create({
          data: {
            tenantId: gate.access.tenantId,
            mesaId,
            label: mesaId ? null : label,
            displayNumber,
          },
          include: {
            mesa: { select: { id: true, name: true } },
            items: true,
          },
        })

        if (created.mesaId) {
          await tx.mesa.updateMany({
            where: { id: created.mesaId, tenantId: gate.access.tenantId },
            data: { status: 'OCCUPIED' },
          })
        }
        return created
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )

    return NextResponse.json({ comanda })
  } catch (error) {
    if (error instanceof Error && error.message === 'MESA_NOT_FOUND') {
      return NextResponse.json({ error: 'Mesa não encontrada' }, { status: 400 })
    }
    if (typeof error === 'object' && error && 'code' in error && (error as { code?: string }).code === 'P2034') {
      return NextResponse.json({ error: 'A mesa recebeu outra abertura ao mesmo tempo. Atualize e tente novamente.' }, { status: 409 })
    }
    console.error('Error creating comanda:', error)
    return NextResponse.json({ error: 'Erro ao criar comanda' }, { status: 500 })
  }
}
