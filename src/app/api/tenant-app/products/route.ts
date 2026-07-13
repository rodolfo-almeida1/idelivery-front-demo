import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'

const productSelect = {
  id: true,
  name: true,
  description: true,
  image: true,
  price: true,
  comparePrice: true,
  isActive: true,
  isFeatured: true,
  availabilityEnabled: true,
  availabilitySchedule: true,
  availabilityMode: true,
  order: true,
  tags: true,
  trackStock: true,
  stockQty: true,
  isBuildYourOwn: true,
  categoryId: true,
  category: { select: { id: true, name: true } },
  createdAt: true,
  updatedAt: true,
} as const

export async function GET(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const { searchParams } = request.nextUrl
    const search = searchParams.get('search')?.trim() ?? ''
    const categoryId = searchParams.get('categoryId') ?? null
    const isActiveParam = searchParams.get('isActive')
    const includeInactive = searchParams.get('includeInactive') === 'true'

    const isActive =
      isActiveParam === 'true' ? true :
      isActiveParam === 'false' ? false :
      includeInactive ? undefined : undefined

    const products = await prisma.product.findMany({
      where: {
        tenantId: auth.tenantId,
        ...(isActive !== undefined ? { isActive } : {}),
        ...(categoryId ? { categoryId } : {}),
        ...(search ? { name: { contains: search, mode: 'insensitive' } } : {}),
      },
      select: productSelect,
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
    })

    return NextResponse.json({ products })
  } catch (e) {
    console.error('[GET /api/tenant-app/products]', e)
    return NextResponse.json({ error: 'Erro ao carregar produtos' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const body = (await request.json().catch(() => ({}))) as {
      name?: string
      description?: string
      price?: number
      comparePrice?: number | null
      categoryId?: string
      isActive?: boolean
      isFeatured?: boolean
      tags?: string[]
    }

    if (!body.name?.trim()) return NextResponse.json({ error: 'Nome obrigatório' }, { status: 400 })
    if (!body.categoryId) return NextResponse.json({ error: 'Categoria obrigatória' }, { status: 400 })
    if (body.price == null || body.price < 0) return NextResponse.json({ error: 'Preço inválido' }, { status: 400 })

    const cat = await prisma.category.findFirst({ where: { id: body.categoryId, tenantId: auth.tenantId } })
    if (!cat) return NextResponse.json({ error: 'Categoria não encontrada' }, { status: 404 })

    const product = await prisma.product.create({
      data: {
        name: body.name.trim(),
        description: body.description?.trim() ?? null,
        price: body.price,
        comparePrice: body.comparePrice ?? null,
        categoryId: body.categoryId,
        tenantId: auth.tenantId,
        isActive: body.isActive ?? true,
        isFeatured: body.isFeatured ?? false,
        tags: body.tags ?? [],
      },
      select: productSelect,
    })

    return NextResponse.json({ product }, { status: 201 })
  } catch (e) {
    console.error('[POST /api/tenant-app/products]', e)
    return NextResponse.json({ error: 'Erro ao criar produto' }, { status: 500 })
  }
}
