import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'

type RouteParams = { params: Promise<{ productId: string }> }

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const { productId } = await params
    const product = await prisma.product.findFirst({
      where: { id: productId, tenantId },
      select: { id: true, name: true },
    })
    if (!product) {
      return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 })
    }

    const recipeItems = await prisma.productRecipeItem.findMany({
      where: { productId },
      orderBy: { ingredient: { name: 'asc' } },
      select: {
        id: true,
        quantity: true,
        ingredient: {
          select: {
            id: true,
            name: true,
            unit: true,
            trackStock: true,
            stockQty: true,
          },
        },
      },
    })

    const ingredients = await prisma.ingredient.findMany({
      where: { tenantId, isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, unit: true },
    })

    return NextResponse.json({
      product,
      recipeItems: recipeItems.map((row) => ({
        id: row.id,
        quantity: row.quantity,
        ingredientId: row.ingredient.id,
        ingredientName: row.ingredient.name,
        ingredientUnit: row.ingredient.unit,
        ingredientStockQty: row.ingredient.stockQty,
        ingredientTrackStock: row.ingredient.trackStock,
      })),
      availableIngredients: ingredients,
    })
  } catch (error) {
    console.error('[menu-editor/products/recipe GET]', error)
    return NextResponse.json({ error: 'Erro ao carregar ficha técnica' }, { status: 500 })
  }
}

type RecipeInput = { ingredientId: string; quantity: number }

export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const { productId } = await params
    const product = await prisma.product.findFirst({
      where: { id: productId, tenantId },
      select: { id: true },
    })
    if (!product) {
      return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 })
    }

    const body = await request.json()
    const rawItems = Array.isArray(body.items) ? body.items : []
    const parsed: RecipeInput[] = []
    const seen = new Set<string>()

    for (const raw of rawItems) {
      if (!raw || typeof raw !== 'object') continue
      const ingredientId = typeof raw.ingredientId === 'string' ? raw.ingredientId.trim() : ''
      const qty = Number(raw.quantity)
      if (!ingredientId || !Number.isFinite(qty) || qty <= 0) continue
      if (seen.has(ingredientId)) continue
      seen.add(ingredientId)
      parsed.push({ ingredientId, quantity: Math.round(qty * 1000) / 1000 })
    }

    if (parsed.length > 80) {
      return NextResponse.json({ error: 'Máximo de 80 insumos por produto' }, { status: 400 })
    }

    const ingredientIds = parsed.map((p) => p.ingredientId)
    if (ingredientIds.length > 0) {
      const count = await prisma.ingredient.count({
        where: { tenantId, id: { in: ingredientIds } },
      })
      if (count !== ingredientIds.length) {
        return NextResponse.json({ error: 'Um ou mais insumos são inválidos' }, { status: 400 })
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.productRecipeItem.deleteMany({ where: { productId } })
      if (parsed.length > 0) {
        await tx.productRecipeItem.createMany({
          data: parsed.map((row) => ({
            productId,
            ingredientId: row.ingredientId,
            quantity: row.quantity,
          })),
        })
      }
    })

    const recipeItems = await prisma.productRecipeItem.findMany({
      where: { productId },
      orderBy: { ingredient: { name: 'asc' } },
      select: {
        id: true,
        quantity: true,
        ingredient: { select: { id: true, name: true, unit: true } },
      },
    })

    return NextResponse.json({
      recipeItems: recipeItems.map((row) => ({
        id: row.id,
        quantity: row.quantity,
        ingredientId: row.ingredient.id,
        ingredientName: row.ingredient.name,
        ingredientUnit: row.ingredient.unit,
      })),
    })
  } catch (error) {
    console.error('[menu-editor/products/recipe PUT]', error)
    return NextResponse.json({ error: 'Erro ao salvar ficha técnica' }, { status: 500 })
  }
}
