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

export async function GET(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'studioAi')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const profiles = await prisma.studioBrandProfile.findMany({
      where: { tenantId },
      orderBy: { updatedAt: 'desc' },
    })

    return NextResponse.json({
      profiles: profiles.map((p) => ({
        ...p,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      })),
    })
  } catch (error) {
    console.error('[studio/brand-profiles GET]', error)
    return NextResponse.json({ error: 'Erro ao listar perfis' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'studioAi')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const body = await request.json().catch(() => ({}))
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : ''
    if (!name) {
      return NextResponse.json({ error: 'Nome do perfil é obrigatório' }, { status: 400 })
    }

    const description =
      typeof body.description === 'string' ? body.description.trim().slice(0, 4000) : null
    const visualStyleNotes =
      typeof body.visualStyleNotes === 'string' ? body.visualStyleNotes.trim().slice(0, 8000) : null

    const primaryColorOverride = normalizeHexColor(body.primaryColorOverride)
    const secondaryColorOverride = normalizeHexColor(body.secondaryColorOverride)
    const buttonColorOverride = normalizeHexColor(body.buttonColorOverride)

    const profile = await prisma.studioBrandProfile.create({
      data: {
        tenantId,
        name,
        description: description || null,
        visualStyleNotes: visualStyleNotes || null,
        primaryColorOverride,
        secondaryColorOverride,
        buttonColorOverride,
      },
    })

    return NextResponse.json({
      profile: {
        ...profile,
        createdAt: profile.createdAt.toISOString(),
        updatedAt: profile.updatedAt.toISOString(),
      },
    })
  } catch (error) {
    console.error('[studio/brand-profiles POST]', error)
    return NextResponse.json({ error: 'Erro ao criar perfil' }, { status: 500 })
  }
}
