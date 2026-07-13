import { getEffectiveTenantIdForLayout } from '@/lib/auth/impersonation'
import { redirect } from 'next/navigation'
import { PromotionEditor } from '@/components/tenant/PromotionEditor'

export default async function PromotionEditPageRoute({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const tenantId = await getEffectiveTenantIdForLayout()
  if (!tenantId) redirect('/login')
  const { id } = await params

  return (
    <div className="w-full">
      <PromotionEditor promotionId={id} />
    </div>
  )
}
