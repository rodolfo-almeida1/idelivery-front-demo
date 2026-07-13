import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'

export async function GET(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const { searchParams } = request.nextUrl
    const search = searchParams.get('search')?.trim() ?? ''
    const isActiveParam = searchParams.get('isActive')
    const isActive =
      isActiveParam === 'true' ? true :
      isActiveParam === 'false' ? false : undefined

    const categories = await prisma.category.findMany({
      where: {
        tenantId: auth.tenantId,
        ...(isActive !== undefined ? { isActive } : {}),
        ...(search ? { name: { contains: search, mode: 'insensitive' } } : {}),
      },
      select: {
        id: true,
        name: true,
        description: true,
        image: true,
        order: true,
        isActive: true,
        availabilityEnabled: true,
        availabilitySchedule: true,
        availabilityMode: true,
        _count: { select: { products: true } },
      },
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
    })

    return NextResponse.json({ categories })
  } catch (e) {
    console.error('[GET /api/tenant-app/categories]', e)
    return NextResponse.json({ error: 'Erro ao carregar categorias' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const body = (await request.json().catch(() => ({}))) as { name?: string; description?: string; isActive?: boolean }

    if (!body.name?.trim()) return NextResponse.json({ error: 'Nome obrigatório' }, { status: 400 })

    const lastCat = await prisma.category.findFirst({
      where: { tenantId: auth.tenantId },
      orderBy: { order: 'desc' },
      select: { order: true },
    })
    const nextOrder = (lastCat?.order ?? -1) + 1

    const category = await prisma.category.create({
      data: {
        name: body.name.trim(),
        description: body.description?.trim() ?? null,
        tenantId: auth.tenantId,
        isActive: body.isActive ?? true,
        order: nextOrder,
      },
    })

    return NextResponse.json({ category }, { status: 201 })
  } catch (e) {
    console.error('[POST /api/tenant-app/categories]', e)
    return NextResponse.json({ error: 'Erro ao criar categoria' }, { status: 500 })
  }
}
