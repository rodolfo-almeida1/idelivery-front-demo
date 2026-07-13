import { NextRequest, NextResponse } from 'next/server'
import { getToken } from 'next-auth/jwt'
import bcrypt from 'bcryptjs'
import { AuditAction, UserRole } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { createAuditLog } from '@/lib/utils/audit'
import { rateLimiter } from '@/lib/security/rate-limiter'

const PANEL_ROLES: UserRole[] = [UserRole.TENANT_OWNER, UserRole.TENANT_STAFF]

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string; userId: string }> }
) {
  try {
    const jwt = await getToken({
      req: request,
      secret: process.env.NEXTAUTH_SECRET,
    })
    if (!jwt || jwt.role !== 'SUPER_ADMIN') {
      return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })
    }

    const { tenantId, userId } = await context.params
    if (!tenantId || !userId) {
      return NextResponse.json({ error: 'tenantId e userId são obrigatórios.' }, { status: 400 })
    }

    const body = await request.json().catch(() => ({}))
    const password = typeof body.password === 'string' ? body.password : ''

    if (password.length < 6) {
      return NextResponse.json({ error: 'Senha deve ter pelo menos 6 caracteres.' }, { status: 400 })
    }

    const rl = rateLimiter.check(`tenant-user-reset-password:${userId}`, {
      windowMs: 60 * 60 * 1000,
      max: 10,
    })
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Limite de redefinições para esta conta. Tente mais tarde.' },
        { status: 429 }
      )
    }

    const user = await prisma.user.findFirst({
      where: {
        id: userId,
        tenantId,
        role: { in: PANEL_ROLES },
      },
      select: { id: true, email: true, name: true, role: true },
    })

    if (!user) {
      return NextResponse.json({ error: 'Conta não encontrada nesta loja.' }, { status: 404 })
    }

    const hashed = await bcrypt.hash(password, 10)

    await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashed,
        passwordInviteTokenHash: null,
        passwordInviteExpiresAt: null,
      },
    })

    await createAuditLog({
      action: AuditAction.UPDATE,
      entityType: 'TENANT_USER_PASSWORD_RESET',
      entityId: user.id,
      tenantId,
      userId: jwt.sub!,
      notes: `Senha redefinida pelo Admin Master. Conta: ${user.email} (${user.role})`,
    })

    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[tenant-user-reset-password]', e)
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Erro ao redefinir senha.' },
      { status: 500 }
    )
  }
}
