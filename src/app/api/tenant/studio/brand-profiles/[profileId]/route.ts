import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { prisma } from '@/lib/prisma/client'

function normalizeHexColor(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null
  if (typeof raw !== 'string') return null
  const s = raw.trim()
  if (s.length < 4 || s.length > 32) return null
  return s.slice(0, 32)
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { profileId: string } }
) {
  try {
    const auth = await requireTenantPlanCapability(request, 'studioAi')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const { profileId } = params
    const existing = await prisma.studioBrandProfile.findFirst({
      where: { id: profileId, tenantId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Perfil não encontrado' }, { status: 404 })
    }

    const body = await request.json().catch(() => ({}))
    const data: {
      name?: string
      description?: string | null
      visualStyleNotes?: string | null
      primaryColorOverride?: string | null
      secondaryColorOverride?: string | null
      buttonColorOverride?: string | null
    } = {}

    if (typeof body.name === 'string') {
      const n = body.name.trim().slice(0, 120)
      if (!n) {
        return NextResponse.json({ error: 'Nome inválido' }, { status: 400 })
      }
      data.name = n
    }
    if (body.description !== undefined) {
      data.description =
        typeof body.description === 'string' ? body.description.trim().slice(0, 4000) : null
    }
    if (body.visualStyleNotes !== undefined) {
      data.visualStyleNotes =
        typeof body.visualStyleNotes === 'string' ? body.visualStyleNotes.trim().slice(0, 8000) : null
    }
    if (body.primaryColorOverride !== undefined) {
      data.primaryColorOverride = normalizeHexColor(body.primaryColorOverride)
    }
    if (body.secondaryColorOverride !== undefined) {
      data.secondaryColorOverride = normalizeHexColor(body.secondaryColorOverride)
    }
    if (body.buttonColorOverride !== undefined) {
      data.buttonColorOverride = normalizeHexColor(body.buttonColorOverride)
    }

    const profile = await prisma.studioBrandProfile.update({
      where: { id: profileId },
      data,
    })

    return NextResponse.json({
      profile: {
        ...profile,
        createdAt: profile.createdAt.toISOString(),
        updatedAt: profile.updatedAt.toISOString(),
      },
    })
  } catch (error) {
    console.error('[studio/brand-profiles PATCH]', error)
    return NextResponse.json({ error: 'Erro ao salvar perfil' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { profileId: string } }
) {
  try {
    const auth = await requireTenantPlanCapability(request, 'studioAi')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const { profileId } = params
    const del = await prisma.studioBrandProfile.deleteMany({
      where: { id: profileId, tenantId },
    })
    if (del.count === 0) {
      return NextResponse.json({ error: 'Perfil não encontrado' }, { status: 404 })
    }

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[studio/brand-profiles DELETE]', error)
    return NextResponse.json({ error: 'Erro ao excluir perfil' }, { status: 500 })
  }
}
