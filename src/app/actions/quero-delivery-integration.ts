'use server'

import { Prisma } from '@prisma/client'
import { revalidatePath } from 'next/cache'
import { getSessionWithEffectiveTenant } from '@/lib/auth/impersonation'
import { ensureQueroDeliveryPlaceholderProductId } from '@/lib/quero-delivery/placeholder-product'
import { prisma } from '@/lib/prisma/client'
import { requirePlanCapabilityForTenant } from '@/lib/subscriptions/require-plan-capability-server'

export type SaveQueroDeliveryIntegrationInput = {
  enabled: boolean
  placeId: string
  autoAcceptOrders: boolean
  webhookSecret?: string | null
  clearWebhookSecret?: boolean
  outboundStatusWebhookUrl?: string | null
}

export async function saveTenantQueroDeliveryIntegration(
  input: SaveQueroDeliveryIntegrationInput
): Promise<{ success: true } | { success: false; error: string }> {
  try {
    const { session, tenantId } = await getSessionWithEffectiveTenant()
    if (!session?.user || !tenantId) {
      return { success: false, error: 'Não autorizado' }
    }
    const plan = await requirePlanCapabilityForTenant(tenantId, 'integrationsMarketplace')
    if (!plan.ok) {
      return { success: false, error: plan.error }
    }

    const placeTrim = input.placeId.trim()
    if (input.clearWebhookSecret && input.enabled) {
      return {
        success: false,
        error: 'Desative a integração antes de remover o segredo do webhook.',
      }
    }

    const existing = await prisma.tenantQueroDeliveryIntegration.findUnique({
      where: { tenantId },
      select: { webhookSecret: true },
    })
    const hasSecret = Boolean(existing?.webhookSecret?.trim())

    if (input.enabled) {
      if (!placeTrim) {
        return { success: false, error: 'Informe o Place ID da loja no Quero Delivery para ativar.' }
      }
      const newSecret = input.webhookSecret?.trim()
      if (!hasSecret && !newSecret) {
        return {
          success: false,
          error:
            'Informe o segredo do webhook (o parceiro ou seu middleware deve enviar o mesmo valor no header ao chamar nossa URL).',
        }
      }
    }

    let nextSecret: string | null | undefined
    if (input.clearWebhookSecret) {
      nextSecret = null
    } else if (input.webhookSecret?.trim()) {
      nextSecret = input.webhookSecret.trim()
    }

    const outboundUrl = (input.outboundStatusWebhookUrl ?? '').toString().trim() || null

    try {
      await prisma.tenantQueroDeliveryIntegration.upsert({
        where: { tenantId },
        create: {
          tenantId,
          enabled: input.enabled,
          placeId: placeTrim || null,
          autoAcceptOrders: input.autoAcceptOrders,
          webhookSecret: nextSecret ?? null,
          outboundStatusWebhookUrl: outboundUrl,
        },
        update: {
          enabled: input.enabled,
          placeId: placeTrim || null,
          autoAcceptOrders: input.autoAcceptOrders,
          outboundStatusWebhookUrl: outboundUrl,
          ...(nextSecret !== undefined ? { webhookSecret: nextSecret } : {}),
        },
      })
    } catch (e: unknown) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        return {
          success: false,
          error: 'Este Place ID já está em uso em outra loja. Cada loja Quero Delivery deve ser única na plataforma.',
        }
      }
      throw e
    }

    if (input.enabled) {
      await ensureQueroDeliveryPlaceholderProductId(tenantId)
    }

    revalidatePath('/settings/integracoes')
    return { success: true }
  } catch (e) {
    console.error('[saveTenantQueroDeliveryIntegration]', e)
    return { success: false, error: 'Não foi possível salvar as configurações do Quero Delivery.' }
  }
}
