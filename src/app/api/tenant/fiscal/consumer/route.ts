import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'

function sanitizeUrl(value: unknown): string | null {
  const raw = String(value || '').trim()
  if (!raw) return null
  try {
    const url = new URL(raw)
    if (!['http:', 'https:'].includes(url.protocol)) return null
    return url.toString()
  } catch {
    return null
  }
}

function maskToken(token?: string | null) {
  if (!token?.trim()) return null
  const t = token.trim()
  return t.length <= 8 ? '••••••••' : `${t.slice(0, 4)}••••${t.slice(-4)}`
}

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const integration = await prisma.tenantConsumerFiscalIntegration.findUnique({
      where: { tenantId },
      select: {
        enabled: true,
        endpointUrl: true,
        apiToken: true,
        storeId: true,
        autoSendOnDelivered: true,
      },
    })

    const [orders, stats] = await Promise.all([
      prisma.order.findMany({
        where: {
          tenantId,
          status: { in: ['DELIVERED', 'CANCELLED'] },
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: {
          id: true,
          orderNumber: true,
          status: true,
          orderSource: true,
          customerName: true,
          customerPhone: true,
          total: true,
          createdAt: true,
          deliveredAt: true,
          consumerFiscalExports: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: {
              id: true,
              status: true,
              error: true,
              sentAt: true,
              createdAt: true,
            },
          },
        },
      }),
      prisma.consumerFiscalExport.groupBy({
        by: ['status'],
        where: { tenantId },
        _count: { _all: true },
      }),
    ])

    const counts = stats.reduce<Record<string, number>>((acc, row) => {
      acc[row.status] = row._count._all
      return acc
    }, {})

    return NextResponse.json({
      settings: {
        enabled: integration?.enabled ?? false,
        endpointUrl: integration?.endpointUrl ?? '',
        apiTokenConfigured: Boolean(integration?.apiToken?.trim()),
        apiTokenMasked: maskToken(integration?.apiToken),
        storeId: integration?.storeId ?? '',
        autoSendOnDelivered: integration?.autoSendOnDelivered ?? false,
      },
      stats: {
        sent: counts.SENT || 0,
        failed: counts.FAILED || 0,
        pending: counts.PENDING || 0,
      },
      orders: orders.map((order) => ({
        ...order,
        createdAt: order.createdAt.toISOString(),
        deliveredAt: order.deliveredAt?.toISOString() || null,
        latestExport: order.consumerFiscalExports[0]
          ? {
              ...order.consumerFiscalExports[0],
              sentAt: order.consumerFiscalExports[0].sentAt?.toISOString() || null,
              createdAt: order.consumerFiscalExports[0].createdAt.toISOString(),
            }
          : null,
      })),
    })
  } catch (error) {
    console.error('[GET /api/tenant/fiscal/consumer]', error)
    return NextResponse.json({ error: 'Erro ao carregar integração fiscal.' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const enabled = Boolean(body.enabled)
    const endpointUrl = sanitizeUrl(body.endpointUrl)
    const apiToken = String(body.apiToken || '').trim()
    const clearApiToken = Boolean(body.clearApiToken)
    const storeId = String(body.storeId || '').trim().slice(0, 120) || null
    const autoSendOnDelivered = Boolean(body.autoSendOnDelivered)

    const existing = await prisma.tenantConsumerFiscalIntegration.findUnique({
      where: { tenantId },
      select: { apiToken: true },
    })

    if (enabled && !endpointUrl) {
      return NextResponse.json({ error: 'Informe uma URL válida do Consumer/conector fiscal.' }, { status: 400 })
    }

    let nextToken: string | null | undefined
    if (clearApiToken) nextToken = null
    else if (apiToken) nextToken = apiToken

    await prisma.tenantConsumerFiscalIntegration.upsert({
      where: { tenantId },
      create: {
        tenantId,
        enabled,
        endpointUrl,
        apiToken: nextToken ?? null,
        storeId,
        autoSendOnDelivered,
      },
      update: {
        enabled,
        endpointUrl,
        storeId,
        autoSendOnDelivered,
        ...(nextToken !== undefined ? { apiToken: nextToken } : {}),
        ...(!existing?.apiToken && !apiToken ? { apiToken: null } : {}),
      },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[PATCH /api/tenant/fiscal/consumer]', error)
    return NextResponse.json({ error: 'Erro ao salvar integração fiscal.' }, { status: 500 })
  }
}
