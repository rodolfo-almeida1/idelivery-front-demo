'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { AdminAlertSound, ADMIN_WITHDRAWAL_SOUND_KEY } from '@/components/admin/AdminAlertSound'

const POLL_MS = 20_000

type Props = {
  initialPendingCount?: number
}

export function AdminWithdrawalAlertSound({ initialPendingCount = 0 }: Props) {
  const [pendingCount, setPendingCount] = useState(initialPendingCount)

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/pending-withdrawals', { credentials: 'include' })
      if (!res.ok) return
      const data = (await res.json()) as { count?: number }
      if (typeof data.count === 'number') {
        setPendingCount(data.count)
      }
    } catch {
      // ignora falha de rede no polling
    }
  }, [])

  useEffect(() => {
    void refresh()
    const id = window.setInterval(() => void refresh(), POLL_MS)
    return () => window.clearInterval(id)
  }, [refresh])

  return (
    <div className="flex items-center gap-2">
      <AdminAlertSound
        alertCount={pendingCount}
        storageKey={ADMIN_WITHDRAWAL_SOUND_KEY}
        activeLabel="Saques Ativo"
        mutedLabel="Saques Mudo"
        tone="withdrawal"
      />
      {pendingCount > 0 ? (
        <Link
          href="/admin/withdrawals"
          className="hidden sm:inline text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline"
        >
          {pendingCount} saque{pendingCount === 1 ? '' : 's'} pendente{pendingCount === 1 ? '' : 's'}
        </Link>
      ) : null}
    </div>
  )
}
