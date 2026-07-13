import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import { UserRole } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { canManageCommercialAffiliateProfile } from '@/lib/affiliate/commercial-profile'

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

  const profile = await prisma.affiliateProfile.findUnique({
    where: { id },
    include: { user: { select: { id: true, role: true } } },
  })
  if (!profile) {
    return NextResponse.json({ error: 'Afiliado não encontrado' }, { status: 404 })
  }

  const referralCount = await prisma.tenant.count({
    where: { referredByUserId: profile.userId },
  })

  if (body.promoteToCommercial === true) {
    if (profile.user.role === UserRole.AFFILIATE) {
      return NextResponse.json({ error: 'Este usuário já é parceiro comercial oficial.' }, { status: 400 })
    }
    const updated = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: profile.user.id },
        data: { role: UserRole.AFFILIATE },
      })
      return tx.affiliateProfile.update({
        where: { id },
        data: {
          notes:
            profile.notes && !profile.notes.includes('Indique e Ganhe')
              ? profile.notes
              : 'Parceiro comercial confirmado pelo admin.',
        },
        include: {
          user: { select: { id: true, email: true, name: true, isActive: true, role: true } },
        },
      })
    })
    const count = await prisma.tenant.count({ where: { referredByUserId: updated.userId } })
    return NextResponse.json({
      affiliate: {
        id: updated.id,
        userId: updated.userId,
        code: updated.code,
        commissionPercent: updated.commissionPercent,
        isActive: updated.isActive,
        notes: updated.notes,
        user: updated.user,
        referralCount: count,
        promoted: true,
      },
    })
  }

  if (!canManageCommercialAffiliateProfile({ userRole: profile.user.role, referralCount })) {
    return NextResponse.json(
      { error: 'Este perfil pertence ao programa Indique e Ganhe de lojistas, não a um parceiro comercial.' },
      { status: 403 }
    )
  }

  const data: {
    isActive?: boolean
    commissionPercent?: number
    notes?: string | null
  } = {}

  if (typeof body.isActive === 'boolean') {
    data.isActive = body.isActive
  }
  if (body.commissionPercent !== undefined && body.commissionPercent !== null) {
    const pct = Number(body.commissionPercent)
    if (Number.isNaN(pct) || pct < 0 || pct > 100) {
      return NextResponse.json({ error: 'Comissão deve ser entre 0 e 100' }, { status: 400 })
    }
    data.commissionPercent = pct
  }
  if (body.notes !== undefined) {
    data.notes = body.notes === null || body.notes === '' ? null : String(body.notes)
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: 'Nenhum campo para atualizar' }, { status: 400 })
  }

  const updated = await prisma.affiliateProfile.update({
    where: { id },
    data,
    include: {
      user: { select: { id: true, email: true, name: true, isActive: true } },
    },
  })

  const updatedReferralCount = await prisma.tenant.count({
    where: { referredByUserId: updated.userId },
  })

  return NextResponse.json({
    affiliate: {
      id: updated.id,
      userId: updated.userId,
      code: updated.code,
      commissionPercent: updated.commissionPercent,
      isActive: updated.isActive,
      notes: updated.notes,
      user: updated.user,
      referralCount: updatedReferralCount,
    },
  })
}
