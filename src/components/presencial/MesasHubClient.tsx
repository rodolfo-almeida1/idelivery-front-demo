'use client'

import { useRouter } from 'next/navigation'
import { LayoutGrid, List, CalendarDays } from 'lucide-react'
import { MesasListClient } from '@/components/presencial/MesasListClient'
import { MesaLayoutEditor } from '@/components/presencial/MesaLayoutEditor'
import { ReservasPanel } from '@/components/presencial/ReservasPanel'
import { cn } from '@/lib/utils'

type MesaRow = {
  id: string
  name: string
  zone?: string | null
  status: 'FREE' | 'OCCUPIED' | 'BILL_REQUESTED'
  order: number
  layoutX?: number | null
  layoutY?: number | null
}

type Tab = 'lista' | 'layout' | 'reservas'

type Props = {
  initialMesas: MesaRow[]
  tenantSlug: string
  initialTab?: string
}

export function MesasHubClient({ initialMesas, tenantSlug, initialTab }: Props) {
  const router = useRouter()
  const tab: Tab =
    initialTab === 'layout' || initialTab === 'reservas' ? initialTab : 'lista'

  const setTab = (next: Tab) => {
    const q = next === 'lista' ? '' : `?tab=${next}`
    router.replace(`/presencial/mesas${q}`, { scroll: false })
  }

  const tabs: { id: Tab; label: string; icon: typeof List }[] = [
    { id: 'lista', label: 'Lista', icon: List },
    { id: 'layout', label: 'Layout', icon: LayoutGrid },
    { id: 'reservas', label: 'Reservas', icon: CalendarDays },
  ]

  return (
    <div className="space-y-4">
      <div className="flex gap-2 p-1 rounded-xl bg-gray-100 dark:bg-gray-800/80 w-fit">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              'inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors',
              tab === id
                ? 'bg-white dark:bg-gray-900 text-violet-700 dark:text-violet-300 shadow-sm'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900'
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'lista' ? (
        <MesasListClient initialMesas={initialMesas} tenantSlug={tenantSlug} />
      ) : null}
      {tab === 'layout' ? (
        <MesaLayoutEditor
          mesas={initialMesas.map((m) => ({
            ...m,
            layoutX: m.layoutX ?? null,
            layoutY: m.layoutY ?? null,
          }))}
          onSaved={() => router.refresh()}
        />
      ) : null}
      {tab === 'reservas' ? (
        <ReservasPanel mesas={initialMesas.map((m) => ({ id: m.id, name: m.name, zone: m.zone }))} />
      ) : null}
    </div>
  )
}
