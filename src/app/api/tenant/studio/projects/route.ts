import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { prisma } from '@/lib/prisma/client'
import { formatStudioProjectDefaultTitle } from '@/lib/studio/datetime'

export async function GET(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'studioAi')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const projects = await prisma.studioProject.findMany({
      where: { tenantId },
      orderBy: { updatedAt: 'desc' },
      include: {
        _count: { select: { creatives: true } },
        creatives: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { id: true, imageUrl: true, aspectRatio: true, createdAt: true },
        },
      },
    })

    const list = projects.map((p) => ({
      id: p.id,
      title: p.title,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
      creativesCount: p._count.creatives,
      lastCreative: p.creatives[0] ?? null,
    }))

    return NextResponse.json({ projects: list })
  } catch (error) {
    console.error('[studio/projects GET]', error)
    return NextResponse.json({ error: 'Erro ao listar projetos' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'studioAi')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const body = await request.json().catch(() => ({}))
    const rawTitle = typeof body?.title === 'string' ? body.title.trim() : ''
    const title = rawTitle.length > 0 ? rawTitle.slice(0, 120) : formatStudioProjectDefaultTitle()

    const project = await prisma.studioProject.create({
      data: {
        tenantId,
        title,
      },
      select: {
        id: true,
        title: true,
        createdAt: true,
        updatedAt: true,
      },
    })

    return NextResponse.json({
      project: {
        ...project,
        createdAt: project.createdAt.toISOString(),
        updatedAt: project.updatedAt.toISOString(),
      },
    })
  } catch (error) {
    console.error('[studio/projects POST]', error)
    return NextResponse.json({ error: 'Erro ao criar projeto' }, { status: 500 })
  }
}
