'use client'

import { useMemo, useState } from 'react'
import { Calendar } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

function formatRangeLabel(from: Date, to: Date) {
  const fmt = (d: Date) =>
    d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  return `${fmt(from)} - ${fmt(to)}`
}

export function useMarketingDateRange() {
  const [range, setRange] = useState(() => {
    const to = new Date()
    to.setHours(23, 59, 59, 999)
    const from = new Date(to)
    from.setDate(from.getDate() - 30)
    from.setHours(0, 0, 0, 0)
    return { from, to }
  })

  const setToday = () => {
    const from = new Date()
    from.setHours(0, 0, 0, 0)
    const to = new Date()
    to.setHours(23, 59, 59, 999)
    setRange({ from, to })
  }

  return { range, setRange, setToday }
}

export function MarketingDateRangeBar({
  range,
  onToday,
  className,
}: {
  range: { from: Date; to: Date }
  onToday: () => void
  className?: string
}) {
  const label = useMemo(() => formatRangeLabel(range.from, range.to), [range])

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300">
        <Calendar className="h-4 w-4 shrink-0 opacity-70" />
        <span className="max-w-[240px] truncate sm:max-w-none">{label}</span>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={onToday}>
        Hoje
      </Button>
    </div>
  )
}
