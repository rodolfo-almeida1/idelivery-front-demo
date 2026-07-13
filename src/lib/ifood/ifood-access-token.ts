import { prisma } from '@/lib/prisma/client'
import { ifoodDistributedOAuthCreds } from '@/lib/ifood/ifood-env'
import { refreshIfoodAccessToken } from '@/lib/ifood/merchant-oauth'

/** Credenciais OAuth do app distribuído (mesmo que `ifoodDistributedOAuthCreds`). */
export function platformCreds() {
  return ifoodDistributedOAuthCreds()
}

/** Retorna Bearer válido; atualiza Prisma em caso de refresh. */
export async function getValidIfoodAccessTokenForIntegration(integrationId: string): Promise<string | null> {
  const creds = platformCreds()
  if (!creds) return null

  const row = await prisma.tenantIfoodIntegration.findUnique({
    where: { id: integrationId },
    select: {
      ifoodAccessToken: true,
      ifoodRefreshToken: true,
      ifoodTokenExpiresAt: true,
    },
  })
  if (!row) return null

  const access = row.ifoodAccessToken?.trim()
  const refresh = row.ifoodRefreshToken?.trim()
  if (!access) return null

  const skewMs = 120_000
  const exp = row.ifoodTokenExpiresAt?.getTime() ?? 0
  if (exp > Date.now() + skewMs) return access

  if (!refresh) return access

  try {
    const bundle = await refreshIfoodAccessToken({
      clientId: creds.clientId,
      clientSecret: creds.clientSecret,
      refreshToken: refresh,
    })
    await prisma.tenantIfoodIntegration.update({
      where: { id: integrationId },
      data: {
        ifoodAccessToken: bundle.accessToken,
        ifoodRefreshToken: bundle.refreshToken,
        ifoodTokenExpiresAt: bundle.expiresAt,
      },
    })
    return bundle.accessToken
  } catch {
    return access
  }
}