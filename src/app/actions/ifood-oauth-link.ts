'use server'

import { revalidatePath } from 'next/cache'
import { getSessionWithEffectiveTenant } from '@/lib/auth/impersonation'
import { ensureIfoodPlaceholderProductId } from '@/lib/ifood/placeholder-product'
import { listIfoodMerchantIds, requestIfoodUserCode, exchangeIfoodAuthorizationCode } from '@/lib/ifood/merchant-oauth'
import { platformCreds } from '@/lib/ifood/ifood-access-token'
import { prisma } from '@/lib/prisma/client'
import { requirePlanCapabilityForTenant } from '@/lib/subscriptions/require-plan-capability-server'

export async function startIfoodOauthLink(args: {
  merchantId: string
}): Promise<
  | {
      success: true
      userCode: string
      verificationUrlComplete: string
      verificationUrl: string
      expiresIn: number
    }
  | { success: false; error: string }
> {
  const creds = platformCreds()
  if (!creds) {
    return { success: false, error: 'IFOOD_CLIENT_ID e IFOOD_CLIENT_SECRET não estão configurados no servidor.' }
  }
  const { session, tenantId } = await getSessionWithEffectiveTenant()
  if (!session?.user || !tenantId) return { success: false, error: 'Não autorizado' }
  const plan = await requirePlanCapabilityForTenant(tenantId, 'integrationsMarketplace')
  if (!plan.ok) return { success: false, error: plan.error }

  const merchantTrim = args.merchantId.trim()
  if (!merchantTrim) return { success: false, error: 'Informe o ID da loja no iFood.' }

  try {
    const uc = await requestIfoodUserCode(creds.clientId)
    await prisma.tenantIfoodIntegration.upsert({
      where: { tenantId },
      create: {
        tenantId,
        enabled: false,
        merchantId: merchantTrim,
        ifoodPendingVerifier: uc.authorizationCodeVerifier,
      },
      update: {
        merchantId: merchantTrim,
        ifoodPendingVerifier: uc.authorizationCodeVerifier,
      },
    })
    revalidatePath('/settings/integracoes')
    return {
      success: true,
      userCode: uc.userCode,
      verificationUrlComplete: uc.verificationUrlComplete,
      verificationUrl: uc.verificationUrl,
      expiresIn: uc.expiresIn,
    }
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : 'Falha ao solicitar código iFood' }
  }
}

export async function completeIfoodOauthLink(args: {
  authorizationCode: string
}): Promise<{ success: true } | { success: false; error: string }> {
  const creds = platformCreds()
  if (!creds) {
    return { success: false, error: 'IFOOD_CLIENT_ID e IFOOD_CLIENT_SECRET não estão configurados no servidor.' }
  }
  const { session, tenantId } = await getSessionWithEffectiveTenant()
  if (!session?.user || !tenantId) return { success: false, error: 'Não autorizado' }
  const plan = await requirePlanCapabilityForTenant(tenantId, 'integrationsMarketplace')
  if (!plan.ok) return { success: false, error: plan.error }

  const code = args.authorizationCode.trim()
  if (!code) return { success: false, error: 'Cole o código de autorização gerado no portal iFood.' }

  const row = await prisma.tenantIfoodIntegration.findUnique({
    where: { tenantId },
    select: {
      id: true,
      merchantId: true,
      ifoodPendingVerifier: true,
    },
  })
  const verifier = row?.ifoodPendingVerifier?.trim()
  const merchantId = row?.merchantId?.trim()
  if (!verifier) {
    return { success: false, error: 'Gere um novo código de vínculo antes de colar o código de autorização.' }
  }
  if (!merchantId) {
    return { success: false, error: 'Merchant ID ausente. Informe o ID da loja e gere o vínculo novamente.' }
  }

  try {
    const bundle = await exchangeIfoodAuthorizationCode({
      clientId: creds.clientId,
      clientSecret: creds.clientSecret,
      authorizationCode: code,
      authorizationCodeVerifier: verifier,
    })

    const merchants = await listIfoodMerchantIds(bundle.accessToken)
    if (merchants.length > 0 && !merchants.includes(merchantId)) {
      return {
        success: false,
        error:
          'Este vínculo não inclui o ID da loja informado. Confira o UUID no portal iFood e tente novamente com o ID correto.',
      }
    }

    await prisma.tenantIfoodIntegration.update({
      where: { tenantId },
      data: {
        ifoodAccessToken: bundle.accessToken,
        ifoodRefreshToken: bundle.refreshToken,
        ifoodTokenExpiresAt: bundle.expiresAt,
        ifoodPendingVerifier: null,
        enabled: true,
      },
    })
    await ensureIfoodPlaceholderProductId(tenantId)
    revalidatePath('/settings/integracoes')
    return { success: true }
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : 'Falha ao trocar código por token' }
  }
}
