'use client'

import { cn } from '@/lib/utils'
import {
  tenantPanelSectionCardClass,
  tenantPanelSectionDescClass,
  tenantPanelSectionTitleClass,
} from '@/lib/tenant/tenant-panel-styles'

type Props = {
  title?: string
  description?: string
  children: React.ReactNode
  className?: string
}

export function TenantPanelSectionCard({ title, description, children, className }: Props) {
  return (
    <section className={cn(tenantPanelSectionCardClass, className)}>
      {(title || description) && (
        <header className="mb-5">
          {title ? <h3 className={tenantPanelSectionTitleClass}>{title}</h3> : null}
          {description ? <p className={tenantPanelSectionDescClass}>{description}</p> : null}
        </header>
      )}
      {children}
    </section>
  )
}
