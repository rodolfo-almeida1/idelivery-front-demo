import { Suspense } from 'react'
import { TenantOrganicInviteForm } from '@/components/auth/TenantOrganicInviteForm'

export default function ConviteLojistaPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-500 text-sm">
          Carregando…
        </div>
      }
    >
      <TenantOrganicInviteForm />
    </Suspense>
  )
}
