import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { generateCampaignWithAI } from '@/lib/ai/campaign-generator'
import { prisma } from '@/lib/prisma/client'

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    }

    const { goal, targetAudience, specialDate, budget } = await request.json()

    // Busca dados do tenant
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        name: true,
        businessType: true,
      },
    })

    if (!tenant) {
      return NextResponse.json({ error: 'Tenant não encontrado' }, { status: 404 })
    }

    // Busca produtos
    const products = await prisma.product.findMany({
      where: { tenantId, isActive: true },
      select: {
        name: true,
        price: true,
        id: true,
      },
      take: 20,
    })

    // Calcula vendas dos produtos (últimos 30 dias)
    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

    const productSales = await prisma.orderItem.groupBy({
      by: ['productId'],
      where: {
        productId: { in: products.map(p => p.id) },
        order: {
          tenantId,
          status: { not: 'CANCELLED' },
          createdAt: { gte: thirtyDaysAgo },
        },
      },
      _sum: { quantity: true },
    })

    const productsWithSales = products.map(p => {
      const sales = productSales.find(s => s.productId === p.id)
      return {
        name: p.name,
        price: p.price,
        sales: sales?._sum.quantity || 0,
      }
    })

    // Identifica produtos com baixa venda
    const lowSalesProducts = productsWithSales
      .filter(p => p.sales < 5)
      .map(p => p.name)

    // Conta clientes inativos (últimos 60 dias sem pedido)
    const sixtyDaysAgo = new Date()
    sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60)

    const activeCustomers = await prisma.order.findMany({
      where: {
        tenantId,
        createdAt: { gte: sixtyDaysAgo },
      },
      select: { customerPhone: true },
      distinct: ['customerPhone'],
    })

    const allCustomers = await prisma.order.findMany({
      where: { tenantId },
      select: { customerPhone: true },
      distinct: ['customerPhone'],
    })

    const inactiveCustomers = allCustomers.length - activeCustomers.length

    // Prepara contexto
    const context = {
      businessType: tenant.businessType || 'Restaurante',
      businessName: tenant.name,
      targetAudience: targetAudience || 'all',
      goal: goal || 'increase_sales',
      products: productsWithSales,
      lowSalesProducts,
      inactiveCustomers,
      specialDate,
      budget,
    }

    // Gera campanha com IA
    const campaign = await generateCampaignWithAI(context)

    return NextResponse.json({ campaign, context })
  } catch (error: any) {
    console.error('Erro ao gerar campanha:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao gerar campanha' },
      { status: 500 }
    )
  }
}

