import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { analyzeSalesWithAI } from '@/lib/ai/sales-analysis'
import { prisma } from '@/lib/prisma/client'

function subDays(date: Date, days: number): Date {
  const result = new Date(date)
  result.setDate(result.getDate() - days)
  return result
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    }

    const { period = 'week' } = await request.json()

    // Calcula datas
    const endDate = new Date()
    const startDate = period === 'week' ? subDays(endDate, 7) : subDays(endDate, 30)
    const previousStartDate = period === 'week' ? subDays(startDate, 7) : subDays(startDate, 30)

    // Busca pedidos do período atual
    const [currentOrders, previousOrders, allProducts] = await Promise.all([
      prisma.order.findMany({
        where: {
          tenantId,
          createdAt: { gte: startDate, lte: endDate },
          status: { not: 'CANCELLED' },
        },
        include: {
          items: {
            include: {
              product: {
                select: { name: true, id: true },
              },
            },
          },
        },
      }),
      prisma.order.findMany({
        where: {
          tenantId,
          createdAt: { gte: previousStartDate, lt: startDate },
          status: { not: 'CANCELLED' },
        },
        select: { total: true },
      }),
      prisma.product.findMany({
        where: { tenantId, isActive: true },
        select: { id: true, name: true, trackStock: true, stockQty: true },
      }),
    ])

    // Calcula métricas
    const totalRevenue = currentOrders.reduce((sum, o) => sum + o.total, 0)
    const totalOrders = currentOrders.length
    const averageOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0
    const previousRevenue = previousOrders.reduce((sum, o) => sum + o.total, 0)
    const revenueChange = previousRevenue > 0 ? ((totalRevenue - previousRevenue) / previousRevenue) * 100 : 0
    const revenueTrend: 'up' | 'down' | 'stable' = revenueChange > 5 ? 'up' : revenueChange < -5 ? 'down' : 'stable'

    // Top produtos
    const productSales = new Map<string, { name: string; quantity: number; revenue: number }>()
    currentOrders.forEach(order => {
      order.items.forEach(item => {
        const productId = item.productId
        const product = allProducts.find(p => p.id === productId)
        if (product) {
          const existing = productSales.get(productId) || { name: product.name, quantity: 0, revenue: 0 }
          existing.quantity += item.quantity
          existing.revenue += item.totalPrice
          productSales.set(productId, existing)
        }
      })
    })

    const topProducts = Array.from(productSales.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5)

    // Produtos com estoque baixo
    const lowStockProducts = allProducts
      .filter(p => p.trackStock && p.stockQty !== null && p.stockQty < 10)
      .map(p => ({ name: p.name, stock: p.stockQty || 0 }))

    // Produtos comprados juntos (simplificado - produtos no mesmo pedido)
    const productsTogether = new Map<string, number>()
    currentOrders.forEach(order => {
      const productIds = order.items.map(i => i.productId).filter((id, idx, arr) => arr.indexOf(id) === idx)
      for (let i = 0; i < productIds.length; i++) {
        for (let j = i + 1; j < productIds.length; j++) {
          const pair = [productIds[i], productIds[j]].sort().join('+')
          productsTogether.set(pair, (productsTogether.get(pair) || 0) + 1)
        }
      }
    })

    const topProductsTogether = Array.from(productsTogether.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([pair, freq]) => {
        const [id1, id2] = pair.split('+')
        const p1 = allProducts.find(p => p.id === id1)?.name || 'Produto 1'
        const p2 = allProducts.find(p => p.id === id2)?.name || 'Produto 2'
        return { product1: p1, product2: p2, frequency: freq }
      })

    // Prepara dados para IA
    const salesData = {
      totalRevenue,
      totalOrders,
      averageOrderValue,
      topProducts,
      lowStockProducts,
      productsTogether: topProductsTogether,
      revenueTrend,
      revenueChange,
      period: period as 'week' | 'month',
    }

    // Analisa com IA
    const insights = await analyzeSalesWithAI(salesData)

    return NextResponse.json({ insights, data: salesData })
  } catch (error: any) {
    console.error('Erro ao analisar vendas:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao analisar vendas' },
      { status: 500 }
    )
  }
}

