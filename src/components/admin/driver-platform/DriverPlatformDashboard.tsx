'use client'

import { useState } from 'react'
import { Bike, LayoutDashboard, MapPin, Package, BarChart2, Settings, ChevronRight, Map, DollarSign, Star } from 'lucide-react'
import { OverviewSection } from './OverviewSection'
import { PilotsSection } from './PilotsSection'
import { CitiesSection } from './CitiesSection'
import { DeliveriesSection } from './DeliveriesSection'
import { ReportsSection } from './ReportsSection'
import { SettingsSection } from './SettingsSection'
import { LiveMapSection } from './LiveMapSection'
import { FinancialSection } from './FinancialSection'
import { RatingsSection } from './RatingsSection'

type Tab = 'overview' | 'pilots' | 'map' | 'cities' | 'deliveries' | 'reports' | 'financial' | 'ratings' | 'settings'

const NAV: { id: Tab; label: string; icon: React.ReactNode; badge?: string }[] = [
  { id: 'overview', label: 'Visão Geral', icon: <LayoutDashboard className="h-4 w-4" /> },
  { id: 'pilots', label: 'Pilotos', icon: <Bike className="h-4 w-4" /> },
  { id: 'map', label: 'Mapa ao vivo', icon: <Map className="h-4 w-4" /> },
  { id: 'cities', label: 'Cidades', icon: <MapPin className="h-4 w-4" /> },
  { id: 'deliveries', label: 'Entregas', icon: <Package className="h-4 w-4" /> },
  { id: 'financial', label: 'Financeiro', icon: <DollarSign className="h-4 w-4" /> },
  { id: 'ratings', label: 'Avaliações', icon: <Star className="h-4 w-4" /> },
  { id: 'reports', label: 'Relatórios', icon: <BarChart2 className="h-4 w-4" /> },
  { id: 'settings', label: 'Configurações', icon: <Settings className="h-4 w-4" /> },
]

export function DriverPlatformDashboard({ standalone = false }: { standalone?: boolean }) {
  const [activeTab, setActiveTab] = useState<Tab>('overview')

  return (
    <div
      className={
        standalone
          ? 'flex min-h-[calc(100vh-3.5rem)]'
          : 'flex min-h-[calc(100vh-4rem)] -mx-4 md:-mx-8 -mt-4 md:-mt-8'
      }
    >
      {/* Sidebar */}
      <aside className="hidden lg:flex flex-col w-56 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex items-center gap-2.5 px-4 py-5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500">
            <Bike className="h-4 w-4 text-white" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-tight">Entregadores</p>
            <p className="text-[10px] text-slate-400 leading-tight">Plataforma</p>
          </div>
        </div>
        <nav className="flex-1 p-2 space-y-0.5">
          {NAV.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-all ${
                activeTab === item.id
                  ? 'bg-orange-50 text-orange-600 font-semibold dark:bg-orange-950/40 dark:text-orange-400'
                  : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              {item.icon}
              <span className="flex-1 text-left">{item.label}</span>
              {item.badge && (
                <span className="text-[10px] font-bold bg-orange-500 text-white rounded-full px-1.5 py-0.5 leading-none">
                  {item.badge}
                </span>
              )}
              {activeTab === item.id && <ChevronRight className="h-3 w-3 opacity-60" />}
            </button>
          ))}
        </nav>
      </aside>

      {/* Mobile top tabs */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="lg:hidden overflow-x-auto border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 scrollbar-hide">
          <div className="flex min-w-max">
            {NAV.map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-1.5 px-4 py-3 text-xs font-medium whitespace-nowrap border-b-2 transition-all ${
                  activeTab === item.id
                    ? 'border-orange-500 text-orange-600 dark:text-orange-400'
                    : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50 dark:bg-slate-950">
          {activeTab === 'overview' && <OverviewSection />}
          {activeTab === 'pilots' && <PilotsSection />}
          {activeTab === 'map' && <LiveMapSection />}
          {activeTab === 'cities' && <CitiesSection />}
          {activeTab === 'deliveries' && <DeliveriesSection />}
          {activeTab === 'financial' && <FinancialSection />}
          {activeTab === 'ratings' && <RatingsSection />}
          {activeTab === 'reports' && <ReportsSection />}
          {activeTab === 'settings' && <SettingsSection />}
        </div>
      </div>
    </div>
  )
}
