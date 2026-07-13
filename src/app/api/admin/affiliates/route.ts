import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import { prisma } from '@/lib/prisma/client'
import bcrypt from 'bcryptjs'
import { UserRole } from '@prisma/client'
import { createUniqueAffiliateCode } from '@/lib/affiliate/affiliate-code'
import { commercialAffiliateListWhere } from '@/lib/affiliate/commercial-profile'

async function ensureSuperAdmin() {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'SUPER_ADMIN') return null
  return session
}

export async function GET() {
  const session = await ensureSuperAdmin()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }

  const profiles = await prisma.affiliateProfile.findMany({
    where: commercialAffiliateListWhere,
    orderBy: { createdAt: 'desc' },
    include: {
      user: {
        select: { id: true, email: true, name: true, isActive: true, role: true },
      },
    },
  })

  const withCounts = await Promise.all(
    profiles.map(async (p) => {
      const referralCount = await prisma.tenant.count({
        where: { referredByUserId: p.userId },
      })
      return {
        id: p.id,
        userId: p.userId,
        code: p.code,
        commissionPercent: p.commissionPercent,
        isActive: p.isActive,
        notes: p.notes,
        createdAt: p.createdAt,
        user: p.user,
        referralCount,
      }
    })
  )

  return NextResponse.json({ affiliates: withCounts })
}

export async function POST(request: NextRequest) {
  const session = await ensureSuperAdmin()
  if (!session) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const { name, email, password, commissionPercent } = body

    if (!name || !email || !password) {
      return NextResponse.json({ error: 'Nome, e-mail e senha são obrigatórios' }, { status: 400 })
    }

    if (typeof password !== 'string' || password.length < 6) {
      return NextResponse.json({ error: 'Senha deve ter pelo menos 6 caracteres' }, { status: 400 })
    }

    let pct = 15
    if (commissionPercent !== undefined && commissionPercent !== null) {
      pct = Number(commissionPercent)
      if (Number.isNaN(pct) || pct < 0 || pct > 100) {
        return NextResponse.json({ error: 'Comissão deve ser entre 0 e 100' }, { status: 400 })
      }
    }

    const emailNorm = String(email).trim().toLowerCase()
    const existing = await prisma.user.findFirst({
      where: { email: { equals: emailNorm, mode: 'insensitive' } },
      select: { id: true },
    })
    if (existing) {
      return NextResponse.json({ error: 'Este e-mail já está em uso' }, { status: 400 })
    }

    const hashed = await bcrypt.hash(password, 10)

    const profile = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: String(name).trim(),
          email: emailNorm,
          password: hashed,
          role: UserRole.AFFILIATE,
          tenantId: null,
          isActive: true,
        },
      })

      const code = await createUniqueAffiliateCode(async (c) => {
        const found = await tx.affiliateProfile.findUnique({ where: { code: c } })
        return !!found
      })

      return tx.affiliateProfile.create({
        data: {
          userId: user.id,
          code,
          commissionPercent: pct,
          isActive: true,
        },
        include: {
          user: { select: { id: true, email: true, name: true, isActive: true } },
        },
      })
    })

    return NextResponse.json({
      affiliate: {
        id: profile.id,
        userId: profile.userId,
        code: profile.code,
        commissionPercent: profile.commissionPercent,
        isActive: profile.isActive,
        user: profile.user,
        referralCount: 0,
      },
    })
  } catch (e) {
    console.error('[admin/affiliates POST]', e)
    return NextResponse.json({ error: 'Erro ao criar afiliado' }, { status: 500 })
  }
}
