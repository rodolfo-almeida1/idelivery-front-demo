import { requireRole } from '@/lib/auth/config'
import { EntregasPlatformShell } from '@/components/entregas/EntregasPlatformShell'

export const metadata = {
  title: 'Plataforma Entregadores · iDelivery',
  description: 'Gestão da rede de entregadores — pilotos, cidades, entregas e financeiro.',
}

export default async function EntregasLayout({ children }: { children: React.ReactNode }) {
  await requireRole('SUPER_ADMIN')
  return <EntregasPlatformShell>{children}</EntregasPlatformShell>
}
