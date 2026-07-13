import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma/client'
import { requireTenantOwner } from '@/lib/auth/require-tenant-access'
import {
  scopesForPreset,
  staffRoleForPreset,
  type TeamPermissionPreset,
} from '@/lib/auth/tenant-permissions'

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const gate = await requireTenantOwner(request)
  if (!gate.ok) return gate.response

  const { userId } = await params
  const body = await request.json().catch(() => ({}))

  const user = await prisma.user.findFirst({
    where: { id: userId, tenantId: gate.tenantId, role: 'TENANT_STAFF' },
    select: { id: true, staff: { select: { id: true } } },
  })
  if (!user) {
    return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 })
  }

  const data: {
    name?: string
    isActive?: boolean
    password?: string
    passwordInviteTokenHash?: null
    passwordInviteExpiresAt?: null
  } = {}

  if (typeof body.name === 'string' && body.name.trim().length >= 2) {
    data.name = body.name.trim().slice(0, 80)
  }
  if (typeof body.isActive === 'boolean') {
    data.isActive = body.isActive
  }
  if (typeof body.password === 'string' && body.password.length >= 6) {
    data.password = await bcrypt.hash(body.password, 10)
    data.passwordInviteTokenHash = null
    data.passwordInviteExpiresAt = null
  }

  const preset = body.preset as TeamPermissionPreset | undefined
  const prepStationSlugs = Array.isArray(body?.prepStationSlugs)
    ? body.prepStationSlugs.filter((s: unknown): s is string => typeof s === 'string')
    : undefined

  await prisma.$transaction(async (tx) => {
    if (Object.keys(data).length > 0) {
      await tx.user.update({ where: { id: userId }, data })
    }

    if (preset) {
      const permissions = {
        preset,
        scopes: scopesForPreset(preset),
        prepStationSlugs: preset === 'kitchen' ? (prepStationSlugs ?? null) : null,
      }
      await tx.staff.update({
        where: { userId },
        data: {
          role: staffRoleForPreset(preset),
          permissions,
          isActive: data.isActive ?? undefined,
        },
      })
    } else if (typeof body.isActive === 'boolean' && user.staff) {
      await tx.staff.update({
        where: { userId },
        data: { isActive: body.isActive },
      })
    }
  })

  return NextResponse.json({ ok: true })
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const gate = await requireTenantOwner(request)
  if (!gate.ok) return gate.response

  const { userId } = await params

  const user = await prisma.user.findFirst({
    where: { id: userId, tenantId: gate.tenantId, role: 'TENANT_STAFF' },
    select: { id: true },
  })
  if (!user) {
    return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 })
  }

  await prisma.$transaction(async (tx) => {
    await tx.staff.updateMany({
      where: { userId },
      data: { isActive: false },
    })
    await tx.user.update({
      where: { id: userId },
      data: { isActive: false },
    })
  })

  return NextResponse.json({ ok: true })
}
