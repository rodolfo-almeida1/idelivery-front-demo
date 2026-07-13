'use client'

import { useState, useCallback } from 'react'
import { Map, Grid3x3, Settings2, CheckCircle, XCircle, AlertCircle } from 'lucide-react'
import { useTenantSettings } from '@/hooks/useTenantSettings'
import { useAutoGeocodeStoreLocation } from '@/hooks/useAutoGeocodeStoreLocation'
import { tenantPanelTabLinkClass } from '@/lib/tenant/tenant-panel-styles'
import DeliveryGeneralTab from './DeliveryGeneralTab'
import DeliveryNeighborhoodTab from './DeliveryNeighborhoodTab'
import DeliveryMapWorkspace from './DeliveryMapWorkspace'
import { useDeliveryMapCenter } from '@/hooks/useDeliveryMapCenter'
import { ErrorBoundary } from '@/components/shared/ErrorBoundary'

type Tab = 'geral' | 'mapa' | 'bairros'

const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: 'geral', label: 'Geral', icon: Settings2 },
  { id: 'mapa', label: 'Mapa e zonas', icon: Map },
  { id: 'bairros', label: 'Por Bairro', icon: Grid3x3 },
]

export default function DeliverySettingsClient() {
  const [activeTab, setActiveTab] = useState<Tab>('geral')
  const { settings, setSettings, loading } = useTenantSettings()

  const calcMode = settings?.deliveryCalculationMode ?? 'NEIGHBORHOOD'
  const needsMap =
    calcMode === 'RADIUS_STRAIGHT' ||
    calcMode === 'RADIUS_ROUTE' ||
    activeTab === 'mapa'

  const { geoLoading, geoError } = useAutoGeocodeStoreLocation({
    settings,
    setSettings,
    enabled: needsMap && !loading,
  })

  const {
    mapCenter,
    browserStatus,
    requestBrowserLocation,
  } = useDeliveryMapCenter({
    settings,
    setSettings,
    enabled: activeTab === 'mapa' && !loading,
  })

  const modeToTab: Record<string, Tab> = {
    NEIGHBORHOOD: 'bairros',
    RADIUS_STRAIGHT: 'mapa',
    RADIUS_ROUTE: 'mapa',
  }

  const renderModeChip = useCallback(() => {
    if (!settings) return null
    const mode = calcMode
    const labels: Record<string, { label: string; color: string }> = {
      NEIGHBORHOOD: { label: 'Por Bairro', color: 'bg-blue-50 text-blue-700 border-blue-200' },
      RADIUS_STRAIGHT: { label: 'Por Raio (linha reta)', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
      RADIUS_ROUTE: { label: 'Por Raio (rota real)', color: 'bg-violet-50 text-violet-700 border-violet-200' },
    }
    const info = labels[mode] ?? labels['NEIGHBORHOOD']
    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border ${info.color}`}>
        <span className="w-1.5 h-1.5 rounded-full bg-current" />
        Modo ativo: {info.label}
      </span>
    )
  }, [settings, calcMode])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-40">
        <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="space-y-0">
      {/* Header */}
      <div className="bg-white dark:bg-gray-900 rounded-t-2xl border border-gray-100 dark:border-gray-800 px-6 pt-5 pb-0">
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Entrega & Áreas</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
              Configure o frete, bairros, raios e zonas personalizadas
            </p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {renderModeChip()}
            {settings?.deliveryEnabled ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-green-50 text-green-700 border border-green-200">
                <CheckCircle className="w-3.5 h-3.5" />
                Entrega ativa
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-red-50 text-red-700 border border-red-200">
                <XCircle className="w-3.5 h-3.5" />
                Entrega desativada
              </span>
            )}
            {!process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
                <AlertCircle className="w-3.5 h-3.5" />
                Mapa não configurado
              </span>
            )}
          </div>
        </div>

        {/* Tabs */}
        <nav className="flex gap-1 -mb-px">
          {TABS.map((tab) => {
            const Icon = tab.icon
            const active = activeTab === tab.id
            const isActiveMode = modeToTab[calcMode] === tab.id && tab.id !== 'geral'
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={tenantPanelTabLinkClass(active)}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
                {isActiveMode && (
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500 ml-0.5" />
                )}
              </button>
            )
          })}
        </nav>
      </div>

      {geoLoading && (
        <div className="mx-6 mt-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200">
          Localizando endereço da loja no mapa…
        </div>
      )}
      {geoError && !geoLoading && (
        <div className="mx-6 mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
          {geoError}
        </div>
      )}

      {/* Tab content */}
      <div className="bg-white dark:bg-gray-900 rounded-b-2xl border border-t-0 border-gray-100 dark:border-gray-800">
        {activeTab === 'geral' && <DeliveryGeneralTab />}
        {activeTab === 'bairros' && <DeliveryNeighborhoodTab />}
        {activeTab === 'mapa' && settings && (
          <ErrorBoundary
            fallback={
              <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 p-8 text-center">
                <p className="text-base font-semibold text-gray-900 dark:text-white">
                  Não foi possível carregar Mapa e zonas
                </p>
                <p className="max-w-md text-sm text-gray-600 dark:text-gray-400">
                  Atualize a página (Ctrl+F5 ou Cmd+Shift+R). Se persistir, confira se a chave do Google Maps
                  está ativa no projeto.
                </p>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="mt-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Recarregar página
                </button>
              </div>
            }
          >
            <DeliveryMapWorkspace
              settings={settings}
              mapCenter={mapCenter}
              browserStatus={browserStatus}
              onRequestBrowserLocation={requestBrowserLocation}
              geoLoading={geoLoading}
            />
          </ErrorBoundary>
        )}
      </div>
    </div>
  )
}
