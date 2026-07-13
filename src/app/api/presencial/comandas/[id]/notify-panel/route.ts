import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { NotificationChannel, NotificationType } from '@prisma/client'
import { requirePresencialGarcomEnabled } from '@/lib/presencial/presencial-api-access'

async function assertGarcomPanel(tenantId: string) {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      presencialGarcomNotificarPainel: true,
    },
  })
  if (!tenant?.presencialGarcomNotificarPainel) {
    return { ok: false as const, code: 'PANEL_OFF' as const }
  }
  return { ok: true as const }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requirePresencialGarcomEnabled(request)
    if (!gate.ok) return gate.response

    const panel = await assertGarcomPanel(gate.access.tenantId)
    if (!panel.ok) {
      return NextResponse.json(
        { error: 'Notificação ao painel desativada nas configurações' },
        { status: 403 }
      )
    }

    const { id: comandaId } = await context.params
    const comanda = await prisma.comanda.findFirst({
      where: { id: comandaId, tenantId: gate.access.tenantId, status: 'OPEN' },
      include: {
        mesa: { select: { name: true } },
        items: { include: { product: { select: { name: true } } } },
      },
    })
    if (!comanda) {
      return NextResponse.json({ error: 'Comanda não encontrada ou já fechada' }, { status: 404 })
    }

    const mesaLabel = comanda.mesa?.name ? `Mesa ${comanda.mesa.name}` : 'Balcão'
    const lines = comanda.items
      .map((i) => `${i.quantity}x ${i.product?.name ?? 'Item'}`)
      .slice(0, 12)
    const more = comanda.items.length > 12 ? `\n… e mais ${comanda.items.length - 12} linha(s)` : ''
    const message = `Atualização do salão (${mesaLabel}).\n${lines.join('\n')}${more}`

    await prisma.notification.create({
      data: {
        type: NotificationType.SYSTEM,
        channel: NotificationChannel.IN_APP,
        title: `Salão — ${mesaLabel}`,
        message,
        tenantId: gate.access.tenantId,
        data: { kind: 'presencial_comanda', comandaId: comanda.id },
      },
    })

    return NextResponse.json({ success: true })
  } catch (e) {
    console.error('[notify-panel]', e)
    return NextResponse.json({ error: 'Erro ao notificar painel' }, { status: 500 })
  }
}
