import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/config'
import { prisma } from '@/lib/prisma/client'

/** Aprovação em lote de pilotos. Body: { ids: string[], approve: boolean } */
export async function POST(request: NextRequest) {
  await requireRole('SUPER_ADMIN')
  const body = await request.json().catch(() => ({}))
  const ids = Array.isArray(body.ids) ? (body.ids as string[]) : []
  const approve = Boolean(body.approve ?? true)

  if (ids.length === 0)
    return NextResponse.json({ error: 'IDs obrigatórios' }, { status: 400 })

  const { count } = await prisma.driverAccount.updateMany({
    where: { id: { in: ids } },
    data: { isPoolApproved: approve },
  })

  return NextResponse.json({ ok: true, updated: count })
}
