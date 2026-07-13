'use client'

import dynamic from 'next/dynamic'
import type { ComponentProps } from 'react'
import type { DashboardCharts } from '@/components/tenant/DashboardCharts'

const DashboardChartsDynamic = dynamic(
  () => import('@/components/tenant/DashboardCharts').then((m) => m.DashboardCharts),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-xl border border-gray-200 bg-white p-6 text-sm text-gray-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
        Carregando gráficos…
      </div>
    ),
  }
)

type Props = ComponentProps<typeof DashboardCharts>

export function DashboardChartsLazy(props: Props) {
  return <DashboardChartsDynamic {...props} />
}
