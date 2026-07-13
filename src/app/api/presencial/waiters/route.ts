import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma/client'
import {
  forbidUnlessTenant,
  requirePresencialEnabled,
} from '@/lib/presencial/presencial-api-access'
import { normalizeWaiterPhone } from '@/lib/waiter-app/phone'

function normalizePin(pin: unknown): string | null {
  if (typeof pin !== 'string') return null
  const d = pin.replace(/\D/g, '')
  if (d.length < 4 || d.length > 6) return null
  return d
}

function normalizeWaiterName(name: unknown): string | null {
  if (typeof name !== 'string') return null
  const text = name.trim().replace(/\s+/g, ' ')
  if (text.length < 2 || text.length > 50) return null
  return text
}

function normalizeOrder(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) return fallback
  return Math.max(0, Math.min(9999, value))
}

export async function GET(request: NextRequest) {
  try {
    const gate = await requirePresencialEnabled(request)
    if (!gate.ok) return gate.response
    const denied = forbidUnlessTenant(gate.access)
    if (denied) return denied

    const tenant = await prisma.tenant.findUnique({
      where: { id: gate.access.tenantId },
      select: { presencialGarcomEnabled: true },
    })
    if (!tenant?.presencialGarcomEnabled) {
      return NextResponse.json({ error: 'Painel do garçom desativado' }, { status: 403 })
    }

    const waiters = await prisma.presencialWaiter.findMany({
      where: { tenantId: gate.access.tenantId },
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        phone: true,
        isActive: true,
        order: true,
        createdAt: true,
        updatedAt: true,
      },
    })
    return NextResponse.json({ waiters })
  } catch (e) {
    console.error('[waiters GET]', e)
    return NextResponse.json({ error: 'Erro ao listar garçons' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const gate = await requirePresencialEnabled(request)
    if (!gate.ok) return gate.response
    const denied = forbidUnlessTenant(gate.access)
    if (denied) return denied

    const tenant = await prisma.tenant.findUnique({
      where: { id: gate.access.tenantId },
      select: { presencialGarcomEnabled: true },
    })
    if (!tenant?.presencialGarcomEnabled) {
      return NextResponse.json({ error: 'Painel do garçom desativado' }, { status: 403 })
    }

    const body = await request.json().catch(() => ({}))
    const name = normalizeWaiterName(body.name)
    const phone = normalizeWaiterPhone(body.phone)
    const pin = normalizePin(body.pin)
    if (!name) {
      return NextResponse.json({ error: 'Nome deve ter entre 2 e 50 caracteres' }, { status: 400 })
    }
    if (!phone) {
      return NextResponse.json({ error: 'Informe um telefone válido (com DDD)' }, { status: 400 })
    }
    if (!pin) {
      return NextResponse.json({ error: 'PIN numérico de 4 a 6 dígitos' }, { status: 400 })
    }

    const maxOrder = await prisma.presencialWaiter.findFirst({
      where: { tenantId: gate.access.tenantId },
      orderBy: { order: 'desc' },
      select: { order: true },
    })
    const order = normalizeOrder(body.order, (maxOrder?.order ?? 0) + 1)

    const pinHash = await bcrypt.hash(pin, 10)
    const waiter = await prisma.presencialWaiter.create({
      data: {
        tenantId: gate.access.tenantId,
        name,
        phone,
        pinHash,
        order,
        isActive: body.isActive === false ? false : true,
      },
      select: {
        id: true,
        name: true,
        phone: true,
        isActive: true,
        order: true,
        createdAt: true,
        updatedAt: true,
      },
    })
    return NextResponse.json({ waiter })
  } catch (e: unknown) {
    const code = typeof e === 'object' && e !== null && 'code' in e ? (e as { code?: string }).code : ''
    if (code === 'P2002') {
      return NextResponse.json(
        { error: 'Já existe um garçom com este nome ou telefone' },
        { status: 400 }
      )
    }
    console.error('[waiters POST]', e)
    return NextResponse.json({ error: 'Erro ao criar garçom' }, { status: 500 })
  }
}
