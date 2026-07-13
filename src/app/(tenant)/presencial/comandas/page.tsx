import { getEffectiveTenantIdForLayout } from '@/lib/auth/impersonation'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma/client'
import { ComandasListClient } from '@/components/presencial/ComandasListClient'
import { SalaoSubnav } from '@/components/presencial/SalaoSubnav'

export default async function PresencialComandasPage() {
  const tenantId = await getEffectiveTenantIdForLayout()
  if (!tenantId) redirect('/login')
  const comandas = await prisma.comanda.findMany({
    where: { tenantId },
    orderBy: { updatedAt: 'desc' },
    include: {
      mesa: { select: { id: true, name: true } },
      items: {
        include: { product: { select: { id: true, name: true } } },
      },
    },
  })

  const comandasJson = JSON.parse(JSON.stringify(comandas))

  return (
    <div className="w-full p-4 md:p-6">
      <div className="mb-6 space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-violet-600 dark:text-violet-400">
            Salão
          </p>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">Comandas</h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Todas as comandas abertas e histórico do dia.
          </p>
        </div>
        <SalaoSubnav />
      </div>
      <ComandasListClient initialComandas={comandasJson} />
    </div>
  )
}
