import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { requireTenantOwner } from '@/lib/auth/require-tenant-access'
import {
  buildTeamInviteUrl,
  hashTeamInviteToken,
  newTeamInvitePlainToken,
  teamInviteExpiresAt,
} from '@/lib/auth/team-invite'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const gate = await requireTenantOwner(request)
  if (!gate.ok) return gate.response

  const { userId } = await params

  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      tenantId: gate.tenantId,
      role: 'TENANT_STAFF',
      isActive: true,
      password: null,
    },
    select: { id: true },
  })

  if (!user) {
    return NextResponse.json(
      { error: 'Usuário não encontrado ou já possui senha definida' },
      { status: 404 }
    )
  }

  const plainToken = newTeamInvitePlainToken()
  await prisma.user.update({
    where: { id: userId },
    data: {
      passwordInviteTokenHash: hashTeamInviteToken(plainToken),
      passwordInviteExpiresAt: teamInviteExpiresAt(),
    },
  })

  return NextResponse.json({
    ok: true,
    inviteUrl: buildTeamInviteUrl(plainToken),
  })
}
