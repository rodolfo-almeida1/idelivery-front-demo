import { getServerSession } from 'next-auth'
import { cookies } from 'next/headers'
import { getEffectiveTenantIdForLayout } from '@/lib/auth/impersonation'
import { authOptions } from '@/lib/auth/options'
import { redirect } from 'next/navigation'
import { SessionProvider } from '@/components/providers/SessionProvider'
import { prisma } from '@/lib/prisma/client'

/**
 * Layout só para /onboarding - fora do (tenant) para evitar loop de redirecionamento.
 * Exige lojista logado (tenantId). Se já completou onboarding, redireciona para o painel.
 */
export default async function OnboardingLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const tenantId = await getEffectiveTenantIdForLayout()

  if (!tenantId) {
    redirect('/login')
  }

  const session = await getServerSession(authOptions)
  const cookieStore = await cookies()
  if (
    session?.user?.role === 'SUPER_ADMIN' &&
    cookieStore.get('admin_impersonating_tenant_id')?.value
  ) {
    redirect('/tenant-dashboard')
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { id: true, onboardingCompleted: true },
  })
  if (tenant?.onboardingCompleted) {
    redirect('/tenant-dashboard')
  }

  const [organicProvision, trialIntake] = await Promise.all([
    prisma.tenantAcquisition.findFirst({
      where: {
        tenantId,
        source: 'admin_master',
        medium: 'organic_provision',
      },
      select: { id: true },
    }),
    prisma.tenantAcquisition.findFirst({
      where: { tenantId, source: 'trial_intake' },
      select: { id: true },
    }),
  ])
  if (organicProvision || trialIntake) {
    redirect('/tenant-dashboard')
  }

  return <SessionProvider tenantId={tenant?.id}>{children}</SessionProvider>
}
