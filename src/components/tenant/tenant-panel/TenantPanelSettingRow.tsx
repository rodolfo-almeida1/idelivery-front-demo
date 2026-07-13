'use client'

import { cn } from '@/lib/utils'
import { tenantPanelSettingRowClass } from '@/lib/tenant/tenant-panel-styles'

type Props = {
  label: React.ReactNode
  description?: string
  control: React.ReactNode
  className?: string
}

export function TenantPanelSettingRow({ label, description, control, className }: Props) {
  return (
    <div className={cn(tenantPanelSettingRowClass, className)}>
      <div className="min-w-0 pr-2">
        <p className="text-sm font-medium text-gray-900 dark:text-white">{label}</p>
        {description ? <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{description}</p> : null}
      </div>
      {control}
    </div>
  )
}
