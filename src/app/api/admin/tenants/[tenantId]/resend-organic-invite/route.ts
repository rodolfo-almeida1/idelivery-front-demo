import { NextRequest, NextResponse } from 'next/server'
import { getToken } from 'next-auth/jwt'
import { prisma } from '@/lib/prisma/client'
import { UserRole } from '@prisma/client'
import { AuditAction } from '@prisma/client'
import { createAuditLog } from '@/lib/utils/audit'
import { hashTenantOrganicInviteToken, newOrganicInvitePlainToken } from '@/lib/auth/tenant-organic-invite'
import { ORGANIC_INVITE_VALID_DAYS, sendOrganicInviteOutreach } from '@/lib/admin/organic-invite-outreach'
import { rateLimiter } from '@/lib/security/rate-limiter'

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  try {
    const jwt = await getToken({
      req: request,
      secret: process.env.NEXTAUTH_SECRET,
    })
    if (!jwt || jwt.role !== 'SUPER_ADMIN') {
      return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })
    }

    const { tenantId } = await context.params
    if (!tenantId) {
      return NextResponse.json({ error: 'tenantId obrigatório.' }, { status: 400 })
    }

    const rl = rateLimiter.check(`resend-organic-invite:${tenantId}`, {
      windowMs: 60 * 60 * 1000,
      max: 8,
    })
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Limite de reenvios por hora para esta loja. Tente mais tarde.' },
        { status: 429 }
      )
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, name: true, slug: true, phone: true },
    })
    if (!tenant) {
      return NextResponse.json({ error: 'Loja não encontrada.' }, { status: 404 })
    }

    const owner = await prisma.user.findFirst({
      where: {
        tenantId: tenant.id,
        role: UserRole.TENANT_OWNER,
        isActive: true,
        password: null,
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true, name: true, email: true, phone: true },
    })

    if (!owner) {
      return NextResponse.json(
        {
          error:
            'Não há dono pendente de primeira senha nesta loja. Se o lojista já criou senha, use “Esqueci minha senha” no login.',
        },
        { status: 400 }
      )
    }

    const plainToken = newOrganicInvitePlainToken()
    const tokenHash = hashTenantOrganicInviteToken(plainToken)
    const expiresAt = new Date(Date.now() + ORGANIC_INVITE_VALID_DAYS * 24 * 60 * 60 * 1000)

    await prisma.user.update({
      where: { id: owner.id },
      data: {
        passwordInviteTokenHash: tokenHash,
        passwordInviteExpiresAt: expiresAt,
      },
    })

    await createAuditLog({
      action: AuditAction.UPDATE,
      entityType: 'TENANT_ORGANIC_INVITE_RESEND',
      entityId: tenant.id,
      tenantId: tenant.id,
      userId: jwt.sub!,
      notes: `Reenvio de convite orgânico. Dono: ${owner.email}`,
    })

    const phoneDigits = String(owner.phone || tenant.phone || '').trim()
    const outreach = await sendOrganicInviteOutreach({
      ownerName: owner.name,
      storeName: tenant.name,
      email: owner.email,
      tenantSlug: tenant.slug,
      plainToken,
      phoneDigits,
      isResend: true,
    })

    return NextResponse.json({ ok: true, warnings: outreach.warnings })
  } catch (e) {
    console.error('[resend-organic-invite]', e)
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Erro ao reenviar convite.' },
      { status: 500 }
    )
  }
}
