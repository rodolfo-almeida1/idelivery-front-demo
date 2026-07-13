'use server'

import { Prisma } from '@prisma/client'
import { revalidatePath } from 'next/cache'
import { getSessionWithEffectiveTenant } from '@/lib/auth/impersonation'
import { ensureIfoodPlaceholderProductId } from '@/lib/ifood/placeholder-product'
import { prisma } from '@/lib/prisma/client'
import { requirePlanCapabilityForTenant } from '@/lib/subscriptions/require-plan-capability-server'

export type SaveIfoodIntegrationInput = {
  enabled: boolean
  merchantId: string
  autoAcceptOrders: boolean
  ifoodOnDemandDeliveryEnabled?: boolean
  /** Se preenchido, substitui o segredo atual */
  webhookSecret?: string | null
  /** Remove o segredo armazenado (exige integração desativada) */
  clearWebhookSecret?: boolean
  /** URL opcional para POST quando o status de um pedido iFood mudar no painel */
  outboundStatusWebhookUrl?: string | null
}

export async function saveTenantIfoodIntegration(
  input: SaveIfoodIntegrationInput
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

    const merchantTrim = input.merchantId.trim()
    if (input.clearWebhookSecret && input.enabled) {
      return {
        success: false,
        error: 'Desative a integração antes de remover o segredo do webhook.',
      }
    }

    const existing = await prisma.tenantIfoodIntegration.findUnique({
      where: { tenantId },
      select: { webhookSecret: true, ifoodAccessToken: true },
    })
    const hasSecret = Boolean(existing?.webhookSecret?.trim())
    const hasOauth = Boolean(existing?.ifoodAccessToken?.trim())
    const platformConfigured = Boolean(
      process.env.IFOOD_CLIENT_ID?.trim() && process.env.IFOOD_CLIENT_SECRET?.trim()
    )

    if (input.enabled) {
      if (!merchantTrim) {
        return { success: false, error: 'Informe o Merchant ID da loja no iFood para ativar.' }
      }
      const newSecret = input.webhookSecret?.trim()
      const secretOk = hasSecret || Boolean(newSecret) || (platformConfigured && hasOauth)
      if (!secretOk) {
        return {
          success: false,
          error:
            platformConfigured && !hasOauth
              ? 'Conclua o vínculo com o iFood (código de autorização) ou informe o segredo do webhook legado em Avançado.'
              : 'Informe o segredo do webhook (o parceiro deve enviar o mesmo valor no header ao chamar nossa URL).',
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
      await prisma.tenantIfoodIntegration.upsert({
        where: { tenantId },
        create: {
          tenantId,
          enabled: input.enabled,
          merchantId: merchantTrim || null,
          autoAcceptOrders: input.autoAcceptOrders,
          ifoodOnDemandDeliveryEnabled: input.ifoodOnDemandDeliveryEnabled ?? false,
          webhookSecret: nextSecret ?? null,
          outboundStatusWebhookUrl: outboundUrl,
        },
        update: {
          enabled: input.enabled,
          merchantId: merchantTrim || null,
          autoAcceptOrders: input.autoAcceptOrders,
          ifoodOnDemandDeliveryEnabled: input.ifoodOnDemandDeliveryEnabled ?? false,
          outboundStatusWebhookUrl: outboundUrl,
          ...(nextSecret !== undefined ? { webhookSecret: nextSecret } : {}),
        },
      })
    } catch (e: unknown) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        return {
          success: false,
          error: 'Este Merchant ID já está em uso em outra loja. Cada loja iFood deve ser única na plataforma.',
        }
      }
      throw e
    }

    if (input.enabled) {
      await ensureIfoodPlaceholderProductId(tenantId)
    }

    revalidatePath('/settings/integracoes')
    return { success: true }
  } catch (e) {
    console.error('[saveTenantIfoodIntegration]', e)
    return { success: false, error: 'Não foi possível salvar as configurações do iFood.' }
  }
}
