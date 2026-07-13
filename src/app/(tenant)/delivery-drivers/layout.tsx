import { StoreAdminPageShell } from '@/components/tenant/StoreAdminPageShell'

export default function DeliveryDriversLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <StoreAdminPageShell>{children}</StoreAdminPageShell>
}
