import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { NotificationChannel, NotificationType } from '@prisma/client'
import { isRateLimited } from '@/lib/http/simple-rate-limit'
import { recordTenantPanelAttentionSignal } from '@/lib/tenant/panel-attention-signal'
import { productVisibleOnSalaoMenu } from '@/lib/menu/menu-catalog-visibility'
import { allocateNextComandaDisplayNumber } from '@/lib/presencial/comanda-display-number'
import { resolveSalaoPrepDestination, resolvePrepStationSlug } from '@/lib/presencial/resolve-prep-destination'
import { notifyWaitersMesaQrOrder } from '@/lib/waiter-app/notify-waiter-push'
import {
  buildMesaQrComandaItem,
  mesaQrHasComplexGroupPricing,
  type MesaQrProductForBuild,
} from '@/lib/presencial/mesa-qr-item-build'
import { buildMesaQrAttentionSummary } from '@/lib/presencial/mesa-qr-attention'

const MESA_ORDER_WINDOW_MS = 10 * 60 * 1000
const MESA_ORDER_MAX_PER_WINDOW = 30

function clientIp(request: NextRequest): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  )
}

type ItemInput = {
  productId: string
  quantity: number
  notes?: string | null
  variantIds?: string[]
  extraIds?: string[]
}

function clamp(v: unknown, min: number, max: number): number | null {
  if (typeof v !== 'number' || !Number.isInteger(v)) return null
  if (v < min || v > max) return null
  return v
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const mesaId = searchParams.get('mesaId')
  const slug = searchParams.get('slug')

  if (!mesaId || !slug) {
    return NextResponse.json({ error: 'Parâmetros inválidos' }, { status: 400 })
  }

  const tenant = await prisma.tenant.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      logo: true,
      presencialEnabled: true,
      categories: {
        where: { isActive: true },
        orderBy: { order: 'asc' },
        select: {
          id: true,
          name: true,
          products: {
            where: { isActive: true },
            orderBy: { order: 'asc' },
            select: {
              id: true,
              name: true,
              description: true,
              price: true,
              image: true,
            },
          },
        },
      },
    },
  })

  if (!tenant || !tenant.presencialEnabled) {
    return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })
  }

  const mesa = await prisma.mesa.findFirst({
    where: { id: mesaId, tenantId: tenant.id },
    select: { id: true, name: true },
  })

  if (!mesa) {
    return NextResponse.json({ error: 'Mesa não encontrada' }, { status: 404 })
  }

  return NextResponse.json({ tenant, mesa })
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))

    const slug = typeof body.slug === 'string' ? body.slug.trim() : ''
    const mesaId = typeof body.mesaId === 'string' ? body.mesaId.trim() : ''
    const rateKey = `${slug}:${mesaId || 'none'}:${clientIp(request)}`
    if (
      isRateLimited('mesa-order-post', rateKey, MESA_ORDER_MAX_PER_WINDOW, MESA_ORDER_WINDOW_MS)
    ) {
      return NextResponse.json(
        { error: 'Muitos pedidos em pouco tempo. Aguarde e tente novamente.' },
        { status: 429 }
      )
    }
    const customerName =
      typeof body.customerName === 'string' && body.customerName.trim()
        ? body.customerName.trim().slice(0, 80)
        : null

    if (!slug || !mesaId) {
      return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
    }

    const rawItems: unknown[] = Array.isArray(body.items) ? body.items : []
    if (rawItems.length === 0 || rawItems.length > 40) {
      return NextResponse.json({ error: 'Itens inválidos' }, { status: 400 })
    }

    const items: ItemInput[] = []
    for (const raw of rawItems) {
      if (!raw || typeof raw !== 'object') {
        return NextResponse.json({ error: 'Item inválido' }, { status: 400 })
      }
      const r = raw as Record<string, unknown>
      const productId = typeof r.productId === 'string' ? r.productId.trim() : ''
      const quantity = clamp(r.quantity, 1, 99)
      if (!productId || quantity == null) {
        return NextResponse.json({ error: 'Item inválido' }, { status: 400 })
      }
      const notes =
        typeof r.notes === 'string' && r.notes.trim()
          ? r.notes.trim().slice(0, 300)
          : null
      const variantIds = Array.isArray(r.variantIds)
        ? (r.variantIds as unknown[])
            .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
            .map((id) => id.trim())
        : undefined
      const extraIds = Array.isArray(r.extraIds)
        ? (r.extraIds as unknown[])
            .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
            .map((id) => id.trim())
        : undefined
      items.push({ productId, quantity, notes, variantIds, extraIds })
    }

    const tenant = await prisma.tenant.findUnique({
      where: { slug },
      select: {
        id: true,
        name: true,
        presencialEnabled: true,
        presencialQrExigeMesaAberta: true,
        presencialQrPermitePersonalizar: true,
      },
    })

    if (!tenant || !tenant.presencialEnabled) {
      return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })
    }

    const mesa = await prisma.mesa.findFirst({
      where: { id: mesaId, tenantId: tenant.id },
      select: { id: true, name: true },
    })

    if (!mesa) {
      return NextResponse.json({ error: 'Mesa não encontrada' }, { status: 404 })
    }

    const openComanda = await prisma.comanda.findFirst({
      where: { tenantId: tenant.id, mesaId: mesa.id, status: 'OPEN' },
      select: { id: true },
    })

    if (tenant.presencialQrExigeMesaAberta && !openComanda) {
      return NextResponse.json(
        {
          error:
            'Esta mesa ainda não foi aberta pela equipe. Peça ao garçom ou ao caixa para iniciar o atendimento.',
          code: 'MESA_NAO_ABERTA',
        },
        { status: 403 }
      )
    }

    // Valida que todos os produtos pertencem ao tenant e estão ativos
    const productIds = items.map((i) => i.productId)
    const products = await prisma.product.findMany({
      where: { id: { in: productIds }, tenantId: tenant.id, isActive: true },
      select: {
        id: true,
        name: true,
        price: true,
        menuVisibility: true,
        isBuildYourOwn: true,
        salaoPrepDestination: true,
        prepStationSlug: true,
        category: {
          select: {
            salaoAutoSendKitchen: true,
            salaoPrepDestination: true,
            prepStationSlug: true,
            pizzaMultiFlavorEnabled: true,
          },
        },
        variants: {
          where: { isActive: true },
          select: { id: true, name: true, price: true, variantGroup: true },
        },
        extras: {
          where: { isActive: true, isOutOfStock: false },
          select: {
            id: true,
            name: true,
            price: true,
            kind: true,
            groupKey: true,
            maxQuantity: true,
          },
        },
      },
    })

    if (products.length !== productIds.length) {
      return NextResponse.json(
        { error: 'Um ou mais produtos não estão disponíveis' },
        { status: 400 }
      )
    }

    const indisponivelSalao = products.find((p) => !productVisibleOnSalaoMenu(p.menuVisibility))
    if (indisponivelSalao) {
      return NextResponse.json(
        { error: 'Este item não está disponível no cardápio da mesa' },
        { status: 400 }
      )
    }

    const productMap = Object.fromEntries(products.map((p) => [p.id, p]))

    const builtLines: Array<{
      productId: string
      quantity: number
      unitPrice: number
      totalPrice: number
      notes: string | null
    }> = []

    for (const item of items) {
      const product = productMap[item.productId]
      if (product.isBuildYourOwn || product.category.pizzaMultiFlavorEnabled) {
        return NextResponse.json(
          { error: 'Este item deve ser pedido ao garçom' },
          { status: 400 }
        )
      }
      const hasCustomization =
        (product.variants?.length ?? 0) > 0 || (product.extras?.length ?? 0) > 0
      const forBuild: MesaQrProductForBuild = {
        id: product.id,
        name: product.name,
        price: product.price,
        variants: product.variants ?? [],
        extras: product.extras ?? [],
      }
      if (hasCustomization) {
        if (!tenant.presencialQrPermitePersonalizar) {
          return NextResponse.json(
            { error: 'Personalização não disponível no QR desta loja' },
            { status: 400 }
          )
        }
        if (mesaQrHasComplexGroupPricing(forBuild)) {
          return NextResponse.json(
            { error: 'Item com personalização avançada — peça ao garçom' },
            { status: 400 }
          )
        }
        try {
          const built = buildMesaQrComandaItem(forBuild, {
            productId: item.productId,
            quantity: item.quantity,
            variantIds: item.variantIds,
            extraIds: item.extraIds,
            notes: item.notes,
          })
          builtLines.push({
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: built.unitPrice,
            totalPrice: built.totalPrice,
            notes: built.notes,
          })
        } catch (e) {
          return NextResponse.json(
            { error: e instanceof Error ? e.message : 'Seleção inválida' },
            { status: 400 }
          )
        }
      } else {
        const unitPrice = product.price
        builtLines.push({
          productId: item.productId,
          quantity: item.quantity,
          unitPrice,
          totalPrice: unitPrice * item.quantity,
          notes: item.notes ?? null,
        })
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      let comanda = openComanda
        ? await tx.comanda.findFirst({
            where: { id: openComanda.id },
            select: { id: true, subtotal: true, discount: true, total: true },
          })
        : null

      if (!comanda) {
        const displayNumber = await allocateNextComandaDisplayNumber(tx, tenant.id)
        comanda = await tx.comanda.create({
          data: {
            tenantId: tenant.id,
            mesaId: mesa.id,
            displayNumber,
            qrPendingAt: new Date(),
          },
          select: { id: true, subtotal: true, discount: true, total: true },
        })
        await tx.mesa.update({
          where: { id: mesa.id },
          data: { status: 'OCCUPIED' },
        })
      }

      const createdItems = []
      for (const line of builtLines) {
        const product = productMap[line.productId]
        const prepDestination = resolveSalaoPrepDestination(product)
        const prepStationSlug = resolvePrepStationSlug(product)
        const created = await tx.comandaItem.create({
          data: {
            comandaId: comanda.id,
            productId: line.productId,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            totalPrice: line.totalPrice,
            notes: line.notes,
            kitchenStatus: 'DRAFT',
            prepDestination,
            prepStationSlug,
          },
          select: {
            id: true,
            quantity: true,
            unitPrice: true,
            totalPrice: true,
            notes: true,
            product: { select: { name: true } },
          },
        })
        createdItems.push(created)
      }

      // Recalcula totais da comanda
      const allItems = await tx.comandaItem.findMany({
        where: { comandaId: comanda.id },
        select: { totalPrice: true },
      })
      const subtotal = allItems.reduce((s, i) => s + i.totalPrice, 0)
      const total = Math.max(0, subtotal - (comanda.discount ?? 0))
      await tx.comanda.update({
        where: { id: comanda.id },
        data: { subtotal, total, qrPendingAt: new Date() },
      })

      return { comanda, createdItems, subtotal, total }
    })

    // Notifica o painel da loja sobre novos itens na mesa
    const itemSummary = builtLines
      .map((i) => `${i.quantity}x ${productMap[i.productId]?.name}`)
      .join(', ')

    const notifMsg = customerName
      ? `${customerName} pediu na ${mesa.name}: ${itemSummary}`
      : `Novo pedido na ${mesa.name}: ${itemSummary}`

    await prisma.notification.create({
      data: {
        type: NotificationType.SYSTEM,
        channel: NotificationChannel.IN_APP,
        title: `🍽️ ${mesa.name} — Pedido do cliente`,
        message: notifMsg,
        tenantId: tenant.id,
        data: { kind: 'mesa_self_order', mesaId: mesa.id, comandaId: result.comanda.id },
      },
    }).catch(() => null)

    void recordTenantPanelAttentionSignal({
      tenantId: tenant.id,
      kind: 'mesa_self_order',
      orderId: result.comanda.id,
      summary: buildMesaQrAttentionSummary({
        mesaId: mesa.id,
        mesaName: mesa.name,
        comandaId: result.comanda.id,
        itemsText: itemSummary,
      }),
    })

    void notifyWaitersMesaQrOrder({
      tenantId: tenant.id,
      comandaId: result.comanda.id,
      mesaName: mesa.name,
      itemsSummary: notifMsg,
    })

    return NextResponse.json({
      success: true,
      comandaId: result.comanda.id,
      mesa: mesa.name,
      items: result.createdItems,
      total: result.total,
    })
  } catch (error: unknown) {
    console.error('[mesa-order] erro:', error)
    return NextResponse.json({ error: 'Erro ao registrar pedido' }, { status: 500 })
  }
}
