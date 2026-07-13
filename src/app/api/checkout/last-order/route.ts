import { NextRequest, NextResponse } from 'next/server'
import { resolveTenant } from '@/lib/tenant/middleware'
import { prisma } from '@/lib/prisma/client'

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '')
}

export async function GET(request: NextRequest) {
  try {
    const slug = request.nextUrl.searchParams.get('slug')
    const phone = request.nextUrl.searchParams.get('phone')

    if (!slug || !phone) {
      return NextResponse.json({ error: 'slug e phone são obrigatórios' }, { status: 400 })
    }

    const tenantId = await resolveTenant(slug, false)
    if (!tenantId) {
      return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })
    }

    const normalized = normalizePhone(phone)
    if (normalized.length < 10) {
      return NextResponse.json({ error: 'Telefone inválido' }, { status: 400 })
    }

    const phoneSuffix = normalized.slice(-8)
    const order = await prisma.order.findFirst({
      where: {
        tenantId,
        status: { not: 'CANCELLED' },
        OR: [
          { customerPhone: normalized },
          { customerPhone: phone },
          { customerPhone: { contains: phoneSuffix } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      include: {
        items: {
          include: {
            product: { select: { id: true, name: true } },
            variants: true,
            extras: true,
          },
        },
      },
    })

    if (!order) {
      return NextResponse.json({ hasLastOrder: false })
    }

    const items = order.items.map((item) => {
      const variants = (item.variants || []).map((v) => ({
        id: v.productVariantId || v.name,
        name: v.name,
        price: v.price ?? 0,
      }))
      const extras = (item.extras || []).map((e) => ({
        id: e.productExtraId || e.name,
        name: e.name,
        price: e.price ?? 0,
      }))
      const variantsTotal = variants.reduce((sum, v) => sum + (v.price || 0), 0)
      const extrasTotal = extras.reduce((sum, e) => sum + (e.price || 0), 0)
      const basePrice = Math.max(0, Number(item.unitPrice || 0) - variantsTotal - extrasTotal)

      return {
        productId: item.productId,
        productName: item.product?.name || 'Produto',
        quantity: item.quantity,
        price: basePrice,
        variants,
        extras,
        notes: item.notes || undefined,
      }
    })

    return NextResponse.json({
      hasLastOrder: true,
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        createdAt: order.createdAt,
        total: order.total,
        items,
      },
    })
  } catch (error) {
    console.error('[checkout/last-order] Erro ao buscar último pedido:', error)
    return NextResponse.json({ error: 'Erro ao buscar último pedido' }, { status: 500 })
  }
}

