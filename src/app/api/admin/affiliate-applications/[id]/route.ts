import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import { prisma } from '@/lib/prisma/client'
import { AffiliateApplicationStatus } from '@prisma/client'

async function ensureSuperAdmin() {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'SUPER_ADMIN') return null
  return session
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await ensureSuperAdmin()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }

  const { id } = await params
  const body = await request.json().catch(() => ({}))
  const nextStatus = String(body.status || '').toUpperCase()

  if (!['PENDING', 'APPROVED', 'REJECTED'].includes(nextStatus)) {
    return NextResponse.json({ error: 'Status inválido' }, { status: 400 })
  }

  const updated = await prisma.affiliateApplication.update({
    where: { id },
    data: {
      status: nextStatus as AffiliateApplicationStatus,
      reviewedByUserId: session.user.id,
      reviewedAt: new Date(),
    },
    select: {
      id: true,
      status: true,
      reviewedByUserId: true,
      reviewedAt: true,
    },
  })

  return NextResponse.json({ application: updated })
}
