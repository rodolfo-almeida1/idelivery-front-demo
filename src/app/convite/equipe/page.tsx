import { Suspense } from 'react'
import { TeamInviteForm } from '@/components/auth/TeamInviteForm'

export default function ConviteEquipePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-500 text-sm">
          Carregando…
        </div>
      }
    >
      <TeamInviteForm />
    </Suspense>
  )
}
