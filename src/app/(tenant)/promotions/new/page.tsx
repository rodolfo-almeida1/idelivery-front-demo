import { getEffectiveTenantIdForLayout } from '@/lib/auth/impersonation'
import { redirect } from 'next/navigation'
import { PromotionEditor } from '@/components/tenant/PromotionEditor'

export default async function NewPromotionPage() {
  const tenantId = await getEffectiveTenantIdForLayout()
  if (!tenantId) redirect('/login')

  return (
    <div className="w-full">
      <PromotionEditor />
    </div>
  )
}
