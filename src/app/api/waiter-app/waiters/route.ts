import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import {
  resolveWaiterTenantAccess,
  waiterAccessErrorMessage,
} from '@/lib/waiter-app/login'

export async function GET(request: NextRequest) {
  try {
    const slug = new URL(request.url).searchParams.get('slug')?.trim() || ''
    if (!slug) {
      return NextResponse.json({ error: 'slug obrigatório' }, { status: 400 })
    }

    const access = await resolveWaiterTenantAccess(slug)
    if (access.status !== 'ok') {
      return NextResponse.json(
        { error: waiterAccessErrorMessage(access), code: access.status },
        { status: 404 }
      )
    }
    const tenant = access.tenant

    const waiters = await prisma.presencialWaiter.findMany({
      where: { tenantId: tenant.id, isActive: true },
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true },
    })

    return NextResponse.json({
      waiters,
      tenant: { slug: tenant.slug, name: tenant.name },
    })
  } catch (e) {
    console.error('[waiter-app waiters]', e)
    return NextResponse.json({ error: 'Erro ao listar' }, { status: 500 })
  }
}
