import { getEffectiveTenantIdForLayout } from '@/lib/auth/impersonation'
import { redirect } from 'next/navigation'
import { MesasHubClient } from '@/components/presencial/MesasHubClient'
import { SalaoSubnav } from '@/components/presencial/SalaoSubnav'
import { prisma } from '@/lib/prisma/client'

export default async function PresencialMesasPage({
  searchParams,
}: {
  searchParams?: { tab?: string }
}) {
  const tenantId = await getEffectiveTenantIdForLayout()
  if (!tenantId) redirect('/login')

  const [mesas, tenant] = await Promise.all([
    prisma.mesa.findMany({
      where: { tenantId },
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
    }),
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { slug: true },
    }),
  ])

  return (
    <div className="w-full p-4 md:p-6">
      <div className="mb-6 space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-violet-600 dark:text-violet-400">
            Salão
          </p>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">Mesas</h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Lista, layout arrastável do salão, reservas e QR por mesa.
          </p>
        </div>
        <SalaoSubnav />
      </div>
      <MesasHubClient
        initialMesas={mesas}
        tenantSlug={tenant?.slug ?? ''}
        initialTab={searchParams?.tab}
      />
    </div>
  )
}
