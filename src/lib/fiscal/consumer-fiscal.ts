import { OrderStatus, Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { normalizeDigits } from '@/lib/utils/brazil-phone'

type ConsumerFiscalPayload = {
  source: 'idelivery'
  event: 'fiscal_order_export'
  exportedAt: string
  consumerStoreId: string | null
  tenant: {
    id: string
    name: string
    slug: string
    document: string | null
    phone: string | null
  }
  order: {
    id: string
    number: string
    source: string
    status: string
    type: string
    createdAt: string
    deliveredAt: string | null
    paymentMethod: string | null
    paymentStatus: string | null
    subtotal: number
    deliveryFee: number
    discount: number
    total: number
  }
  customer: {
    name: string | null
    phone: string | null
    phoneDigits: string | null
    email: string | null
    document: null
  }
  delivery: {
    address: string | null
    city: string | null
    state: string | null
    zipCode: string | null
  }
  items: Array<{
    id: string
    productId: string
    name: string
    quantity: number
    unitPrice: number
    totalPrice: number
    notes: string | null
    modifiers: Array<{ type: 'variant' | 'extra'; name: string; price: number }>
  }>
}

function roundMoney(value: number): number {
  return Math.round(Number(value || 0) * 100) / 100
}

function parseJsonResponse(text: string): Prisma.InputJsonValue {
  if (!text.trim()) return {}
  try {
    return JSON.parse(text) as Prisma.InputJsonValue
  } catch {
    return { raw: text.slice(0, 5000) }
  }
}

export async function buildConsumerFiscalPayload(
  orderId: string,
  consumerStoreId?: string | null
): Promise<ConsumerFiscalPayload | null> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      tenant: {
        select: {
          id: true,
          name: true,
          slug: true,
          document: true,
          phone: true,
        },
      },
      items: {
        include: {
          product: { select: { id: true, name: true } },
          variants: { select: { name: true, price: true } },
          extras: { select: { name: true, price: true } },
        },
      },
    },
  })
  if (!order) return null

  const phoneDigits = normalizeDigits(order.customerPhone || '')
  return {
    source: 'idelivery',
    event: 'fiscal_order_export',
    exportedAt: new Date().toISOString(),
    consumerStoreId: consumerStoreId?.trim() || null,
    tenant: {
      id: order.tenant.id,
      name: order.tenant.name,
      slug: order.tenant.slug,
      document: order.tenant.document || null,
      phone: order.tenant.phone || null,
    },
    order: {
      id: order.id,
      number: order.orderNumber,
      source: String(order.orderSource),
      status: String(order.status),
      type: String(order.type),
      createdAt: order.createdAt.toISOString(),
      deliveredAt: order.deliveredAt?.toISOString() || null,
      paymentMethod: order.paymentMethod ? String(order.paymentMethod) : null,
      paymentStatus: order.paymentStatus || null,
      subtotal: roundMoney(order.subtotal),
      deliveryFee: roundMoney(order.deliveryFee),
      discount: roundMoney(order.discount),
      total: roundMoney(order.total),
    },
    customer: {
      name: order.customerName || null,
      phone: order.customerPhone || null,
      phoneDigits: phoneDigits || null,
      email: order.customerEmail || null,
      document: null,
    },
    delivery: {
      address: order.deliveryAddress || null,
      city: order.deliveryCity || null,
      state: order.deliveryState || null,
      zipCode: order.deliveryZipCode || null,
    },
    items: order.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      name: item.product?.name || 'Produto',
      quantity: item.quantity,
      unitPrice: roundMoney(item.unitPrice),
      totalPrice: roundMoney(item.totalPrice),
      notes: item.notes || null,
      modifiers: [
        ...item.variants.map((v) => ({
          type: 'variant' as const,
          name: v.name,
          price: roundMoney(v.price),
        })),
        ...item.extras.map((e) => ({
          type: 'extra' as const,
          name: e.name,
          price: roundMoney(e.price),
        })),
      ],
    })),
  }
}

export async function sendOrderToConsumerFiscal(
  orderId: string,
  options: { force?: boolean; requireDelivered?: boolean } = {}
): Promise<{ ok: boolean; exportId?: string; error?: string }> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, tenantId: true, status: true },
  })
  if (!order) return { ok: false, error: 'Pedido não encontrado.' }
  if (options.requireDelivered !== false && order.status !== OrderStatus.DELIVERED) {
    return { ok: false, error: 'A nota deve ser enviada após o pedido estar entregue.' }
  }

  const integration = await prisma.tenantConsumerFiscalIntegration.findUnique({
    where: { tenantId: order.tenantId },
  })
  if (!integration?.enabled || !integration.endpointUrl?.trim()) {
    return { ok: false, error: 'Integração Consumer Fiscal não configurada.' }
  }

  const payload = await buildConsumerFiscalPayload(orderId, integration.storeId)
  if (!payload) return { ok: false, error: 'Não foi possível montar os dados fiscais do pedido.' }

  const existing = options.force
    ? null
    : await prisma.consumerFiscalExport.findFirst({
        where: { orderId, status: 'SENT' },
        select: { id: true },
        orderBy: { sentAt: 'desc' },
      })
  if (existing) return { ok: true, exportId: existing.id }

  const exportRow = await prisma.consumerFiscalExport.create({
    data: {
      tenantId: order.tenantId,
      integrationId: integration.id,
      orderId,
      status: 'PENDING',
      payload: payload as Prisma.InputJsonValue,
    },
    select: { id: true },
  })

  try {
    const res = await fetch(integration.endpointUrl.trim(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'iDelivery/consumer-fiscal',
        ...(integration.apiToken?.trim()
          ? { Authorization: `Bearer ${integration.apiToken.trim()}` }
          : {}),
      },
      body: JSON.stringify(payload),
    })
    const text = await res.text().catch(() => '')
    const response = parseJsonResponse(text)

    await prisma.consumerFiscalExport.update({
      where: { id: exportRow.id },
      data: {
        status: res.ok ? 'SENT' : 'FAILED',
        response,
        error: res.ok ? null : `HTTP ${res.status}: ${text.slice(0, 1000)}`,
        sentAt: res.ok ? new Date() : null,
      },
    })

    if (!res.ok) return { ok: false, exportId: exportRow.id, error: `Consumer respondeu HTTP ${res.status}.` }
    return { ok: true, exportId: exportRow.id }
  } catch (e) {
    const error = e instanceof Error ? e.message : 'Erro ao enviar para Consumer.'
    await prisma.consumerFiscalExport.update({
      where: { id: exportRow.id },
      data: { status: 'FAILED', error },
    })
    return { ok: false, exportId: exportRow.id, error }
  }
}

export async function autoSendOrderToConsumerFiscalIfEnabled(orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { tenantId: true },
  })
  if (!order) return
  const integration = await prisma.tenantConsumerFiscalIntegration.findUnique({
    where: { tenantId: order.tenantId },
    select: { enabled: true, autoSendOnDelivered: true },
  })
  if (!integration?.enabled || !integration.autoSendOnDelivered) return
  await sendOrderToConsumerFiscal(orderId, { requireDelivered: true })
}
