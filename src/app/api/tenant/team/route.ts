import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma/client'
import { requireTenantOwner } from '@/lib/auth/require-tenant-access'
import {
  formatPresetLabel,
  parseStaffPermissions,
  scopesForPreset,
  staffRoleForPreset,
  type TeamPermissionPreset,
} from '@/lib/auth/tenant-permissions'
import {
  buildTeamInviteUrl,
  hashTeamInviteToken,
  newTeamInvitePlainToken,
  teamInviteExpiresAt,
} from '@/lib/auth/team-invite'
import { normalizeLoginEmail } from '@/lib/auth/credentials-login-shared'

function serializeMember(row: {
  id: string
  name: string
  email: string
  role: string
  isActive: boolean
  password: string | null
  passwordInviteTokenHash: string | null
  passwordInviteExpiresAt: Date | null
  staff: { role: string; permissions: unknown; isActive: boolean } | null
}) {
  const perms = parseStaffPermissions(row.staff?.permissions)
  const invitePending =
    !row.password &&
    Boolean(row.passwordInviteTokenHash) &&
    Boolean(row.passwordInviteExpiresAt && row.passwordInviteExpiresAt > new Date())

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    isActive: row.isActive && (row.staff?.isActive ?? true),
    hasPassword: Boolean(row.password),
    invitePending,
    preset: perms?.preset ?? null,
    presetLabel: formatPresetLabel(perms),
    scopes: perms?.scopes ?? [],
    prepStationSlugs: perms?.prepStationSlugs ?? null,
    staffRole: row.staff?.role ?? null,
  }
}

export async function GET(request: NextRequest) {
  const gate = await requireTenantOwner(request)
  if (!gate.ok) return gate.response

  const users = await prisma.user.findMany({
    where: {
      tenantId: gate.tenantId,
      role: { in: ['TENANT_OWNER', 'TENANT_STAFF'] },
    },
    orderBy: [{ role: 'asc' }, { name: 'asc' }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      password: true,
      passwordInviteTokenHash: true,
      passwordInviteExpiresAt: true,
      staff: {
        select: { role: true, permissions: true, isActive: true },
      },
    },
  })

  return NextResponse.json({
    members: users.map(serializeMember),
  })
}

export async function POST(request: NextRequest) {
  const gate = await requireTenantOwner(request)
  if (!gate.ok) return gate.response

  const body = await request.json().catch(() => ({}))
  const name = String(body?.name ?? '').trim().slice(0, 80)
  const email = normalizeLoginEmail(String(body?.email ?? ''))
  const preset = String(body?.preset ?? 'kitchen') as TeamPermissionPreset
  const password = body?.password ? String(body.password) : ''
  const prepStationSlugs = Array.isArray(body?.prepStationSlugs)
    ? body.prepStationSlugs.filter((s: unknown): s is string => typeof s === 'string')
    : null

  if (!name || name.length < 2) {
    return NextResponse.json({ error: 'Informe o nome' }, { status: 400 })
  }
  if (!email || !email.includes('@')) {
    return NextResponse.json({ error: 'E-mail inválido' }, { status: 400 })
  }
  if (password && password.length < 6) {
    return NextResponse.json({ error: 'A senha deve ter pelo menos 6 caracteres' }, { status: 400 })
  }

  const existing = await prisma.user.findFirst({
    where: { tenantId: gate.tenantId, email: { equals: email, mode: 'insensitive' } },
    select: { id: true },
  })
  if (existing) {
    return NextResponse.json({ error: 'Já existe um usuário com este e-mail nesta loja' }, { status: 409 })
  }

  const permissions = {
    preset,
    scopes: scopesForPreset(preset),
    prepStationSlugs: preset === 'kitchen' ? prepStationSlugs : null,
  }

  let inviteUrl: string | null = null
  let plainToken: string | null = null

  const created = await prisma.$transaction(async (tx) => {
    const userData: {
      name: string
      email: string
      role: 'TENANT_STAFF'
      tenantId: string
      isActive: boolean
      password?: string
      passwordInviteTokenHash?: string
      passwordInviteExpiresAt?: Date
    } = {
      name,
      email,
      role: 'TENANT_STAFF',
      tenantId: gate.tenantId,
      isActive: true,
    }

    if (password) {
      userData.password = await bcrypt.hash(password, 10)
    } else {
      plainToken = newTeamInvitePlainToken()
      userData.passwordInviteTokenHash = hashTeamInviteToken(plainToken)
      userData.passwordInviteExpiresAt = teamInviteExpiresAt()
    }

    const user = await tx.user.create({
      data: userData,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        password: true,
        passwordInviteTokenHash: true,
        passwordInviteExpiresAt: true,
      },
    })

    await tx.staff.create({
      data: {
        userId: user.id,
        tenantId: gate.tenantId,
        role: staffRoleForPreset(preset),
        permissions,
        isActive: true,
      },
    })

    return user
  })

  if (plainToken) {
    inviteUrl = buildTeamInviteUrl(plainToken)
  }

  const staff = await prisma.staff.findUnique({
    where: { userId: created.id },
    select: { role: true, permissions: true, isActive: true },
  })

  return NextResponse.json({
    member: serializeMember({ ...created, staff }),
    inviteUrl,
  })
}
