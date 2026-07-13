import Link from 'next/link'
import { getEffectiveTenantIdForLayout } from '@/lib/auth/impersonation'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma/client'
import { GarcomGarconsHubClient } from '@/components/presencial/GarcomGarconsHubClient'

export default async function PresencialGarcomPage() {
  const tenantId = await getEffectiveTenantIdForLayout()
  if (!tenantId) redirect('/login')

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      slug: true,
      presencialEnabled: true,
      presencialGarcomEnabled: true,
    },
  })

  if (!tenant?.presencialEnabled) redirect('/tenant-dashboard')
  if (!tenant.presencialGarcomEnabled) redirect('/presencial/mesas')

  return (
    <div className="w-full p-4 md:p-6 space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/presencial/mesas"
          className="text-sm text-orange-600 hover:underline dark:text-orange-400"
        >
          ← Salão (mesas)
        </Link>
      </div>
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Garçons (app)</h1>
        <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
          Cadastre telefone e PIN de cada garçom para o app iDelivery Garçom. Garçons antigos precisam ter o
          telefone preenchido em Editar antes de conseguir entrar.
        </p>
      </div>
      <GarcomGarconsHubClient />
    </div>
  )
}
