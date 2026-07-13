import { getEffectiveTenantIdForLayout } from '@/lib/auth/impersonation'
import { URLS } from '@/lib/constants/domains'
import { prisma } from '@/lib/prisma/client'
import { redirect } from 'next/navigation'
import IntegrationsHubClient from './IntegrationsHubClient'
import { IntegrationsPlanWrapper } from './IntegrationsPlanWrapper'

export default async function IntegrationsPage() {
  const tenantId = await getEffectiveTenantIdForLayout()

  if (!tenantId) {
    redirect('/login')
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    include: {
      webhooks: {
        orderBy: { createdAt: 'desc' },
      },
      tenantIfoodIntegration: {
        select: {
          enabled: true,
          merchantId: true,
          autoAcceptOrders: true,
          ifoodOnDemandDeliveryEnabled: true,
          webhookSecret: true,
          /** Só no servidor: usamos para boolean oauthLinked, não repassamos ao cliente */
          ifoodAccessToken: true,
          outboundStatusWebhookUrl: true,
        },
      },
      tenantQueroDeliveryIntegration: {
        select: {
          enabled: true,
          placeId: true,
          autoAcceptOrders: true,
          webhookSecret: true,
          outboundStatusWebhookUrl: true,
        },
      },
    },
  })

  if (!tenant) {
    redirect('/login')
  }

  const ifood = tenant.tenantIfoodIntegration
  const quero = tenant.tenantQueroDeliveryIntegration
  const webhookSecretConfigured = Boolean(ifood?.webhookSecret?.trim())
  const ifoodOauthLinked = Boolean(ifood?.ifoodAccessToken?.trim())
  const queroWebhookSecretConfigured = Boolean(quero?.webhookSecret?.trim())
  const platformIfoodConfigured = Boolean(
    process.env.IFOOD_CLIENT_ID?.trim() && process.env.IFOOD_CLIENT_SECRET?.trim()
  )

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">Integrações</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Conecte marketplaces e sistemas externos ao seu painel iDelivery.
        </p>
      </div>

      <IntegrationsPlanWrapper>
      <div className="rounded-2xl border border-gray-800 bg-[#0b1220] p-5 shadow-sm sm:p-8">
        <IntegrationsHubClient
          platformIfoodConfigured={platformIfoodConfigured}
          ifood={{
            initialEnabled: ifood?.enabled ?? false,
            initialMerchantId: ifood?.merchantId ?? null,
            initialAutoAcceptOrders: ifood?.autoAcceptOrders ?? false,
            initialOnDemandDelivery: ifood?.ifoodOnDemandDeliveryEnabled ?? false,
            webhookSecretConfigured,
            oauthLinked: ifoodOauthLinked,
            webhookUrl: `${URLS.APP}/api/integrations/ifood/webhook`,
            initialOutboundStatusWebhookUrl: ifood?.outboundStatusWebhookUrl ?? null,
          }}
          quero={{
            initialEnabled: quero?.enabled ?? false,
            initialPlaceId: quero?.placeId ?? null,
            initialAutoAcceptOrders: quero?.autoAcceptOrders ?? false,
            webhookSecretConfigured: queroWebhookSecretConfigured,
            webhookUrl: `${URLS.APP}/api/integrations/querodelivery/webhook`,
            initialOutboundStatusWebhookUrl: quero?.outboundStatusWebhookUrl ?? null,
          }}
          universal={{ apiKey: tenant.apiKey, webhooks: tenant.webhooks }}
        />
      </div>
      </IntegrationsPlanWrapper>
    </div>
  )
}
