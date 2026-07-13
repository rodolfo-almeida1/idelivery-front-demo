'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import {
  Plus,
  Trash2,
  Loader2,
  Save,
  PenLine,
  Minus,
  MapPin,
  Navigation,
  Ban,
  Layers,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/hooks/useToast'
import type { TenantSettings } from '@/types/tenant-settings'
import type { MapCenterState } from '@/hooks/useDeliveryMapCenter'
import { tenantPanelAccent, tenantPanelInputClass, tenantPanelTabLinkClass } from '@/lib/tenant/tenant-panel-styles'
import { cn } from '@/lib/utils'
import { ErrorBoundary } from '@/components/shared/ErrorBoundary'
import GoogleMapDelivery from './GoogleMapDelivery'

interface LatLng {
  lat: number
  lng: number
}

interface ZoneRow {
  id: string
  name: string
  type: string
  deliveryFee: number
  minOrderValue: number | null
  estimatedTime: number | null
  isActive: boolean
  centerLatitude: number | null
  centerLongitude: number | null
  radiusKm: number | null
  neighborhoods: string[]
}

type MapSection = 'raios' | 'com_entrega' | 'sem_entrega'

type Props = {
  settings: TenantSettings
  mapCenter: MapCenterState
  browserStatus: string
  onRequestBrowserLocation: () => void
  geoLoading?: boolean
}

function parsePolygon(zone: ZoneRow): LatLng[] {
  return zone.neighborhoods
    .map((s) => {
      const [lat, lng] = s.split(',').map(Number)
      return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null
    })
    .filter(Boolean) as LatLng[]
}

const emptyPolyForm = () => ({ name: '', deliveryFee: '', minOrderValue: '', estimatedTime: '' })

export default function DeliveryMapWorkspace({
  settings,
  mapCenter,
  browserStatus,
  onRequestBrowserLocation,
  geoLoading,
}: Props) {
  const calcMode = settings.deliveryCalculationMode ?? 'NEIGHBORHOOD'
  const [section, setSection] = useState<MapSection>('raios')
  const [zones, setZones] = useState<ZoneRow[]>([])
  const [loading, setLoading] = useState(true)
  const [drawing, setDrawing] = useState<'polygon' | 'exclusion' | null>(null)
  const [pendingPolygon, setPendingPolygon] = useState<LatLng[] | null>(null)
  const [pendingExclusion, setPendingExclusion] = useState<LatLng[] | null>(null)
  const [polyForm, setPolyForm] = useState(emptyPolyForm())
  const [exclForm, setExclForm] = useState({ name: '' })
  const [creating, setCreating] = useState(false)
  const [savingRadii, setSavingRadii] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const [rings, setRings] = useState<
    Array<{
      id: string
      radiusKm: number
      deliveryFee: number
      estimatedTime: number
      minOrderValue: number
    }>
  >([])

  const loadZones = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/delivery-areas')
      const data = await res.json()
      const list: ZoneRow[] = data.areas ?? []
      setZones(list)
      const radiusZones = list
        .filter((z) => z.type === 'RADIUS' && z.radiusKm != null)
        .sort((a, b) => (a.radiusKm ?? 0) - (b.radiusKm ?? 0))
      setRings(
        radiusZones.map((z) => ({
          id: z.id,
          radiusKm: z.radiusKm!,
          deliveryFee: Number(z.deliveryFee) || 0,
          estimatedTime: z.estimatedTime ?? 30,
          minOrderValue: z.minOrderValue ?? 0,
        }))
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadZones()
  }, [loadZones])

  const radiusCircles = useMemo(() => {
    if (!mapCenter) return []
    return rings.map((r, i) => ({
      id: r.id || `ring-${i}`,
      center: mapCenter,
      radiusKm: r.radiusKm,
      label: `${r.radiusKm} km`,
      color: '#10B981',
    }))
  }, [rings, mapCenter])

  const deliveryPolygons = useMemo(
    () =>
      zones
        .filter((z) => z.type === 'CUSTOM')
        .map((z, i) => ({
          id: z.id,
          points: parsePolygon(z),
          label: z.name,
          color: '#8B5CF6',
        }))
        .filter((p) => p.points.length >= 3),
    [zones]
  )

  const exclusionPolygons = useMemo(
    () =>
      zones
        .filter((z) => z.type === 'EXCLUSION')
        .map((z) => ({
          id: z.id,
          points: parsePolygon(z),
          label: z.name,
          color: '#EF4444',
        }))
        .filter((p) => p.points.length >= 3),
    [zones]
  )

  const pendingDeliveryPoly =
    pendingPolygon && pendingPolygon.length >= 3
      ? [{ id: '__pending_delivery__', points: pendingPolygon, label: 'Nova área', color: '#A78BFA' }]
      : []

  const pendingExclPoly =
    pendingExclusion && pendingExclusion.length >= 3
      ? [{ id: '__pending_excl__', points: pendingExclusion, label: 'Sem entrega', color: '#F87171' }]
      : []

  const allPolygons = [...deliveryPolygons, ...exclusionPolygons, ...pendingDeliveryPoly, ...pendingExclPoly]

  const addRing = () => {
    const maxKm = rings.length > 0 ? Math.max(...rings.map((r) => r.radiusKm)) : 0
    const nextKm = rings.length === 0 ? 2 : Math.round((maxKm + 2) * 100) / 100
    setRings((prev) => [
      ...prev,
      {
        id: `new-${Date.now()}`,
        radiusKm: nextKm,
        deliveryFee: prev.length > 0 ? prev[prev.length - 1].deliveryFee : 5,
        estimatedTime: prev.length > 0 ? prev[prev.length - 1].estimatedTime : 30,
        minOrderValue: 0,
      },
    ])
  }

  const saveRadii = async () => {
    if (!mapCenter) {
      toast({ title: 'Aguarde a localização da loja no mapa', variant: 'destructive' })
      return
    }
    setSavingRadii(true)
    try {
      const res = await fetch('/api/delivery-areas/sync-radii', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rings: rings.map((r) => ({
            id: r.id.startsWith('new-') ? undefined : r.id,
            radiusKm: r.radiusKm,
            deliveryFee: r.deliveryFee,
            estimatedTime: r.estimatedTime,
            minOrderValue: r.minOrderValue || null,
            name: `Raio ${r.radiusKm} km`,
          })),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar')
      toast({ title: 'Raios de entrega salvos' })
      await loadZones()
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    } finally {
      setSavingRadii(false)
    }
  }

  const createPolygonZone = async (type: 'CUSTOM' | 'EXCLUSION') => {
    const points = type === 'CUSTOM' ? pendingPolygon : pendingExclusion
    if (!points || points.length < 3) return
    setCreating(true)
    try {
      const res = await fetch('/api/delivery-areas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          name:
            (type === 'CUSTOM' ? polyForm.name : exclForm.name) ||
            (type === 'EXCLUSION' ? 'Sem entrega' : 'Área personalizada'),
          deliveryFee: type === 'CUSTOM' ? polyForm.deliveryFee : 0,
          minOrderValue: type === 'CUSTOM' ? polyForm.minOrderValue || null : null,
          estimatedTime: type === 'CUSTOM' ? polyForm.estimatedTime || null : null,
          neighborhoods: points.map((p) => `${p.lat},${p.lng}`),
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Erro')
      }
      if (type === 'CUSTOM') {
        setPendingPolygon(null)
        setPolyForm(emptyPolyForm())
      } else {
        setPendingExclusion(null)
        setExclForm({ name: '' })
      }
      setDrawing(null)
      toast({ title: type === 'EXCLUSION' ? 'Região sem entrega criada' : 'Área criada' })
      await loadZones()
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    } finally {
      setCreating(false)
    }
  }

  const deleteZone = async (id: string) => {
    if (!confirm('Excluir esta zona?')) return
    setDeletingId(id)
    try {
      await fetch(`/api/delivery-areas/${id}`, { method: 'DELETE' })
      await loadZones()
    } finally {
      setDeletingId(null)
    }
  }

  const mapBlock = (
    <div className="space-y-2">
      {(calcMode === 'RADIUS_ROUTE' || calcMode === 'RADIUS_STRAIGHT') && (
        <p className="text-xs text-gray-500 dark:text-gray-400 rounded-lg bg-gray-50 dark:bg-gray-800/60 px-3 py-2">
          {calcMode === 'RADIUS_ROUTE'
            ? 'Modo ativo: distância por rota real (Google). Os círculos no mapa são referência da cobertura.'
            : 'Modo ativo: distância em linha reta. Os círculos indicam até onde você entrega.'}
        </p>
      )}
      {!mapCenter && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-100">
          {browserStatus === 'loading' || geoLoading ? (
            <span className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Obtendo sua localização para centralizar o mapa…
            </span>
          ) : browserStatus === 'denied' ? (
            <>
              Permita o acesso à localização no navegador ou cadastre o endereço em Dados da loja.{' '}
              <button type="button" className="font-semibold underline" onClick={onRequestBrowserLocation}>
                Tentar novamente
              </button>
            </>
          ) : (
            <>
              Para desenhar zonas no lugar certo, usamos a localização do seu dispositivo.{' '}
              <button type="button" className="font-semibold underline" onClick={onRequestBrowserLocation}>
                Usar minha localização
              </button>
            </>
          )}
        </div>
      )}
      <ErrorBoundary
        fallback={
          <div className="flex h-[min(52vh,480px)] flex-col items-center justify-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 text-center dark:border-amber-800 dark:bg-amber-950/30">
            <p className="text-sm font-medium text-amber-900 dark:text-amber-100">
              Não foi possível abrir o mapa agora.
            </p>
            <p className="text-xs text-amber-800 dark:text-amber-200">
              Atualize a página (Ctrl+F5) ou tente de novo em instantes.
            </p>
          </div>
        }
      >
        <GoogleMapDelivery
          center={mapCenter ?? undefined}
          zoom={mapCenter ? 14 : 12}
          height="480px"
          circles={radiusCircles}
          polygons={allPolygons}
          drawingMode={drawing === 'polygon' || drawing === 'exclusion' ? 'polygon' : null}
          onPolygonDrawn={(points) => {
            if (drawing === 'exclusion') setPendingExclusion(points)
            else setPendingPolygon(points)
            setDrawing(null)
          }}
          storeMarker={mapCenter}
        />
      </ErrorBoundary>
      {drawing && (
        <p className="text-center text-sm text-blue-600 dark:text-blue-400 animate-pulse">
          Clique nos vértices do polígono e feche a forma no mapa
        </p>
      )}
    </div>
  )

  return (
    <div className="p-4 sm:p-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="font-medium text-gray-900 dark:text-white">Mapa e zonas de entrega</h3>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            Raios a partir da loja, áreas com taxa e regiões bloqueadas.
          </p>
        </div>
        <nav className="flex flex-wrap gap-1">
          {(
            [
              { id: 'raios' as const, label: 'Raios', icon: Navigation },
              { id: 'com_entrega' as const, label: 'Com entrega', icon: Layers },
              { id: 'sem_entrega' as const, label: 'Sem entrega', icon: Ban },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSection(id)
                setDrawing(null)
              }}
              className={cn(tenantPanelTabLinkClass(section === id), 'text-xs sm:text-sm')}
            >
              <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              {label}
            </button>
          ))}
        </nav>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_minmax(300px,380px)]">
        <div className="min-w-0">{mapBlock}</div>

        <div className="space-y-4">
          {section === 'raios' && (
            <>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" onClick={addRing} disabled={!mapCenter}>
                  <Plus className="mr-1 h-4 w-4" />
                  Novo raio
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className={tenantPanelAccent.btnPrimary}
                  disabled={savingRadii || rings.length === 0 || !mapCenter}
                  onClick={() => void saveRadii()}
                >
                  {savingRadii ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Save className="mr-1 h-4 w-4" />}
                  Salvar raios
                </Button>
              </div>
              {loading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
                </div>
              ) : rings.length === 0 ? (
                <p className="text-sm text-gray-500">Nenhum raio. Adicione faixas de distância e preço.</p>
              ) : (
                <ul className="space-y-3">
                  {rings.map((ring, idx) => (
                    <li
                      key={ring.id}
                      className="rounded-xl border border-gray-200 dark:border-gray-700 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-gray-900 dark:text-white">
                          Até {ring.radiusKm} km
                        </span>
                        <button
                          type="button"
                          className="text-red-500 hover:text-red-700"
                          onClick={() => setRings((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-gray-500">Raio (km)</span>
                          <div className="mt-1 flex items-center gap-1">
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              className="h-7 w-7"
                              onClick={() =>
                                setRings((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? { ...r, radiusKm: Math.max(0.5, Math.round((r.radiusKm - 0.5) * 100) / 100) }
                                      : r
                                  )
                                )
                              }
                            >
                              <Minus className="h-3 w-3" />
                            </Button>
                            <Input
                              type="number"
                              step="0.1"
                              className={`h-7 text-center ${tenantPanelInputClass}`}
                              value={ring.radiusKm}
                              onChange={(e) => {
                                const v = parseFloat(e.target.value)
                                setRings((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, radiusKm: v || 0.5 } : r))
                                )
                              }}
                            />
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              className="h-7 w-7"
                              onClick={() =>
                                setRings((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? { ...r, radiusKm: Math.round((r.radiusKm + 0.5) * 100) / 100 }
                                      : r
                                  )
                                )
                              }
                            >
                              <Plus className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                        <div>
                          <span className="text-gray-500">Tempo (min)</span>
                          <div className="mt-1 flex items-center gap-1">
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              className="h-7 w-7"
                              onClick={() =>
                                setRings((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, estimatedTime: Math.max(5, r.estimatedTime - 1) } : r
                                  )
                                )
                              }
                            >
                              <Minus className="h-3 w-3" />
                            </Button>
                            <span className="flex-1 text-center font-medium">{ring.estimatedTime}</span>
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              className="h-7 w-7"
                              onClick={() =>
                                setRings((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, estimatedTime: r.estimatedTime + 1 } : r
                                  )
                                )
                              }
                            >
                              <Plus className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                        <div className="col-span-2">
                          <span className="text-gray-500">Taxa (R$)</span>
                          <div className="mt-1 flex items-center gap-1">
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              className="h-7 w-7"
                              onClick={() =>
                                setRings((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, deliveryFee: Math.max(0, r.deliveryFee - 1) } : r
                                  )
                                )
                              }
                            >
                              <Minus className="h-3 w-3" />
                            </Button>
                            <span className="flex-1 text-center font-medium">
                              R$ {ring.deliveryFee.toFixed(2)}
                            </span>
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              className="h-7 w-7"
                              onClick={() =>
                                setRings((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, deliveryFee: r.deliveryFee + 1 } : r
                                  )
                                )
                              }
                            >
                              <Plus className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {section === 'com_entrega' && (
            <>
              <Button
                type="button"
                size="sm"
                variant={drawing === 'polygon' ? 'default' : 'outline'}
                className={drawing === 'polygon' ? tenantPanelAccent.btnPrimary : ''}
                onClick={() => setDrawing((d) => (d === 'polygon' ? null : 'polygon'))}
                disabled={!mapCenter}
              >
                <PenLine className="mr-1 h-4 w-4" />
                {drawing === 'polygon' ? 'Cancelar' : 'Desenhar área'}
              </Button>
              {pendingPolygon && (
                <form
                  className="space-y-3 rounded-xl border border-violet-200 bg-violet-50/50 p-3 dark:border-violet-800 dark:bg-violet-950/30"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void createPolygonZone('CUSTOM')
                  }}
                >
                  <h4 className="text-sm font-medium text-violet-900 dark:text-violet-200">Nova área com entrega</h4>
                  <div>
                    <Label className="text-xs">Nome</Label>
                    <Input
                      className={`mt-1 ${tenantPanelInputClass}`}
                      value={polyForm.name}
                      onChange={(e) => setPolyForm((f) => ({ ...f, name: e.target.value }))}
                      placeholder="Ex.: Bairro Centro"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Taxa (R$)</Label>
                    <Input
                      required
                      type="number"
                      step="0.01"
                      className={`mt-1 ${tenantPanelInputClass}`}
                      value={polyForm.deliveryFee}
                      onChange={(e) => setPolyForm((f) => ({ ...f, deliveryFee: e.target.value }))}
                    />
                  </div>
                  <Button type="submit" size="sm" disabled={creating} className={tenantPanelAccent.btnPrimary}>
                    {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar área'}
                  </Button>
                </form>
              )}
              <ul className="space-y-2">
                {zones
                  .filter((z) => z.type === 'CUSTOM')
                  .map((z) => (
                    <li
                      key={z.id}
                      className="flex items-center justify-between rounded-lg border border-gray-200 px-3 py-2 text-sm dark:border-gray-700"
                    >
                      <span>
                        {z.name} — R$ {z.deliveryFee.toFixed(2)}
                      </span>
                      <button
                        type="button"
                        disabled={deletingId === z.id}
                        onClick={() => void deleteZone(z.id)}
                        className="text-red-500"
                      >
                        {deletingId === z.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </button>
                    </li>
                  ))}
              </ul>
            </>
          )}

          {section === 'sem_entrega' && (
            <>
              <p className="text-xs text-gray-500">
                Desenhe regiões onde você <strong>não</strong> entrega. Pedidos com endereço dentro do polígono serão
                recusados no frete.
              </p>
              <Button
                type="button"
                size="sm"
                variant={drawing === 'exclusion' ? 'default' : 'outline'}
                className={drawing === 'exclusion' ? 'bg-red-600 hover:bg-red-700 text-white' : ''}
                onClick={() => setDrawing((d) => (d === 'exclusion' ? null : 'exclusion'))}
                disabled={!mapCenter}
              >
                <PenLine className="mr-1 h-4 w-4" />
                {drawing === 'exclusion' ? 'Cancelar' : 'Desenhar sem entrega'}
              </Button>
              {pendingExclusion && (
                <form
                  className="space-y-3 rounded-xl border border-red-200 bg-red-50/50 p-3 dark:border-red-800 dark:bg-red-950/30"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void createPolygonZone('EXCLUSION')
                  }}
                >
                  <Input
                    className={tenantPanelInputClass}
                    value={exclForm.name}
                    onChange={(e) => setExclForm({ name: e.target.value })}
                    placeholder="Nome (ex.: Zona industrial)"
                  />
                  <Button type="submit" size="sm" disabled={creating} className="bg-red-600 hover:bg-red-700 text-white">
                    Salvar bloqueio
                  </Button>
                </form>
              )}
              <ul className="space-y-2">
                {zones
                  .filter((z) => z.type === 'EXCLUSION')
                  .map((z) => (
                    <li
                      key={z.id}
                      className="flex items-center justify-between rounded-lg border border-red-200 px-3 py-2 text-sm dark:border-red-900"
                    >
                      <span className="text-red-800 dark:text-red-200">{z.name}</span>
                      <button type="button" onClick={() => void deleteZone(z.id)} className="text-red-500">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
              </ul>
            </>
          )}

          {mapCenter && (
            <p className="flex items-start gap-2 text-xs text-gray-500">
              <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              Pin azul = sua loja. Ajuste o endereço em Dados da loja para maior precisão.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
