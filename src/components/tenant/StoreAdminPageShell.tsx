'use client'

import { StoreAdminTabBar } from '@/components/tenant/StoreAdminTabBar'
import { tenantPanelShellBodyClass, tenantPanelShellClass } from '@/lib/tenant/tenant-panel-styles'

type Props = {
  children: React.ReactNode
}

/** Cardápio de configurações da loja com abas no topo (estilo Brendi). */
export function StoreAdminPageShell({ children }: Props) {
  return (
    <div className="w-full">
      <div className={tenantPanelShellClass}>
        <StoreAdminTabBar className="px-2 sm:px-3" />
        <div className={tenantPanelShellBodyClass}>{children}</div>
      </div>
    </div>
  )
}
