import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { resolveCheckoutPrefillPhoneFromWhatsAppCart } from '@/lib/utils/brazil-phone'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const token = String(searchParams.get('token') || '').trim()
    const slug = String(searchParams.get('slug') || '').trim()

    if (!token || !slug) {
      return NextResponse.json({ error: 'token e slug são obrigatórios' }, { status: 400 })
    }

    const cart = await prisma.whatsAppAiCart.findFirst({
      where: {
        checkoutToken: token,
        tenant: { slug },
      },
      select: {
        id: true,
        contactId: true,
        orderSnapshot: true,
        status: true,
        expiresAt: true,
        items: {
          orderBy: { createdAt: 'asc' },
          select: {
            productId: true,
            productName: true,
            quantity: true,
            unitPrice: true,
            notes: true,
          },
        },
      },
    })

    if (!cart) {
      return NextResponse.json({ error: 'Carrinho IA não encontrado' }, { status: 404 })
    }

    if (cart.expiresAt && cart.expiresAt.getTime() < Date.now()) {
      return NextResponse.json({ error: 'Link de checkout expirado' }, { status: 410 })
    }

    if (cart.status === 'CONVERTED') {
      return NextResponse.json({ error: 'Este link já foi utilizado para concluir o pedido.' }, { status: 409 })
    }

    const prefillPhone = resolveCheckoutPrefillPhoneFromWhatsAppCart(cart.contactId, cart.orderSnapshot)

    return NextResponse.json({
      success: true,
      data: {
        cartId: cart.id,
        prefillPhone,
        items: cart.items.map((item) => ({
          productId: item.productId || `ai-${item.productName}`,
          productName: item.productName,
          quantity: item.quantity,
          price: item.unitPrice,
          variants: [],
          extras: [],
          notes: item.notes || undefined,
        })),
      },
    })
  } catch (error) {
    console.error('[api/checkout/ai-cart] erro:', error)
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}

