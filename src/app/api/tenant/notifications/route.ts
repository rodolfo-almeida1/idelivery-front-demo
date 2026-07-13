import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { NotificationType, NotificationChannel } from '@prisma/client'
import { formatDate } from '@/lib/utils/format'

function subscriptionInsight(tenant: {
  subscriptionPlan: string
  subscriptionEnds: Date | null
  status: string
  blockedReason: string | null
}) {
  // `isBlocked` no schema é também usado para "pausar loja" no painel — não confundir com suspensão master.
  if (tenant.status === 'BLOCKED' || tenant.status === 'SUSPENDED') {
    return {
      level: 'restricted' as const,
      title: tenant.status === 'BLOCKED' ? 'Conta restrita' : 'Conta suspensa',
      message: tenant.blockedReason
        ? `Motivo: ${tenant.blockedReason}. Contacte o suporte iDelivery.`
        : 'A conta foi suspensa ou restrita pela plataforma. Contacte o suporte iDelivery para regularizar.',
    }
  }

  if (!tenant.subscriptionEnds) return null

  const end = new Date(tenant.subscriptionEnds)
  const now = new Date()
  const diffMs = end.getTime() - now.getTime()
  const hours = Math.ceil(diffMs / (60 * 60 * 1000))

  if (diffMs <= 0) {
    if (tenant.subscriptionPlan === 'FREE') {
      return {
        level: 'overdue' as const,
        title: 'Período de teste encerrado',
        message: `Seu teste grátis encerrou em ${formatDate(end)}. Ative um plano para continuar com todos os recursos.`,
        renewAt: end.toISOString(),
      }
    }
    return {
      level: 'overdue' as const,
      title: 'Mensalidade em atraso',
      message: `A data de renovação (${formatDate(end)}) já passou. Renove o plano para evitar interrupções.`,
      renewAt: end.toISOString(),
    }
  }

  if (hours <= 24) {
    if (tenant.subscriptionPlan === 'FREE') {
      return {
        level: 'warning' as const,
        title: 'Fim do teste grátis',
        message: `Falta menos de 24h para o fim do teste grátis (${formatDate(end)}). Escolha um plano para evitar interrupções.`,
        renewAt: end.toISOString(),
      }
    }
    return {
      level: 'warning' as const,
      title: 'Lembrete de mensalidade',
      message: `Falta menos de 24h para a renovação (${formatDate(end)}). Regularize para evitar bloqueio.`,
      renewAt: end.toISOString(),
    }
  }

  return null
}

export async function GET(_request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(_request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        subscriptionPlan: true,
        subscriptionEnds: true,
        status: true,
        blockedReason: true,
      },
    })

    if (!tenant) {
      return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })
    }

    const systemNotifications = await prisma.notification.findMany({
      where: {
        tenantId,
        type: NotificationType.SYSTEM,
        channel: NotificationChannel.IN_APP,
      },
      orderBy: { createdAt: 'desc' },
      take: 40,
      select: {
        id: true,
        title: true,
        message: true,
        isRead: true,
        createdAt: true,
      },
    })

    const sub = subscriptionInsight({
      subscriptionPlan: tenant.subscriptionPlan,
      subscriptionEnds: tenant.subscriptionEnds,
      status: tenant.status,
      blockedReason: tenant.blockedReason,
    })

    return NextResponse.json({
      systemNotifications: systemNotifications.map((n) => ({
        ...n,
        createdAt: n.createdAt.toISOString(),
      })),
      subscription: sub
        ? {
            level: sub.level,
            title: sub.title,
            message: sub.message,
            renewAt: tenant.subscriptionEnds?.toISOString() ?? null,
          }
        : null,
    })
  } catch (e) {
    console.error('[GET /api/tenant/notifications]', e)
    return NextResponse.json({ error: 'Erro ao carregar' }, { status: 500 })
  }
}
