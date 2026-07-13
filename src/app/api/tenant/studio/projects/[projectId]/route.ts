import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { prisma } from '@/lib/prisma/client'
import { Prisma } from '@prisma/client'

async function resolveProject(projectId: string, tenantId: string) {
  return prisma.studioProject.findFirst({
    where: { id: projectId, tenantId },
    include: {
      creatives: { orderBy: { createdAt: 'desc' } },
    },
  })
}

export async function GET(
  request: NextRequest,
  { params }: { params: { projectId: string } }
) {
  try {
    const auth = await requireTenantPlanCapability(request, 'studioAi')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const { projectId } = params
    const project = await resolveProject(projectId, tenantId)
    if (!project) {
      return NextResponse.json({ error: 'Projeto não encontrado' }, { status: 404 })
    }

    return NextResponse.json({
      project: {
        id: project.id,
        title: project.title,
        draft: project.draft,
        brandProfileId: project.brandProfileId,
        createdAt: project.createdAt.toISOString(),
        updatedAt: project.updatedAt.toISOString(),
        creatives: project.creatives.map((c) => ({
          ...c,
          createdAt: c.createdAt.toISOString(),
        })),
      },
    })
  } catch (error) {
    console.error('[studio/project GET]', error)
    return NextResponse.json({ error: 'Erro ao carregar projeto' }, { status: 500 })
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { projectId: string } }
) {
  try {
    const auth = await requireTenantPlanCapability(request, 'studioAi')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const { projectId } = params
    const existing = await prisma.studioProject.findFirst({
      where: { id: projectId, tenantId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Projeto não encontrado' }, { status: 404 })
    }

    const body = await request.json().catch(() => ({}))

    const data: {
      title?: string
      draft?: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput
      brandProfileId?: string | null
    } = {}
    if (typeof body.title === 'string') {
      const t = body.title.trim()
      if (t.length > 0) data.title = t.slice(0, 120)
    }
    if (body.draft !== undefined) {
      data.draft = body.draft === null ? Prisma.JsonNull : (body.draft as Prisma.InputJsonValue)
    }
    if (body.brandProfileId !== undefined) {
      if (body.brandProfileId === null || body.brandProfileId === '') {
        data.brandProfileId = null
      } else if (typeof body.brandProfileId === 'string') {
        const pid = body.brandProfileId.trim()
        const ok = await prisma.studioBrandProfile.findFirst({
          where: { id: pid, tenantId },
          select: { id: true },
        })
        if (!ok) {
          return NextResponse.json({ error: 'Perfil de marca não encontrado' }, { status: 400 })
        }
        data.brandProfileId = pid
      }
    }

    const project = await prisma.studioProject.update({
      where: { id: projectId },
      data,
      select: { id: true, title: true, draft: true, brandProfileId: true, updatedAt: true },
    })

    return NextResponse.json({
      project: {
        ...project,
        updatedAt: project.updatedAt.toISOString(),
      },
    })
  } catch (error) {
    console.error('[studio/project PATCH]', error)
    return NextResponse.json({ error: 'Erro ao salvar' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { projectId: string } }
) {
  try {
    const auth = await requireTenantPlanCapability(request, 'studioAi')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const { projectId } = params
    const del = await prisma.studioProject.deleteMany({
      where: { id: projectId, tenantId },
    })
    if (del.count === 0) {
      return NextResponse.json({ error: 'Projeto não encontrado' }, { status: 404 })
    }

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[studio/project DELETE]', error)
    return NextResponse.json({ error: 'Erro ao excluir' }, { status: 500 })
  }
}
