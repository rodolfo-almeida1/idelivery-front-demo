import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/config'
import { prisma } from '@/lib/prisma/client'

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  await requireRole('SUPER_ADMIN')

  const body = await request.json().catch(() => ({}))
  if (typeof body.driverPoolEnabled !== 'boolean')
    return NextResponse.json({ error: 'driverPoolEnabled obrigatório' }, { status: 400 })

  const tenant = await prisma.tenant.update({
    where: { id: params.id },
    data: { driverPoolEnabled: body.driverPoolEnabled },
    select: { id: true, name: true, driverPoolEnabled: true },
  })

  return NextResponse.json({ ok: true, tenant })
}
