'use client'

import { AtendimentoTabBar } from '@/components/tenant/AtendimentoTabBar'
import { tenantPanelShellBodyClass, tenantPanelShellClass } from '@/lib/tenant/tenant-panel-styles'

type Props = {
  children: React.ReactNode
}

export function AtendimentoPageShell({ children }: Props) {
  return (
    <div className="w-full">
      <div className={tenantPanelShellClass}>
        <AtendimentoTabBar className="px-2 sm:px-3" />
        <div className={tenantPanelShellBodyClass}>{children}</div>
      </div>
    </div>
  )
}
