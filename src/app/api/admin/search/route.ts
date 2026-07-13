import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/config'
import { prisma } from '@/lib/prisma/client'

export async function GET(req: NextRequest) {
  try {
    await requireRole('SUPER_ADMIN')
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const q = req.nextUrl.searchParams.get('q')?.trim() ?? ''
  if (!q || q.length < 2) {
    return NextResponse.json({ results: [] })
  }

  const [tenants, orders] = await Promise.all([
    prisma.tenant.findMany({
      where: {
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { slug: { contains: q, mode: 'insensitive' } },
          { email: { contains: q, mode: 'insensitive' } },
          { phone: { contains: q, mode: 'insensitive' } },
        ],
      },
      select: { id: true, name: true, slug: true, email: true },
      take: 5,
      orderBy: { name: 'asc' },
    }),
    prisma.order.findMany({
      where: {
        OR: [
          { orderNumber: { contains: q, mode: 'insensitive' } },
          { customerName: { contains: q, mode: 'insensitive' } },
          { customerPhone: { contains: q, mode: 'insensitive' } },
        ],
      },
      select: { id: true, orderNumber: true, customerName: true, tenantId: true, total: true },
      take: 5,
      orderBy: { createdAt: 'desc' },
    }),
  ])

  const results = [
    ...tenants.map((t) => ({
      type: 'tenant' as const,
      id: t.id,
      label: t.name,
      sublabel: `/${t.slug} · ${t.email ?? ''}`,
      href: `/admin/tenants/${t.id}`,
    })),
    ...orders.map((o) => ({
      type: 'order' as const,
      id: o.id,
      label: `Pedido #${o.orderNumber}`,
      sublabel: o.customerName ?? '',
      href: `/admin/orders?q=${encodeURIComponent(o.orderNumber ?? o.id)}`,
    })),
  ]

  return NextResponse.json({ results })
}
