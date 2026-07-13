import { AtendimentoPageShell } from '@/components/tenant/AtendimentoPageShell'

export default function AtendimentoLayout({ children }: { children: React.ReactNode }) {
  return <AtendimentoPageShell>{children}</AtendimentoPageShell>
}
