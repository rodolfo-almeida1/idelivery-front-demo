import { StoreAdminPageShell } from '@/components/tenant/StoreAdminPageShell'

export default function PerfilLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <StoreAdminPageShell>{children}</StoreAdminPageShell>
}
