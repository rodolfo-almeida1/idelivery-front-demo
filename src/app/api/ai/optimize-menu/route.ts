import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { optimizeMenuWithAI } from '@/lib/ai/menu-optimization'
import { prisma } from '@/lib/prisma/client'
import { formatDate } from '@/lib/utils/format'
import { analyticsRangeUtcFromDays } from '@/lib/utils/brazil-time'

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    }

    // Busca dados do tenant
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { businessType: true },
    })

    // Busca categorias
    const categories = await prisma.category.findMany({
      where: { tenantId, isActive: true },
      include: {
        _count: {
          select: { products: true },
        },
      },
    })

    // Busca produtos
    const products = await prisma.product.findMany({
      where: { tenantId },
      include: {
        category: {
          select: { name: true },
        },
      },
    })

    const sixtyDaysStart = analyticsRangeUtcFromDays(60).start

    const productSales = await prisma.orderItem.groupBy({
      by: ['productId'],
      where: {
        productId: { in: products.map(p => p.id) },
        order: {
          tenantId,
          status: { not: 'CANCELLED' },
          createdAt: { gte: sixtyDaysStart },
        },
      },
      _sum: { quantity: true },
    })

    const lastSales = await prisma.orderItem.findMany({
      where: {
        productId: { in: products.map(p => p.id) },
        order: {
          tenantId,
          status: { not: 'CANCELLED' },
        },
      },
      select: {
        productId: true,
        order: {
          select: { createdAt: true },
        },
      },
      orderBy: {
        order: { createdAt: 'desc' },
      },
      distinct: ['productId'],
    })

    const productsWithSales = products.map(p => {
      const sales = productSales.find(s => s.productId === p.id)
      const lastSale = lastSales.find(s => s.productId === p.id)
      return {
        name: p.name,
        category: p.category.name,
        price: p.price,
        sales: sales?._sum.quantity || 0,
        lastSale: lastSale?.order.createdAt ? formatDate(lastSale.order.createdAt) : undefined,
        isActive: p.isActive,
      }
    })

    // Top produtos
    const topProducts = productsWithSales
      .filter(p => p.isActive)
      .sort((a, b) => b.sales - a.sales)
      .slice(0, 5)
      .map(p => p.name)

    // Produtos com baixa venda
    const lowSalesProducts = productsWithSales
      .filter(p => p.isActive && p.sales < 5)
      .map(p => p.name)

    // Preço médio
    const activeProducts = productsWithSales.filter(p => p.isActive)
    const averagePrice = activeProducts.length > 0
      ? activeProducts.reduce((sum, p) => sum + p.price, 0) / activeProducts.length
      : 0

    // Prepara dados
    const menuData = {
      businessType: tenant?.businessType || 'Restaurante',
      categories: categories.map(c => ({
        name: c.name,
        productCount: c._count.products,
      })),
      products: productsWithSales,
      topProducts,
      lowSalesProducts,
      averagePrice,
    }

    // Otimiza com IA
    const optimization = await optimizeMenuWithAI(menuData)

    return NextResponse.json({ optimization, data: menuData })
  } catch (error: any) {
    console.error('Erro ao otimizar cardápio:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao otimizar cardápio' },
      { status: 500 }
    )
  }
}

