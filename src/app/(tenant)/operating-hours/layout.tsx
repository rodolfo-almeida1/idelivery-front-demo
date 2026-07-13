import { StoreAdminPageShell } from '@/components/tenant/StoreAdminPageShell'

export default function OperatingHoursLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <StoreAdminPageShell>{children}</StoreAdminPageShell>
}
