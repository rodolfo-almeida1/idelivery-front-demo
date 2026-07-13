import { prisma } from '@/lib/prisma/client'

export type TenantPanelAttentionKind =
  | 'whatsapp_human_handoff'
  | 'whatsapp_extra_request'
  /** Cliente confirmou pedido de cancelamento via WhatsApp — alerta vermelho no painel. */
  | 'whatsapp_cancel_request'
  /** Novo pedido: reforça o SSE / som mesmo com vários pedidos em sequência. */
  | 'new_order'
  /** Cliente pediu pelo QR na mesa — alerta aba Mesas no PDV. */
  | 'mesa_self_order'
  /** Garçom ou PDV lançou itens na comanda — alerta no salão. */
  | 'salao_staff_order'
  /** Cozinha marcou itens do salão como prontos. */
  | 'salao_kitchen_ready'

/** Evita spam no painel; pedidos repetidos de atenção no mesmo contato ainda geram novo sinal após este intervalo. */
const DEDUPE_MS = 18_000
/** QR na mesa: dedupe curto só para o mesmo texto (novo item na mesma comanda deve apitar de novo). */
const MESA_QR_DEDUPE_MS = 5_000

/**
 * Grava sinal para o painel (SSE /api/orders/stream) tocar o alerta sonoro.
 * Não dispara quando o staff responde pelo painel — use só a partir de mensagem do cliente (IA/webhook).
 */
export async function recordTenantPanelAttentionSignal(input: {
  tenantId: string
  kind: TenantPanelAttentionKind
  contactId?: string | null
  orderId?: string | null
  summary?: string | null
}): Promise<void> {
  try {
    const orderId = input.orderId?.trim() || null

    if (input.kind === 'mesa_self_order' || input.kind === 'salao_staff_order') {
      const summary = input.summary?.trim() || null
      const sinceMesa = new Date(Date.now() - MESA_QR_DEDUPE_MS)
      const recentMesa = await prisma.tenantPanelAttentionSignal.findFirst({
        where: {
          tenantId: input.tenantId,
          kind: input.kind,
          ...(summary ? { summary } : {}),
          createdAt: { gt: sinceMesa },
        },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      })
      if (recentMesa) return
    } else {
      const since = new Date(Date.now() - DEDUPE_MS)
      const recent = await prisma.tenantPanelAttentionSignal.findFirst({
        where: {
          tenantId: input.tenantId,
          kind: input.kind,
          ...(input.contactId ? { contactId: input.contactId } : {}),
          orderId,
          createdAt: { gt: since },
        },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      })
      if (recent) return
    }

    await prisma.tenantPanelAttentionSignal.create({
      data: {
        tenantId: input.tenantId,
        kind: input.kind,
        contactId: input.contactId?.trim() || null,
        orderId,
        summary: input.summary ? input.summary.slice(0, 500) : null,
      },
    })
  } catch (e) {
    console.warn('[recordTenantPanelAttentionSignal]', e)
  }
}
