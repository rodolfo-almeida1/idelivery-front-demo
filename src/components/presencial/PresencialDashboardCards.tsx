'use client'

import Link from 'next/link'
import {
  LayoutGrid,
  Receipt,
  Calculator,
  SquareStack,
  CircleDollarSign,
  ChevronRight,
  Banknote,
} from 'lucide-react'
import { formatCurrency } from '@/lib/utils/format'

interface PresencialDashboardCardsProps {
  totalMesas: number
  mesasLivres: number
  mesasOcupadas: number
  comandasAbertas: number
  comandasFechadasHoje: number
  faturamentoHoje: number
}

const cardDelay = (i: number) => ({ animationDelay: `${i * 80}ms` })

export function PresencialDashboardCards({
  totalMesas,
  mesasLivres,
  mesasOcupadas,
  comandasAbertas,
  comandasFechadasHoje,
  faturamentoHoje,
}: PresencialDashboardCardsProps) {
  return (
    <div className="space-y-6">
      {/* Cards de números */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/presencial/mesas"
          className="presencial-card rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-6 shadow-sm hover:shadow-md hover:border-blue-200 dark:hover:border-blue-800 transition-all duration-300 opacity-0"
          style={cardDelay(0)}
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
                Mesas
              </p>
              <p className="mt-2 text-3xl font-bold text-gray-900 dark:text-white tabular-nums">
                {totalMesas}
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {mesasLivres} livres · {mesasOcupadas} ocupadas
              </p>
            </div>
            <div className="rounded-xl bg-blue-100 dark:bg-blue-900/30 p-3">
              <SquareStack className="h-6 w-6 text-blue-600 dark:text-blue-400" />
            </div>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-blue-600 dark:text-blue-400">
            Gerenciar <ChevronRight className="h-4 w-4" />
          </span>
        </Link>

        <div
          className="presencial-card rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-6 shadow-sm opacity-0"
          style={cardDelay(1)}
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
                Comandas abertas
              </p>
              <p className="mt-2 text-3xl font-bold text-gray-900 dark:text-white tabular-nums">
                {comandasAbertas}
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Em uso no momento
              </p>
            </div>
            <div className="rounded-xl bg-amber-100 dark:bg-amber-900/30 p-3">
              <Receipt className="h-6 w-6 text-amber-600 dark:text-amber-400" />
            </div>
          </div>
          <Link
            href="/presencial/comandas"
            className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
          >
            Ver comandas <ChevronRight className="h-4 w-4" />
          </Link>
        </div>

        <div
          className="presencial-card rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-6 shadow-sm opacity-0"
          style={cardDelay(2)}
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
                Fechadas hoje
              </p>
              <p className="mt-2 text-3xl font-bold text-gray-900 dark:text-white tabular-nums">
                {comandasFechadasHoje}
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Comandas encerradas
              </p>
            </div>
            <div className="rounded-xl bg-green-100 dark:bg-green-900/30 p-3">
              <LayoutGrid className="h-6 w-6 text-green-600 dark:text-green-400" />
            </div>
          </div>
        </div>

        <div
          className="presencial-card rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-6 shadow-sm opacity-0"
          style={cardDelay(3)}
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
                Faturamento hoje
              </p>
              <p className="mt-2 text-2xl font-bold text-gray-900 dark:text-white tabular-nums">
                {formatCurrency(faturamentoHoje)}
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Presencial
              </p>
            </div>
            <div className="rounded-xl bg-emerald-100 dark:bg-emerald-900/30 p-3">
              <CircleDollarSign className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
            </div>
          </div>
        </div>
      </div>

      {/* Ações rápidas */}
      <div
        className="presencial-card grid gap-4 sm:grid-cols-2 lg:grid-cols-3 opacity-0"
        style={cardDelay(4)}
      >
        <Link
          href="/pdv?tab=mesas&balcao=nova"
          className="group flex items-center gap-4 rounded-2xl border-2 border-dashed border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 p-6 hover:border-blue-400 dark:hover:border-blue-600 hover:bg-blue-50/50 dark:hover:bg-blue-900/10 transition-all duration-300"
        >
          <div className="rounded-xl bg-blue-500 p-4 text-white shadow-lg group-hover:scale-105 transition-transform">
            <Calculator className="h-8 w-8" />
          </div>
          <div className="flex-1">
            <h3 className="font-semibold text-gray-900 dark:text-white">
              Abrir PDV
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Cardápio e carrinho para venda no balcão ou mesa
            </p>
          </div>
          <ChevronRight className="h-5 w-5 text-gray-400 group-hover:text-blue-500 group-hover:translate-x-1 transition-all" />
        </Link>

        <Link
          href="/presencial/comandas"
          className="group flex items-center gap-4 rounded-2xl border-2 border-dashed border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 p-6 hover:border-amber-400 dark:hover:border-amber-600 hover:bg-amber-50/50 dark:hover:bg-amber-900/10 transition-all duration-300"
        >
          <div className="rounded-xl bg-amber-500 p-4 text-white shadow-lg group-hover:scale-105 transition-transform">
            <Receipt className="h-8 w-8" />
          </div>
          <div className="flex-1">
            <h3 className="font-semibold text-gray-900 dark:text-white">
              Comandas
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Ver e gerenciar comandas abertas
            </p>
          </div>
          <ChevronRight className="h-5 w-5 text-gray-400 group-hover:text-amber-500 group-hover:translate-x-1 transition-all" />
        </Link>

        <Link
          href="/caixa"
          className="group flex items-center gap-4 rounded-2xl border-2 border-dashed border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 p-6 hover:border-emerald-400 dark:hover:border-emerald-600 hover:bg-emerald-50/50 dark:hover:bg-emerald-900/10 transition-all duration-300"
        >
          <div className="rounded-xl bg-emerald-600 p-4 text-white shadow-lg group-hover:scale-105 transition-transform">
            <Banknote className="h-8 w-8" />
          </div>
          <div className="flex-1">
            <h3 className="font-semibold text-gray-900 dark:text-white">Caixa</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Abrir turno, sangria e fechamento
            </p>
          </div>
          <ChevronRight className="h-5 w-5 text-gray-400 group-hover:text-emerald-500 group-hover:translate-x-1 transition-all" />
        </Link>

        <Link
          href="/presencial/mesas"
          className="group flex items-center gap-4 rounded-2xl border-2 border-dashed border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 p-6 hover:border-green-400 dark:hover:border-green-600 hover:bg-green-50/50 dark:hover:bg-green-900/10 transition-all duration-300"
        >
          <div className="rounded-xl bg-green-500 p-4 text-white shadow-lg group-hover:scale-105 transition-transform">
            <SquareStack className="h-8 w-8" />
          </div>
          <div className="flex-1">
            <h3 className="font-semibold text-gray-900 dark:text-white">
              Mesas
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Cadastrar e organizar mesas
            </p>
          </div>
          <ChevronRight className="h-5 w-5 text-gray-400 group-hover:text-green-500 group-hover:translate-x-1 transition-all" />
        </Link>
      </div>
    </div>
  )
}
