import { requireRole } from '@/lib/auth/config'
import { AffiliateHeader } from '@/components/affiliate/AffiliateHeader'

export default async function AfiliadoLayout({ children }: { children: React.ReactNode }) {
  await requireRole('AFFILIATE')

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <AffiliateHeader />
      <div className="max-w-5xl mx-auto px-4 py-8">{children}</div>
    </div>
  )
}
