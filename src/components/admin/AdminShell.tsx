'use client'

import React, { useState } from 'react'
import { AdminSidebar } from '@/components/admin/AdminSidebar'
import { AdminGlobalSearch } from '@/components/admin/AdminGlobalSearch'
import { AdminWithdrawalAlertSound } from '@/components/admin/AdminWithdrawalAlertSound'

type PendingBadges = {
  withdrawals?: number
  feedback?: number
  crm?: number
  affiliates?: number
}

export function AdminShell({
  children,
  pendingBadges,
}: {
  children: React.ReactNode
  pendingBadges?: PendingBadges
}) {
  const [isCollapsed, setIsCollapsed] = useState(false)

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex overflow-hidden text-slate-900 dark:text-slate-100">
      <AdminSidebar
        isCollapsed={isCollapsed}
        onToggleCollapse={() => setIsCollapsed(!isCollapsed)}
        pendingBadges={pendingBadges}
      />

      <main className={`flex-1 transition-all duration-300 min-w-0 ${isCollapsed ? 'lg:ml-16' : 'lg:ml-64'}`}>
        <div className="sticky top-0 z-40 flex flex-wrap items-center justify-end gap-3 border-b border-slate-200 bg-white/95 px-4 py-2.5 pt-16 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-950/95 lg:px-6 lg:pt-3">
          <AdminWithdrawalAlertSound initialPendingCount={pendingBadges?.withdrawals ?? 0} />
          <AdminGlobalSearch />
        </div>
        <div className="h-full overflow-y-auto p-4 md:p-8">
          <div className="max-w-7xl mx-auto">
            {children}
          </div>
        </div>
      </main>
    </div>
  )
}
