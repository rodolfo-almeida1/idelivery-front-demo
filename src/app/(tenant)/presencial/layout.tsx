import { getEffectiveTenantIdForLayout } from '@/lib/auth/impersonation'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma/client'
import {
  getTenantCapabilities,
  isPresencialAllowed,
} from '@/lib/subscriptions/tenant-capabilities'
import { PresencialPlanGate } from '@/components/tenant/PresencialPlanGate'

export default async function PresencialLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const tenantId = await getEffectiveTenantIdForLayout()
  if (!tenantId) {
    redirect('/login')
  }

  const caps = await getTenantCapabilities(tenantId)
  if (!caps.isLegacyUnrestricted && !caps.presencial) {
    return <PresencialPlanGate />
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { presencialEnabled: true },
  })
  if (!tenant?.presencialEnabled) {
    redirect('/settings/salao')
  }

  if (!isPresencialAllowed(caps, tenant)) {
    return <PresencialPlanGate />
  }

  return <>{children}</>
}
