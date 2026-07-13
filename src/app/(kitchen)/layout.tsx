import { KitchenLayoutClient } from '@/app/(kitchen)/layout-client'
import { SessionProvider } from '@/components/providers/SessionProvider'
import { getCurrentSession } from '@/lib/auth/config'
import { getEffectiveTenantIdForLayout } from '@/lib/auth/impersonation'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma/client'
import { isTenantKitchenPanelEnabled } from '@/lib/tenant/kitchen-panel'
import { loadTenantAccessForUser } from '@/lib/auth/load-tenant-access'
import { hasTenantScope } from '@/lib/auth/tenant-permissions'

/**
 * Layout específico para a cozinha
 * Não inclui o sidebar do lojista - apenas o conteúdo da cozinha
 */
export default async function KitchenLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const tenantId = await getEffectiveTenantIdForLayout()

  // Verifica se está autenticado
  if (!tenantId) {
    redirect('/login')
  }

  // Verifica se o tenant requer cozinha
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      businessType: true,
      kitchenEnabled: true,
      presencialEnviarCozinha: true,
      presencialBarEnabled: true,
    },
  })

  if (
    !tenant ||
    !isTenantKitchenPanelEnabled({
      businessType: tenant.businessType,
      kitchenEnabled: tenant.kitchenEnabled,
      presencialEnviarCozinha: tenant.presencialEnviarCozinha,
      presencialBarEnabled: tenant.presencialBarEnabled,
    })
  ) {
    redirect('/tenant-dashboard')
  }

  const session = await getCurrentSession()
  if (session?.user?.id && session.user.tenantId) {
    const access = await loadTenantAccessForUser(
      session.user.id,
      session.user.tenantId,
      session.user.role ?? 'TENANT_STAFF',
      // @ts-expect-error impersonation flag
      session.user.isImpersonated === true
    )
    if (!hasTenantScope(access.scopes, 'kitchen')) {
      redirect('/tenant-dashboard')
    }
  }

  return (
    <SessionProvider>
      <KitchenLayoutClient>
        <div className="min-h-screen bg-gray-100 dark:bg-gray-950">{children}</div>
      </KitchenLayoutClient>
    </SessionProvider>
  )
}


