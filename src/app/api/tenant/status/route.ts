import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { isStoreOperationallyPaused } from '@/lib/tenant/blocking'

function parseStorePausedUntil(raw: unknown): Date | null | undefined {
  if (raw === undefined) return undefined
  if (raw === null || raw === '') return null
  const d = new Date(String(raw))
  if (Number.isNaN(d.getTime())) return null
  return d
}

export async function PUT(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json(
        { error: 'Não autorizado' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const pauseValue = body.storePaused ?? body.isBlocked

    if (typeof pauseValue !== 'boolean') {
      return NextResponse.json(
        { error: 'storePaused deve ser um booleano' },
        { status: 400 }
      )
    }

    const resumeAt = parseStorePausedUntil(body.storePausedUntil)
    if (body.storePausedUntil !== undefined && body.storePausedUntil !== null && body.storePausedUntil !== '' && resumeAt === null) {
      return NextResponse.json(
        { error: 'storePausedUntil inválido' },
        { status: 400 }
      )
    }

    if (pauseValue && resumeAt && resumeAt.getTime() <= Date.now()) {
      return NextResponse.json(
        { error: 'O horário de retorno precisa ser no futuro' },
        { status: 400 }
      )
    }

    const data: { storePaused: boolean; storePausedUntil?: Date | null } = {
      storePaused: pauseValue,
    }
    if (!pauseValue) {
      data.storePausedUntil = null
    } else if (resumeAt !== undefined) {
      data.storePausedUntil = resumeAt
    }

    const updatedTenant = await prisma.tenant.update({
      where: { id: tenantId },
      data,
      select: {
        id: true,
        storePaused: true,
        storePausedUntil: true,
        isBlocked: true,
        blockedReason: true,
        status: true,
      },
    })

    return NextResponse.json({
      success: true,
      tenant: {
        ...updatedTenant,
        isBlocked: isStoreOperationallyPaused(updatedTenant),
      },
    })
  } catch (error: any) {
    console.error('Erro ao atualizar status do tenant:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao atualizar status do tenant' },
      { status: 500 }
    )
  }
}

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json(
        { error: 'Não autorizado' },
        { status: 401 }
      )
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        storePaused: true,
        storePausedUntil: true,
        isBlocked: true,
        blockedReason: true,
        status: true,
      },
    })

    if (!tenant) {
      return NextResponse.json(
        { error: 'Tenant não encontrado' },
        { status: 404 }
      )
    }

    return NextResponse.json({
      tenant: {
        ...tenant,
        isBlocked: isStoreOperationallyPaused(tenant),
      },
    })
  } catch (error: any) {
    console.error('Erro ao buscar status do tenant:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao buscar status do tenant' },
      { status: 500 }
    )
  }
}
