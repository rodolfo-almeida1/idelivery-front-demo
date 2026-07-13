import { redirect } from 'next/navigation'
import { getCurrentSession } from '@/lib/auth/config'
import { TeamUsersManager } from '@/components/tenant/settings/TeamUsersManager'

export default async function SettingsUsuariosPage() {
  const session = await getCurrentSession()
  if (session?.user?.role !== 'TENANT_OWNER') {
    redirect('/tenant-dashboard')
  }

  return <TeamUsersManager />
}
