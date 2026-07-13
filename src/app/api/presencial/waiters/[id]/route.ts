import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma/client'
import {
  forbidUnlessTenant,
  requirePresencialEnabled,
} from '@/lib/presencial/presencial-api-access'
import { normalizeWaiterPhone } from '@/lib/waiter-app/phone'

function normalizePin(pin: unknown): string | null | undefined {
  if (pin === undefined || pin === null || pin === '') return undefined
  if (typeof pin !== 'string') return null
  const d = pin.replace(/\D/g, '')
  if (d.length < 4 || d.length > 6) return null
  return d
}

function normalizeWaiterName(name: unknown): string | undefined | null {
  if (name === undefined) return undefined
  if (typeof name !== 'string') return null
  const text = name.trim().replace(/\s+/g, ' ')
  if (text.length < 2 || text.length > 50) return null
  return text
}

function normalizeOrder(value: unknown): number | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'number' || !Number.isInteger(value)) return undefined
  return Math.max(0, Math.min(9999, value))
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

    const tenant = await prisma.tenant.findUnique({
      where: { id: gate.access.tenantId },
      select: { presencialGarcomEnabled: true },
    })
    if (!tenant?.presencialGarcomEnabled) {
      return NextResponse.json({ error: 'Painel do garçom desativado' }, { status: 403 })
    }

    const { id } = await params
    const existing = await prisma.presencialWaiter.findFirst({
      where: { id, tenantId: gate.access.tenantId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Garçom não encontrado' }, { status: 404 })
    }

    const body = await request.json().catch(() => ({}))
    const data: { name?: string; phone?: string | null; order?: number; isActive?: boolean; pinHash?: string } =
      {}
    const normalizedName = normalizeWaiterName(body.name)
    if (normalizedName === null) {
      return NextResponse.json({ error: 'Nome deve ter entre 2 e 50 caracteres' }, { status: 400 })
    }
    if (normalizedName) data.name = normalizedName

    if (body.phone !== undefined) {
      if (body.phone === null || body.phone === '') {
        data.phone = null
      } else {
        const normalizedPhone = normalizeWaiterPhone(body.phone)
        if (!normalizedPhone) {
          return NextResponse.json({ error: 'Telefone inválido' }, { status: 400 })
        }
        data.phone = normalizedPhone
      }
    }

    const normalizedOrder = normalizeOrder(body.order)
    if (normalizedOrder !== undefined) data.order = normalizedOrder
    if (typeof body.isActive === 'boolean') data.isActive = body.isActive

    const pin = normalizePin(body.pin)
    if (pin === null) {
      return NextResponse.json({ error: 'PIN numérico de 4 a 6 dígitos' }, { status: 400 })
    }
    if (typeof pin === 'string') {
      data.pinHash = await bcrypt.hash(pin, 10)
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: 'Nada para atualizar' }, { status: 400 })
    }

    const waiter = await prisma.presencialWaiter.update({
      where: { id },
      data,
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
    console.error('[waiters PATCH]', e)
    return NextResponse.json({ error: 'Erro ao atualizar garçom' }, { status: 500 })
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

    const tenant = await prisma.tenant.findUnique({
      where: { id: gate.access.tenantId },
      select: { presencialGarcomEnabled: true },
    })
    if (!tenant?.presencialGarcomEnabled) {
      return NextResponse.json({ error: 'Painel do garçom desativado' }, { status: 403 })
    }

    const { id } = await params
    const existing = await prisma.presencialWaiter.findFirst({
      where: { id, tenantId: gate.access.tenantId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Garçom não encontrado' }, { status: 404 })
    }

    const used = await prisma.comandaItem.findFirst({
      where: { addedByWaiterId: id },
      select: { id: true },
    })
    if (used) {
      const waiter = await prisma.presencialWaiter.update({
        where: { id },
        data: { isActive: false },
        select: { id: true, name: true, isActive: true, order: true, createdAt: true, updatedAt: true },
      })
      return NextResponse.json({ ok: true, archived: true, waiter })
    }

    await prisma.presencialWaiter.delete({ where: { id } })
    return NextResponse.json({ ok: true, archived: false })
  } catch (e) {
    console.error('[waiters DELETE]', e)
    return NextResponse.json({ error: 'Erro ao excluir garçom' }, { status: 500 })
  }
}
