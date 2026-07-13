import { getClientsByTenant } from '@/server/queries/client'
import { getEffectiveTenantIdForLayout } from '@/lib/auth/impersonation'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ClientsListClient } from '@/components/tenant/ClientsListClient'

interface ClientsPageProps {
  searchParams: {
    page?: string
    search?: string
    sortBy?: string
  }
}

export default async function ClientsPage({ searchParams }: ClientsPageProps) {
  const tenantId = await getEffectiveTenantIdForLayout()
  if (!tenantId) redirect('/login')

  const page = parseInt(searchParams.page || '1')
  const search = searchParams.search
  const sortBy = (searchParams.sortBy || 'lastOrder') as 'orders' | 'total' | 'lastOrder'

  const result = await getClientsByTenant(tenantId, {
    page,
    limit: 20,
    search,
    sortBy,
  })

  return (
    <div className="w-full">
      <div className="mb-4 md:mb-6 mobile-title-padding">
        <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 dark:text-white">
          Clientes
        </h1>
        <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1">
          Clientes que já fizeram pedidos na sua loja
        </p>
      </div>

      <ClientsListClient
        initialClients={result.clients}
        total={result.total}
        currentPage={result.page}
        totalPages={result.totalPages}
        initialSearch={search}
        initialSortBy={sortBy}
      />
    </div>
  )
}
