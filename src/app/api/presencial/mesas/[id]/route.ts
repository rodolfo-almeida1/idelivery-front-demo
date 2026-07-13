import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { MesaStatus } from '@prisma/client'
import {
  forbidUnlessTenant,
  requirePresencialEnabled,
} from '@/lib/presencial/presencial-api-access'

function normalizeMesaName(value: unknown): string | undefined | null {
  if (value === undefined) return undefined
  if (typeof value !== 'string') return null
  const text = value.trim().replace(/\s+/g, ' ')
  if (text.length < 1 || text.length > 40) return null
  return text
}

function normalizeZone(value: unknown): string | null | undefined {
  if (value === undefined) return undefined
  if (value === null || value === '') return null
  if (typeof value !== 'string') return null
  const text = value.trim().slice(0, 40)
  return text || null
}

function normalizeOrder(value: unknown): number | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'number' || !Number.isInteger(value)) return undefined
  return Math.max(0, Math.min(9999, value))
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requirePresencialEnabled(request)
    if (!gate.ok) return gate.response

    const { id } = await params
    const mesa = await prisma.mesa.findFirst({
      where: { id, tenantId: gate.access.tenantId },
    })
    if (!mesa) {
      return NextResponse.json({ error: 'Mesa não encontrada' }, { status: 404 })
    }
    return NextResponse.json({ mesa })
  } catch (error) {
    console.error('Error fetching mesa:', error)
    return NextResponse.json({ error: 'Erro ao buscar mesa' }, { status: 500 })
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requirePresencialEnabled(request)
    if (!gate.ok) return gate.response
    const denied = forbidUnlessTenant(gate.access)
    if (denied) return denied

    const { id } = await params
    const existing = await prisma.mesa.findFirst({
      where: { id, tenantId: gate.access.tenantId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Mesa não encontrada' }, { status: 404 })
    }

    const body = await request.json().catch(() => ({}))
    const { name, order, status, zone, assignedWaiterId } = body
    const data: {
      name?: string
      order?: number
      status?: MesaStatus
      zone?: string | null
      assignedWaiterId?: string | null
    } = {}
    const normalizedName = normalizeMesaName(name)
    if (normalizedName === null) {
      return NextResponse.json({ error: 'Nome da mesa deve ter até 40 caracteres' }, { status: 400 })
    }
    if (normalizedName) data.name = normalizedName
    const normalizedOrder = normalizeOrder(order)
    if (normalizedOrder !== undefined) data.order = normalizedOrder
    if (status === 'FREE' || status === 'OCCUPIED') data.status = status as MesaStatus
    const normalizedZone = normalizeZone(zone)
    if (zone !== undefined) {
      if (normalizedZone === null && zone !== null && zone !== '') {
        return NextResponse.json({ error: 'Zona inválida' }, { status: 400 })
      }
      data.zone = normalizedZone ?? null
    }

    if (assignedWaiterId !== undefined) {
      if (assignedWaiterId === null || assignedWaiterId === '') {
        data.assignedWaiterId = null
      } else if (typeof assignedWaiterId !== 'string') {
        return NextResponse.json({ error: 'Garçom inválido' }, { status: 400 })
      } else {
        const waiter = await prisma.presencialWaiter.findFirst({
          where: {
            id: assignedWaiterId,
            tenantId: gate.access.tenantId,
            isActive: true,
          },
          select: { id: true },
        })
        if (!waiter) {
          return NextResponse.json({ error: 'Garçom não encontrado ou inativo' }, { status: 400 })
        }
        data.assignedWaiterId = waiter.id
      }
    }

    if (status === 'FREE') {
      const openComanda = await prisma.comanda.findFirst({
        where: { tenantId: gate.access.tenantId, mesaId: id, status: 'OPEN' },
        select: { id: true },
      })
      if (openComanda) {
        return NextResponse.json({ error: 'Não é possível liberar mesa com comanda aberta' }, { status: 400 })
      }
    }

    const mesa = await prisma.mesa.update({
      where: { id },
      data,
      include: {
        assignedWaiter: { select: { id: true, name: true } },
      },
    })
    return NextResponse.json({ mesa })
  } catch (error) {
    console.error('Error updating mesa:', error)
    return NextResponse.json({ error: 'Erro ao atualizar mesa' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requirePresencialEnabled(request)
    if (!gate.ok) return gate.response
    const denied = forbidUnlessTenant(gate.access)
    if (denied) return denied

    const { id } = await params
    const existing = await prisma.mesa.findFirst({
      where: { id, tenantId: gate.access.tenantId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Mesa não encontrada' }, { status: 404 })
    }

    const linkedComanda = await prisma.comanda.findFirst({
      where: { tenantId: gate.access.tenantId, mesaId: id },
      select: { id: true },
    })
    if (linkedComanda) {
      return NextResponse.json({ error: 'Não é possível excluir mesa com histórico de comandas. Renomeie ou deixe sem uso.' }, { status: 400 })
    }

    await prisma.mesa.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Error deleting mesa:', error)
    return NextResponse.json({ error: 'Erro ao excluir mesa' }, { status: 500 })
  }
}
