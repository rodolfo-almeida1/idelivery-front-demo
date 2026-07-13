'use client'

import Link from 'next/link'
import { Save, MapPin, Loader2, CheckCircle2 } from 'lucide-react'
import { useTenantSettings } from '@/hooks/useTenantSettings'
import { useAutoGeocodeStoreLocation } from '@/hooks/useAutoGeocodeStoreLocation'
import { buildStoreAddress, hasStoreCoordinates } from '@/lib/delivery/geocode-address'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { TenantPanelSectionCard } from '@/components/tenant/tenant-panel/TenantPanelSectionCard'
import { TenantPanelSettingRow } from '@/components/tenant/tenant-panel/TenantPanelSettingRow'
import { StoreFormSwitch } from '@/components/tenant/store-admin/StoreFormSwitch'
import { tenantPanelAccent, tenantPanelInputClass } from '@/lib/tenant/tenant-panel-styles'

type CalcMode = 'NEIGHBORHOOD' | 'RADIUS_STRAIGHT' | 'RADIUS_ROUTE'

const CALC_MODES: { value: CalcMode; label: string; description: string; needsMap: boolean }[] = [
  {
    value: 'NEIGHBORHOOD',
    label: 'Por Bairro',
    description: 'O cliente informa o bairro e o sistema busca a zona correspondente.',
    needsMap: false,
  },
  {
    value: 'RADIUS_STRAIGHT',
    label: 'Por Raio — Linha Reta',
    description: 'Frete calculado pela distância em linha reta entre a loja e o cliente.',
    needsMap: true,
  },
  {
    value: 'RADIUS_ROUTE',
    label: 'Por Raio — Rota Real',
    description: 'Frete calculado pela distância real de deslocamento até o cliente.',
    needsMap: true,
  },
]

export default function DeliveryGeneralTab() {
  const { settings, setSettings, saving, saveSettings } = useTenantSettings()
  const calcMode = (settings?.deliveryCalculationMode ?? 'NEIGHBORHOOD') as CalcMode
  const needsCoords = calcMode !== 'NEIGHBORHOOD'
  const { geoLoading, geoError, refreshGeocode } = useAutoGeocodeStoreLocation({
    settings,
    setSettings,
    enabled: needsCoords,
  })

  if (!settings) return null

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    await saveSettings(settings)
  }

  const storeAddress = buildStoreAddress(settings)
  const hasCoords = hasStoreCoordinates(settings)

  return (
    <form onSubmit={handleSave} className="p-6 space-y-6">

      {/* Ativar/desativar */}
      <TenantPanelSectionCard title="Modos de atendimento">
        <div className="space-y-2">
          <TenantPanelSettingRow
            label="Entrega habilitada"
            description="Clientes podem pedir entrega no cardápio"
            control={
              <StoreFormSwitch
                id="delivery-enabled"
                aria-label="Entrega habilitada"
                checked={settings.deliveryEnabled}
                onChange={(v) => setSettings({ ...settings, deliveryEnabled: v })}
              />
            }
          />
          <TenantPanelSettingRow
            label="Retirada no balcão"
            description="Clientes podem optar por retirar o pedido"
            control={
              <StoreFormSwitch
                id="pickup-enabled"
                aria-label="Retirada no balcão"
                checked={settings.pickupEnabled}
                onChange={(v) => setSettings({ ...settings, pickupEnabled: v })}
              />
            }
          />
        </div>
      </TenantPanelSectionCard>

      {/* Tempos e valores */}
      <TenantPanelSectionCard title="Valores e prazos">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Label className="text-sm font-medium text-gray-700 dark:text-gray-300">Valor mínimo do pedido (R$)</Label>
            <Input
              type="number"
              step="0.01"
              min="0"
              className={`mt-1.5 ${tenantPanelInputClass}`}
              placeholder="0,00"
              value={settings.minOrderValue ?? ''}
              onChange={(e) => setSettings({ ...settings, minOrderValue: e.target.value ? parseFloat(e.target.value) : null })}
            />
          </div>
          <div>
            <Label className="text-sm font-medium text-gray-700 dark:text-gray-300">Entrega grátis a partir de (R$)</Label>
            <Input
              type="number"
              step="0.01"
              min="0"
              className={`mt-1.5 ${tenantPanelInputClass}`}
              placeholder="Ex.: 49,00 — vazio = desativado"
              value={settings.freeDeliveryMinOrderValue ?? ''}
              onChange={(e) =>
                setSettings({ ...settings, freeDeliveryMinOrderValue: e.target.value ? parseFloat(e.target.value) : null })
              }
            />
          </div>
          <div>
            <Label className="text-sm font-medium text-gray-700 dark:text-gray-300">Tempo padrão de entrega (min)</Label>
            <Input
              type="number"
              min="1"
              max="300"
              className={`mt-1.5 ${tenantPanelInputClass}`}
              placeholder="40"
              value={settings.defaultEstimatedDeliveryMinutes ?? ''}
              onChange={(e) =>
                setSettings({ ...settings, defaultEstimatedDeliveryMinutes: e.target.value ? parseInt(e.target.value) : null })
              }
            />
          </div>
          <div>
            <Label className="text-sm font-medium text-gray-700 dark:text-gray-300">Tempo padrão de retirada (min)</Label>
            <Input
              type="number"
              min="1"
              max="300"
              className={`mt-1.5 ${tenantPanelInputClass}`}
              placeholder="25"
              value={settings.defaultEstimatedPickupMinutes ?? ''}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  defaultEstimatedPickupMinutes: e.target.value ? parseInt(e.target.value) : null,
                })
              }
            />
          </div>
        </div>
      </TenantPanelSectionCard>

      {/* Modo de cálculo */}
      <TenantPanelSectionCard title="Modo de cálculo do frete">
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
          Escolha como o sistema calculará qual taxa de entrega aplicar ao pedido do cliente.
        </p>
        <div className="grid grid-cols-1 gap-3">
          {CALC_MODES.map((mode) => {
            const active = calcMode === mode.value
            return (
              <label
                key={mode.value}
                className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-all ${
                  active
                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 dark:border-blue-400'
                    : 'border-gray-200 dark:border-gray-700 hover:border-blue-300 dark:hover:border-blue-600'
                }`}
              >
                <input
                  type="radio"
                  name="calcMode"
                  value={mode.value}
                  checked={active}
                  onChange={() => setSettings({ ...settings, deliveryCalculationMode: mode.value })}
                  className="mt-0.5 accent-blue-600"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm text-gray-900 dark:text-white">{mode.label}</span>
                    {mode.needsMap && (
                      <span className="text-xs px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                        requer mapa
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{mode.description}</p>
                </div>
              </label>
            )
          })}
        </div>
      </TenantPanelSectionCard>

      {/* Coordenadas da loja (quando modo raio) */}
      {needsCoords && (
        <TenantPanelSectionCard title="Localização da loja">
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">
            O sistema usa o endereço de{' '}
            <Link href="/perfil" className="font-medium text-blue-600 hover:underline dark:text-blue-400">
              Dados da loja
            </Link>{' '}
            e localiza automaticamente no mapa — não é preciso informar latitude e longitude.
          </p>
          {storeAddress ? (
            <p className="text-xs text-gray-600 dark:text-gray-400 mb-3 rounded-lg bg-gray-50 dark:bg-gray-800/60 px-3 py-2">
              <MapPin className="inline w-3.5 h-3.5 mr-1 -mt-0.5" />
              {storeAddress}
            </p>
          ) : (
            <p className="text-xs text-amber-700 dark:text-amber-300 mb-3">
              Cadastre rua, cidade e estado em Dados da loja para habilitar o mapa.
            </p>
          )}
          {hasCoords && (
            <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400 mb-3">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Localização detectada ({settings.storeLatitude?.toFixed(5)}, {settings.storeLongitude?.toFixed(5)})
            </p>
          )}
          {geoError && <p className="text-xs text-amber-700 dark:text-amber-300 mb-3">{geoError}</p>}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-2"
            onClick={() => void refreshGeocode()}
            disabled={geoLoading || !storeAddress}
          >
            {geoLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <MapPin className="w-4 h-4" />}
            {geoLoading ? 'Localizando...' : 'Atualizar localização no mapa'}
          </Button>
        </TenantPanelSectionCard>
      )}

      {/* Opções extras */}
      <TenantPanelSectionCard title="Opções extras">
        <div className="space-y-2">
          <TenantPanelSettingRow
            label="Fazemos entrega em zona rural"
            description="Exibido ao cliente no checkout"
            control={
              <StoreFormSwitch
                id="delivery-rural"
                aria-label="Entrega em zona rural"
                checked={settings.deliveryRuralEnabled ?? false}
                onChange={(v) => setSettings({ ...settings, deliveryRuralEnabled: v })}
              />
            }
          />
          <TenantPanelSettingRow
            label="Exigir comprovante do entregador"
            description="Entregador deve enviar foto/assinatura ao concluir"
            control={
              <StoreFormSwitch
                id="driver-proof"
                aria-label="Exigir comprovante do entregador"
                checked={settings.driverProofRequired ?? false}
                onChange={(v) => setSettings({ ...settings, driverProofRequired: v })}
              />
            }
          />
          <TenantPanelSettingRow
            label="Rede de entregadores (pool)"
            description="Permite que pilotos do app aceitem corridas desta loja (estilo iFood)"
            control={
              <StoreFormSwitch
                id="driver-pool"
                aria-label="Rede de entregadores"
                checked={settings.driverPoolEnabled ?? false}
                onChange={(v) => setSettings({ ...settings, driverPoolEnabled: v })}
              />
            }
          />
          <TenantPanelSettingRow
            label="Mapa e GPS no checkout"
            description="Cliente pode usar localização e marcar o ponto no mapa ao informar o endereço"
            control={
              <StoreFormSwitch
                id="checkout-address-map"
                aria-label="Mapa e GPS no checkout"
                checked={settings.checkoutAddressMapEnabled !== false}
                onChange={(v) => setSettings({ ...settings, checkoutAddressMapEnabled: v })}
              />
            }
          />
          <TenantPanelSettingRow
            label="Verificar endereço do cliente"
            description="Avisa no painel se o bairro informado não bater com o endereço geocodificado"
            control={
              <StoreFormSwitch
                id="verify-address"
                aria-label="Verificar endereço do cliente"
                checked={settings.deliveryVerifyAddress ?? false}
                onChange={(v) => setSettings({ ...settings, deliveryVerifyAddress: v })}
              />
            }
          />
        </div>
      </TenantPanelSectionCard>

      <div className="flex justify-end">
        <Button type="submit" disabled={saving} className={tenantPanelAccent.btnPrimary}>
          {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
          {saving ? 'Salvando...' : 'Salvar configurações'}
        </Button>
      </div>
    </form>
  )
}
