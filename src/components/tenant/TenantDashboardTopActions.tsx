'use client'

import { useLayoutEffect, useState, type ReactNode } from 'react'
import { CashReportButton, type CashReportSummary } from '@/components/tenant/CashReportButton'
import { OrderAlertSound } from '@/components/tenant/OrderAlertSound'
import { TenantNotificationBell } from '@/components/tenant/TenantNotificationBell'
import { useTenantPanelAnnouncements } from '@/contexts/TenantPanelContext'

function useIsLgScreen() {
  const [isLg, setIsLg] = useState(false)

  useLayoutEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const apply = () => setIsLg(mq.matches)
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [])

  return isLg
}

export function TenantDashboardTopActions({
  children,
  cashReportData,
  pendingSoundCount,
  tenantId,
}: {
  children: ReactNode
  cashReportData: CashReportSummary
  pendingSoundCount: number
  /** Opcional: necessário para lembrete após 3 min em análise */
  tenantId?: string
}) {
  const announcements = useTenantPanelAnnouncements()
  const isLg = useIsLgScreen()

  const tools = (
    <div className="pointer-events-auto flex shrink-0 items-center gap-2">
      <CashReportButton variant="icon" data={cashReportData} />
      <OrderAlertSound variant="icon" count={pendingSoundCount} tenantId={tenantId} />
      <TenantNotificationBell announcements={announcements} layout="inline" />
    </div>
  )

  /* Desktop (lg+): barra fixa como antes — não mexer no posicionamento aqui */
  if (isLg) {
    return (
      <>
        <div className="pointer-events-none fixed top-4 right-5 z-[80] flex items-center gap-2">
          {tools}
        </div>
        <div className="mb-4 md:mb-6 mobile-title-padding">{children}</div>
      </>
    )
  }

  /* Mobile / tablet (viewport menor que lg): ícones no fluxo da página, à direita do título — não sobrepõem os cards */
  return (
    <div className="mb-4 md:mb-6 mobile-title-padding flex flex-row items-start justify-between gap-3 pr-1 sm:pr-2">
      <div className="min-w-0 flex-1">{children}</div>
      {tools}
    </div>
  )
}
