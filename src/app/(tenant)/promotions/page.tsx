import { getEffectiveTenantIdForLayout } from '@/lib/auth/impersonation'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { PromotionsClient } from '@/components/tenant/PromotionsClient'

export default async function PromotionsPage() {
  const tenantId = await getEffectiveTenantIdForLayout()
  
  if (!tenantId) {
    redirect('/login')
  }

  return (
    <div className="w-full">
      <div className="mb-4 md:mb-6 mobile-title-padding">
        <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 dark:text-white">Promoções</h1>
        <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1">Gerencie suas promoções temporárias</p>
      </div>

      <PromotionsClient />
    </div>
  )
}
