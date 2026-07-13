import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import { prisma } from '@/lib/prisma/client'
import { AuditAction, OrderStatus, SubscriptionPlan, TenantStatus, WithdrawalStatus } from '@prisma/client'

async function ensureSuperAdmin() {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'SUPER_ADMIN') return null
  return session
}

function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return '""'
  const text = String(value).replace(/"/g, '""')
  return `"${text}"`
}

function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(csvEscape).join(';')]
  for (const row of rows) {
    lines.push(row.map(csvEscape).join(';'))
  }
  return lines.join('\n')
}

export async function GET(request: NextRequest) {
  try {
    const session = await ensureSuperAdmin()
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const kind = searchParams.get('kind')

    if (kind === 'tenants') {
      const search = searchParams.get('search') || undefined
      const status = (searchParams.get('status') as TenantStatus | null) || undefined
      const plan = (searchParams.get('plan') as SubscriptionPlan | null) || undefined
      const dateFrom = searchParams.get('dateFrom') ? new Date(searchParams.get('dateFrom') as string) : undefined
      const dateTo = searchParams.get('dateTo') ? new Date(searchParams.get('dateTo') as string) : undefined

      const tenants = await prisma.tenant.findMany({
        where: {
          AND: [
            search
              ? {
                  OR: [
                    { name: { contains: search, mode: 'insensitive' } },
                    { slug: { contains: search, mode: 'insensitive' } },
                    { email: { contains: search, mode: 'insensitive' } },
                  ],
                }
              : {},
            status ? { status } : {},
            plan ? { subscriptionPlan: plan } : {},
            dateFrom ? { createdAt: { gte: dateFrom } } : {},
            dateTo ? { createdAt: { lte: dateTo } } : {},
          ],
        },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          slug: true,
          email: true,
          phone: true,
          status: true,
          subscriptionPlan: true,
          subscriptionEnds: true,
          balance: true,
          platformCommission: true,
          createdAt: true,
        },
      })

      const csv = toCsv(
        [
          'id',
          'nome',
          'slug',
          'email',
          'telefone',
          'status',
          'plano',
          'vencimento_assinatura',
          'saldo',
          'comissao_percentual',
          'criado_em',
        ],
        tenants.map((tenant) => [
          tenant.id,
          tenant.name,
          tenant.slug,
          tenant.email,
          tenant.phone || '',
          tenant.status,
          tenant.subscriptionPlan,
          tenant.subscriptionEnds ? tenant.subscriptionEnds.toISOString() : '',
          tenant.balance,
          ((tenant.platformCommission || 0) * 100).toFixed(2),
          tenant.createdAt.toISOString(),
        ])
      )

      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="tenants-export-${Date.now()}.csv"`,
        },
      })
    }

    if (kind === 'orders') {
      const query = searchParams.get('q')?.trim() || ''
      const tenantId = searchParams.get('tenantId') || undefined
      const status = (searchParams.get('status') as OrderStatus | null) || undefined

      const where = {
        ...(tenantId ? { tenantId } : {}),
        ...(status ? { status } : {}),
        ...(query
          ? {
              OR: [
                { orderNumber: { contains: query, mode: 'insensitive' as const } },
                { customerName: { contains: query, mode: 'insensitive' as const } },
                { customerPhone: { contains: query, mode: 'insensitive' as const } },
                { tenant: { name: { contains: query, mode: 'insensitive' as const } } },
              ],
            }
          : {}),
      }

      const orders = await prisma.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 2000,
        include: {
          tenant: {
            select: { id: true, name: true, slug: true },
          },
        },
      })

      const csv = toCsv(
        [
          'id',
          'numero_pedido',
          'tenant_id',
          'loja',
          'slug_loja',
          'cliente',
          'telefone',
          'status',
          'subtotal',
          'taxa_entrega',
          'desconto',
          'total',
          'tipo',
          'criado_em',
        ],
        orders.map((order) => [
          order.id,
          order.orderNumber,
          order.tenant.id,
          order.tenant.name,
          order.tenant.slug,
          order.customerName || '',
          order.customerPhone || '',
          order.status,
          order.subtotal,
          order.deliveryFee,
          order.discount,
          order.total,
          order.type,
          order.createdAt.toISOString(),
        ])
      )

      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="orders-export-${Date.now()}.csv"`,
        },
      })
    }

    if (kind === 'subscriptions') {
      const query = searchParams.get('q')?.trim() || ''
      const plan = (searchParams.get('plan') as SubscriptionPlan | null) || undefined
      const status = (searchParams.get('status') as TenantStatus | null) || undefined

      const tenants = await prisma.tenant.findMany({
        where: {
          ...(query
            ? {
                OR: [
                  { name: { contains: query, mode: 'insensitive' } },
                  { email: { contains: query, mode: 'insensitive' } },
                  { slug: { contains: query, mode: 'insensitive' } },
                ],
              }
            : {}),
          ...(plan ? { subscriptionPlan: plan } : {}),
          ...(status ? { status } : {}),
        },
        select: {
          id: true,
          name: true,
          slug: true,
          email: true,
          status: true,
          subscriptionPlan: true,
          subscriptionEnds: true,
          createdAt: true,
        },
        orderBy: { subscriptionEnds: 'asc' },
      })

      const csv = toCsv(
        [
          'id',
          'nome',
          'slug',
          'email',
          'status_loja',
          'plano_assinatura',
          'vencimento_assinatura',
          'criado_em',
        ],
        tenants.map((tenant) => [
          tenant.id,
          tenant.name,
          tenant.slug,
          tenant.email,
          tenant.status,
          tenant.subscriptionPlan,
          tenant.subscriptionEnds ? tenant.subscriptionEnds.toISOString() : '',
          tenant.createdAt.toISOString(),
        ])
      )

      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="subscriptions-export-${Date.now()}.csv"`,
        },
      })
    }

    if (kind === 'withdrawals') {
      const status = (searchParams.get('status') as WithdrawalStatus | null) || undefined

      const withdrawals = await prisma.withdrawal.findMany({
        where: {
          ...(status ? { status } : {}),
        },
        include: {
          tenant: {
            select: { id: true, name: true, slug: true },
          },
        },
        orderBy: { requestedAt: 'desc' },
      })

      const csv = toCsv(
        [
          'id',
          'tenant_id',
          'loja',
          'slug_loja',
          'valor_bruto',
          'taxa',
          'valor_liquido',
          'status',
          'pix_tipo',
          'pix_chave',
          'solicitado_em',
          'aprovado_em',
          'concluido_em',
          'motivo_rejeicao',
        ],
        withdrawals.map((withdrawal) => [
          withdrawal.id,
          withdrawal.tenantId,
          withdrawal.tenant.name,
          withdrawal.tenant.slug,
          withdrawal.amount,
          withdrawal.fee,
          withdrawal.netAmount,
          withdrawal.status,
          withdrawal.pixKeyType || '',
          withdrawal.pixKey || '',
          withdrawal.requestedAt.toISOString(),
          withdrawal.approvedAt ? withdrawal.approvedAt.toISOString() : '',
          withdrawal.completedAt ? withdrawal.completedAt.toISOString() : '',
          withdrawal.rejectionReason || '',
        ])
      )

      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="withdrawals-export-${Date.now()}.csv"`,
        },
      })
    }

    if (kind === 'audit-logs') {
      const q = searchParams.get('q')?.trim() || ''
      const action = (searchParams.get('action') as AuditAction | null) || undefined

      const logs = await prisma.auditLog.findMany({
        where: {
          ...(action ? { action } : {}),
          ...(q
            ? {
                OR: [
                  { entityType: { contains: q, mode: 'insensitive' } },
                  { entityId: { contains: q, mode: 'insensitive' } },
                  { userId: { contains: q, mode: 'insensitive' } },
                  { ipAddress: { contains: q, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: 5000,
      })

      const csv = toCsv(
        [
          'id',
          'acao',
          'entidade_tipo',
          'entidade_id',
          'usuario_id',
          'tenant_id',
          'ip',
          'user_agent',
          'alteracoes_json',
          'criado_em',
        ],
        logs.map((log) => [
          log.id,
          log.action,
          log.entityType,
          log.entityId || '',
          log.userId || '',
          log.tenantId || '',
          log.ipAddress || '',
          log.userAgent || '',
          log.changes ? JSON.stringify(log.changes) : '',
          log.createdAt.toISOString(),
        ])
      )

      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="audit-logs-export-${Date.now()}.csv"`,
        },
      })
    }

    return NextResponse.json({ error: 'Tipo de exportação inválido.' }, { status: 400 })
  } catch (error) {
    console.error('[admin/export] erro:', error)
    return NextResponse.json({ error: 'Erro ao gerar exportação.' }, { status: 500 })
  }
}
