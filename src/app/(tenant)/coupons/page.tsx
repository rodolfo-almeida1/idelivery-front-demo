import { getCouponsByTenant } from '@/server/queries/coupon'
import { getEffectiveTenantIdForLayout } from '@/lib/auth/impersonation'
import { redirect } from 'next/navigation'
import { CouponsHubClient } from '@/components/tenant/coupons/CouponsHubClient'
import { CouponType } from '@prisma/client'

interface CouponsPageProps {
  searchParams: {
    page?: string
    search?: string
    type?: string
  }
}

export default async function CouponsPage({ searchParams }: CouponsPageProps) {
  const tenantId = await getEffectiveTenantIdForLayout()

  if (!tenantId) {
    redirect('/login')
  }

  const page = parseInt(searchParams.page || '1')
  const search = searchParams.search
  const typeParam = searchParams.type
  const type =
    typeParam && Object.values(CouponType).includes(typeParam as CouponType)
      ? (typeParam as CouponType)
      : undefined

  const result = await getCouponsByTenant(tenantId, {
    page,
    limit: 20,
    search,
    type,
  })

  const couponsData = result || {
    coupons: [],
    total: 0,
    page: 1,
    totalPages: 0,
  }

  return (
    <div className="w-full">
      <CouponsHubClient
        initialCoupons={couponsData.coupons || []}
        total={couponsData.total || 0}
        currentPage={couponsData.page || 1}
        totalPages={couponsData.totalPages || 0}
        initialType={type}
        initialSearch={search}
        tenantId={tenantId}
      />
    </div>
  )
}

