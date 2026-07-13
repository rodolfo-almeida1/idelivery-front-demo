import { NextRequest, NextResponse } from 'next/server'
import { CashMovementType } from '@prisma/client'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { roundMoney } from '@/lib/cash-register/payment-details'

function parseAmount(raw: unknown): number | null {
  const n = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(n) || n <= 0) return null
  return roundMoney(n)
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const { id: shiftId } = await params
    const shift = await prisma.cashShift.findFirst({
      where: { id: shiftId, tenantId, status: 'OPEN' },
    })
    if (!shift) {
      return NextResponse.json({ error: 'Caixa não encontrado ou já fechado' }, { status: 404 })
    }

    const body = await request.json().catch(() => ({}))
    const type = body.type === 'WITHDRAWAL' ? CashMovementType.WITHDRAWAL : CashMovementType.SUPPLY
    const amount = parseAmount(body.amount)
    if (amount === null) {
      return NextResponse.json({ error: 'Informe um valor válido maior que zero' }, { status: 400 })
    }

    const notes =
      typeof body.notes === 'string' && body.notes.trim() ? body.notes.trim().slice(0, 300) : null
    const createdByName =
      typeof session.user.name === 'string' && session.user.name.trim()
        ? session.user.name.trim()
        : session.user.email ?? null

    const movement = await prisma.cashMovement.create({
      data: {
        shiftId,
        type,
        amount,
        notes,
        createdByName,
      },
    })

    return NextResponse.json({
      movement: {
        id: movement.id,
        type: movement.type,
        amount: movement.amount,
        notes: movement.notes,
        createdAt: movement.createdAt.toISOString(),
        createdByName: movement.createdByName,
      },
    })
  } catch (e) {
    console.error('[POST /api/cash-register/shift/.../movements]', e)
    return NextResponse.json({ error: 'Erro ao registrar movimento' }, { status: 500 })
  }
}
