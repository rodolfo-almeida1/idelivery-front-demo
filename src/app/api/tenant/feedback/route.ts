import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { TenantFeedbackKind } from '@prisma/client'

const MAX_BODY = 8000
const MAX_TITLE = 200

export async function GET(_request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(_request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const items = await prisma.tenantAppFeedback.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: {
        id: true,
        kind: true,
        title: true,
        body: true,
        pageUrl: true,
        status: true,
        tenantReply: true,
        createdAt: true,
      },
    })

    return NextResponse.json({
      items: items.map((i) => ({
        ...i,
        createdAt: i.createdAt.toISOString(),
      })),
    })
  } catch (e) {
    console.error('[GET /api/tenant/feedback]', e)
    return NextResponse.json({ error: 'Erro ao listar' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Corpo inválido' }, { status: 400 })
    }

    const kind: TenantFeedbackKind =
      body.kind === 'SUGGESTION' ? TenantFeedbackKind.SUGGESTION : TenantFeedbackKind.BUG

    const title =
      typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, MAX_TITLE) : null
    const bodyText = typeof body.body === 'string' ? body.body.trim() : ''
    if (bodyText.length < 10) {
      return NextResponse.json({ error: 'Descreva com pelo menos 10 caracteres.' }, { status: 400 })
    }
    if (bodyText.length > MAX_BODY) {
      return NextResponse.json({ error: `Texto muito longo (máx. ${MAX_BODY} caracteres).` }, { status: 400 })
    }

    const pageUrl =
      typeof body.pageUrl === 'string' && body.pageUrl.trim()
        ? body.pageUrl.trim().slice(0, 500)
        : null

    const row = await prisma.tenantAppFeedback.create({
      data: {
        tenantId,
        userId: session.user.id,
        kind,
        title,
        body: bodyText,
        pageUrl,
      },
      select: {
        id: true,
        kind: true,
        title: true,
        status: true,
        createdAt: true,
      },
    })

    return NextResponse.json({
      item: {
        ...row,
        body: bodyText,
        pageUrl,
        createdAt: row.createdAt.toISOString(),
      },
    })
  } catch (e) {
    console.error('[POST /api/tenant/feedback]', e)
    return NextResponse.json({ error: 'Erro ao enviar' }, { status: 500 })
  }
}
