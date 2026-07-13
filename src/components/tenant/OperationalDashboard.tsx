'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ShoppingCart,
  ChefHat,
  CheckCircle2,
  Banknote,
  Unlock,
  Lock,
  Receipt,
  SquareStack,
  AlertTriangle,
  ChevronRight,
  Truck,
  UtensilsCrossed,
  ListOrdered,
} from 'lucide-react'
import { formatCurrency } from '@/lib/utils/format'
import type { OperationalDashboardData } from '@/lib/cash-register/operational-stats'
import { Button } from '@/components/ui/button'
import { DayClosingModal } from '@/components/tenant/DayClosingModal'
import { useState } from 'react'

interface OperationalDashboardProps {
  data: OperationalDashboardData
}

export function OperationalDashboard({ data }: OperationalDashboardProps) {
  const router = useRouter()
  const [dayClosingOpen, setDayClosingOpen] = useState(false)

  const todayTotal = data.todayRevenueDelivery + data.todayRevenuePresencial
  const urgentTotal = data.pendingOrders + data.preparingOrders + data.readyOrders

  return (
    <div className="space-y-6 mb-8">
      {/* Caixa — só com salão ativo */}
      {data.presencialEnabled && (
      <Link
        href="/caixa"
        className={`block relative overflow-hidden rounded-2xl shadow-md transition-transform hover:scale-[1.01] active:scale-[0.99] ${
          data.cashShiftOpen
            ? 'bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700'
            : 'bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600'
        }`}
      >
        <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full blur-2xl -translate-y-1/2 translate-x-1/4" />
        <div className="relative p-5 flex flex-wrap items-center justify-between gap-4 text-white">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-white/20 backdrop-blur-sm">
              {data.cashShiftOpen ? (
                <Unlock className="h-7 w-7" />
              ) : (
                <Lock className="h-7 w-7" />
              )}
            </div>
            <div>
              <p className="font-bold text-lg">
                {data.cashShiftOpen ? 'Caixa aberto' : 'Abrir caixa'}
              </p>
              <p className="text-sm text-white/85 mt-0.5">
                {data.cashShiftOpen && data.cashExpectedPreview !== null
                  ? `Gaveta: ${formatCurrency(data.cashExpectedPreview)}`
                  : 'Necessário para receber no salão'}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-sm font-semibold bg-white/20 px-4 py-2 rounded-xl backdrop-blur-sm">
            <Banknote className="h-4 w-4" />
            {data.cashShiftOpen ? 'Gerenciar' : 'Iniciar turno'}
            <ChevronRight className="h-4 w-4" />
          </span>
        </div>
      </Link>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <ActionCard
          href="/pdv"
          icon={ListOrdered}
          label="Pedidos ao vivo"
          value={String(urgentTotal)}
          accent="blue"
        />
        <ActionCard
          href="/orders"
          icon={ChefHat}
          label="Em preparo"
          value={String(data.preparingOrders)}
          accent="amber"
          onClick={() => router.push('/orders')}
        />
        <ActionCard
          href="/orders"
          icon={CheckCircle2}
          label="Prontos / saiu"
          value={String(data.readyOrders)}
          accent="emerald"
          onClick={() => router.push('/orders')}
        />
        <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Faturamento hoje</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white tabular-nums mt-1">
            {formatCurrency(todayTotal)}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {data.todayOrdersCount} pedidos
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Truck className="h-5 w-5 text-blue-500" />
            <div>
              <p className="text-xs text-gray-500">Delivery / retirada</p>
              <p className="font-bold tabular-nums">{formatCurrency(data.todayRevenueDelivery)}</p>
            </div>
          </div>
          <Link href="/orders" className="text-xs text-blue-600 hover:underline">
            Ver pedidos
          </Link>
        </div>
        <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <UtensilsCrossed className="h-5 w-5 text-violet-500" />
            <div>
              <p className="text-xs text-gray-500">Salão / balcão</p>
              <p className="font-bold tabular-nums">{formatCurrency(data.todayRevenuePresencial)}</p>
            </div>
          </div>
          {data.presencialEnabled ? (
            <Link href="/presencial/mesas" className="text-xs text-violet-600 hover:underline">
              Mesas
            </Link>
          ) : null}
        </div>
      </div>

      {data.presencialEnabled && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <Link
            href="/presencial/mesas"
            className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 hover:border-violet-300 dark:hover:border-violet-700 transition-colors group"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-gray-500 flex items-center gap-1">
                  <SquareStack className="h-3.5 w-3.5" />
                  Mesas
                </p>
                <p className="text-2xl font-bold mt-1 tabular-nums">
                  {data.mesasOcupadas}/{data.mesasTotal}
                </p>
                <p className="text-xs text-gray-500">ocupadas</p>
              </div>
              <ChevronRight className="h-5 w-5 text-gray-300 group-hover:text-violet-500" />
            </div>
          </Link>
          <Link
            href="/presencial/comandas"
            className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 hover:border-amber-300 transition-colors group"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-gray-500 flex items-center gap-1">
                  <Receipt className="h-3.5 w-3.5" />
                  Comandas abertas
                </p>
                <p className="text-2xl font-bold mt-1 tabular-nums">{data.openComandasCount}</p>
                <p className="text-xs text-amber-600 font-medium">
                  {formatCurrency(data.openComandasTotal)} em aberto
                </p>
              </div>
              <ChevronRight className="h-5 w-5 text-gray-300 group-hover:text-amber-500" />
            </div>
          </Link>
          <Link
            href="/pdv?tab=mesas&balcao=nova"
            className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 hover:border-violet-300 transition-colors group flex flex-col justify-center min-h-[88px]"
          >
            <p className="text-xs text-gray-500">Vender no balcão</p>
            <p className="text-sm font-semibold text-violet-600 dark:text-violet-400 mt-2 group-hover:underline">
              Abrir cardápio →
            </p>
          </Link>
        </div>
      )}

      <p className="text-center">
        <button
          type="button"
          onClick={() => setDayClosingOpen(true)}
          className="text-sm text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 underline-offset-2 hover:underline"
        >
          Fechamento do dia (relatório completo)
        </button>
      </p>

      {!data.presencialEnabled && urgentTotal > 0 && (
        <p className="text-sm text-gray-500">
          {urgentTotal} pedido(s) precisam de atenção na fila.
        </p>
      )}

      {data.longOpenComandas.length > 0 && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 p-4">
          <p className="text-sm font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-2 mb-2">
            <AlertTriangle className="h-4 w-4" />
            Comandas abertas há mais de 2 horas
          </p>
          <ul className="space-y-1 text-sm">
            {data.longOpenComandas.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/presencial/comandas/${c.id}`}
                  className="text-amber-800 dark:text-amber-300 hover:underline"
                >
                  {c.mesaName} — {formatCurrency(c.total)} · {c.minutesOpen} min
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <DayClosingModal open={dayClosingOpen} onClose={() => setDayClosingOpen(false)} />
    </div>
  )
}

function ActionCard({
  href,
  icon: Icon,
  label,
  value,
  accent,
  onClick,
}: {
  href: string
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: string
  accent: 'blue' | 'amber' | 'emerald'
  onClick?: () => void
}) {
  const colors = {
    blue: 'text-blue-600 dark:text-blue-400',
    amber: 'text-amber-600 dark:text-amber-400',
    emerald: 'text-emerald-600 dark:text-emerald-400',
  }
  return (
    <Link
      href={href}
      onClick={onClick}
      className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 hover:shadow-md transition-shadow"
    >
      <Icon className={`h-5 w-5 ${colors[accent]} mb-2`} />
      <p className="text-2xl font-bold text-gray-900 dark:text-white tabular-nums">{value}</p>
      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{label}</p>
    </Link>
  )
}
