import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import {
  forbidUnlessTenant,
  requirePresencialEnabled,
} from '@/lib/presencial/presencial-api-access'

function normalizeMesaName(value: unknown): string | null {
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

function normalizeOrder(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) return fallback
  return Math.max(0, Math.min(9999, value))
}

export async function GET(request: NextRequest) {
  try {
    const gate = await requirePresencialEnabled(request)
    if (!gate.ok) return gate.response

    const mesas = await prisma.mesa.findMany({
      where: { tenantId: gate.access.tenantId },
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
      include: {
        assignedWaiter: { select: { id: true, name: true } },
      },
    })
    return NextResponse.json({ mesas })
  } catch (error) {
    console.error('Error listing mesas:', error)
    return NextResponse.json({ error: 'Erro ao listar mesas' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const gate = await requirePresencialEnabled(request)
    if (!gate.ok) return gate.response
    const denied = forbidUnlessTenant(gate.access)
    if (denied) return denied

    const body = await request.json().catch(() => ({}))
    const name = normalizeMesaName(body.name)
    if (!name) {
      return NextResponse.json({ error: 'Nome da mesa é obrigatório' }, { status: 400 })
    }

    const maxOrder = await prisma.mesa.findFirst({
      where: { tenantId: gate.access.tenantId },
      orderBy: { order: 'desc' },
      select: { order: true },
    })
    const newOrder = normalizeOrder(body.order, (maxOrder?.order ?? 0) + 1)

    const zone = normalizeZone(body.zone)
    if (body.zone !== undefined && zone === null && body.zone !== null && body.zone !== '') {
      return NextResponse.json({ error: 'Zona inválida (máx. 40 caracteres)' }, { status: 400 })
    }

    const mesa = await prisma.mesa.create({
      data: {
        tenantId: gate.access.tenantId,
        name,
        order: newOrder,
        ...(zone !== undefined ? { zone } : {}),
      },
    })
    return NextResponse.json({ mesa })
  } catch (error) {
    console.error('Error creating mesa:', error)
    return NextResponse.json({ error: 'Erro ao criar mesa' }, { status: 500 })
  }
}
