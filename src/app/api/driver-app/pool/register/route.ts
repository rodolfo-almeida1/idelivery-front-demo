import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { createPoolSessionToken } from '@/lib/driver-app/auth'
import { prisma } from '@/lib/prisma/client'
import { normalizeDigits } from '@/lib/utils/brazil-phone'

/** Cadastro de piloto da rede (entregador multi-loja). */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const phone = normalizeDigits(body?.phone || '')
    const pin = String(body?.pin || '').trim()
    const name = String(body?.name || '').trim()

    if (phone.length < 10 || pin.length < 4 || name.length < 2) {
      return NextResponse.json({ error: 'Nome, telefone e PIN válidos são obrigatórios.' }, { status: 400 })
    }

    const existing = await prisma.driverAccount.findUnique({ where: { phone } })
    if (existing) {
      return NextResponse.json({ error: 'Telefone já cadastrado na rede.' }, { status: 409 })
    }

    const pinHash = await bcrypt.hash(pin, 10)
    const account = await prisma.driverAccount.create({
      data: {
        phone,
        name,
        pinHash,
        vehicleType: body?.vehicleType ? String(body.vehicleType) : 'Moto',
        vehiclePlate: body?.vehiclePlate ? String(body.vehiclePlate) : null,
        isPoolApproved: true,
      },
    })

    const sessionToken = createPoolSessionToken(account.id)

    return NextResponse.json({
      ok: true,
      sessionToken,
      mode: 'pool',
      driver: {
        id: account.id,
        name: account.name,
        phone: account.phone,
        status: account.status,
        isPoolPilot: true,
        tenantName: 'Rede iDelivery',
        tenantSlug: 'rede',
      },
    })
  } catch (e) {
    console.error('pool register', e)
    return NextResponse.json({ error: 'Erro ao cadastrar entregador.' }, { status: 500 })
  }
}
