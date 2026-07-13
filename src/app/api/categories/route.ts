import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { normalizeAvailabilityMode, sanitizeAvailabilitySchedule } from '@/lib/menu/availability'
import {
  categoryPizzaFieldsFromTemplate,
  cloneDefaultGroups,
  getMenuTemplate,
  type MenuTemplateKey,
} from '@/lib/menu/menu-templates'

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }
    const body = await request.json()
    const {
      name,
      description,
      order,
      isActive,
      availabilityEnabled,
      availabilitySchedule,
      availabilityMode,
      menuTemplateKey,
    } = body
    const template =
      typeof menuTemplateKey === 'string' ? getMenuTemplate(menuTemplateKey as MenuTemplateKey) : null
    const defaultGroups = template ? cloneDefaultGroups(template) : []
    const pizzaFields = template ? categoryPizzaFieldsFromTemplate(template) : {}
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return NextResponse.json(
        { error: 'Nome da categoria é obrigatório (mín. 2 caracteres)' },
        { status: 400 }
      )
    }
    const maxOrder = await prisma.category.findFirst({
      where: { tenantId },
      orderBy: { order: 'desc' },
      select: { order: true },
    })
    const newOrder = typeof order === 'number' ? order : (maxOrder?.order ?? 0) + 1
    const category = await prisma.category.create({
      data: {
        tenantId,
        name: name.trim(),
        description: typeof description === 'string' ? description.trim() || null : null,
        order: newOrder,
        isActive: isActive !== false,
        availabilityEnabled: Boolean(availabilityEnabled),
        availabilitySchedule: sanitizeAvailabilitySchedule(availabilitySchedule),
        availabilityMode: normalizeAvailabilityMode(availabilityMode, 'HIDE'),
        menuTemplateKey: template?.key ?? null,
        defaultOptionGroups: defaultGroups.length > 0 ? defaultGroups : undefined,
        ...pizzaFields,
      },
    })
    return NextResponse.json({ category })
  } catch (error) {
    console.error('Error creating category:', error)
    return NextResponse.json(
      { error: 'Erro ao criar categoria' },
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

    const searchParams = request.nextUrl.searchParams
    const requestedTenantId = searchParams.get('tenantId') || tenantId

    if (requestedTenantId !== tenantId) {
      return NextResponse.json(
        { error: 'Não autorizado' },
        { status: 403 }
      )
    }

    const categories = await prisma.category.findMany({
      where: {
        tenantId: requestedTenantId,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        availabilityEnabled: true,
        availabilitySchedule: true,
        availabilityMode: true,
      },
      orderBy: {
        order: 'asc',
      },
    })

    return NextResponse.json({ categories })
  } catch (error) {
    console.error('Error fetching categories:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar categorias' },
      { status: 500 }
    )
  }
}


