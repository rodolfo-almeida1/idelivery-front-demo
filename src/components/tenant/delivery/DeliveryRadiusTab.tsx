'use client'

import { useState, useEffect, lazy, Suspense } from 'react'
import { Plus, Trash2, Target, Loader2, Save, Circle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTenantSettings } from '@/hooks/useTenantSettings'
import { getStoreCoords } from '@/lib/delivery/geocode-address'
import { tenantPanelAccent, tenantPanelInputClass } from '@/lib/tenant/tenant-panel-styles'

const GoogleMapDelivery = lazy(() => import('./GoogleMapDelivery'))

interface RadiusZone {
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
}

interface NewZoneForm {
  name: string
  radiusKm: string
  deliveryFee: string
  minOrderValue: string
  estimatedTime: string
}

const emptyForm = (): NewZoneForm => ({ name: '', radiusKm: '', deliveryFee: '', minOrderValue: '', estimatedTime: '' })

export default function DeliveryRadiusTab({ geoLoading = false }: { geoLoading?: boolean }) {
  const { settings } = useTenantSettings()
  const [zones, setZones] = useState<RadiusZone[]>([])
  const [loading, setLoading] = useState(true)
  const [drawing, setDrawing] = useState(false)
  const [pendingCircle, setPendingCircle] = useState<{ lat: number; lng: number; radiusKm: number } | null>(null)
  const [newForm, setNewForm] = useState(emptyForm())
  const [creating, setCreating] = useState(false)
  const [saving, setSaving] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)

  const storeCoords = getStoreCoords(settings ?? {})

  const loadZones = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/delivery-areas')
      const data = await res.json()
      setZones((data.areas ?? []).filter((z: RadiusZone) => z.type === 'RADIUS'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadZones() }, [])

  const handleCircleDrawn = (center: { lat: number; lng: number }, radiusKm: number) => {
    setPendingCircle({ ...center, radiusKm: Math.round(radiusKm * 100) / 100 })
    setNewForm((f) => ({ ...f, radiusKm: String(Math.round(radiusKm * 100) / 100) }))
    setDrawing(false)
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pendingCircle && !storeCoords) return
    setCreating(true)
    try {
      const center = pendingCircle ?? storeCoords!
      const res = await fetch('/api/delivery-areas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'RADIUS',
          name: newForm.name || `Raio ${newForm.radiusKm}km`,
          deliveryFee: newForm.deliveryFee,
          minOrderValue: newForm.minOrderValue || null,
          estimatedTime: newForm.estimatedTime || null,
          centerLatitude: center.lat,
          centerLongitude: center.lng,
          radiusKm: parseFloat(newForm.radiusKm),
        }),
      })
      if (res.ok) {
        setPendingCircle(null)
        setNewForm(emptyForm())
        await loadZones()
      }
    } finally {
      setCreating(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Excluir esta zona de raio?')) return
    setDeleting(id)
    try {
      await fetch(`/api/delivery-areas/${id}`, { method: 'DELETE' })
      await loadZones()
    } finally {
      setDeleting(null)
    }
  }

  const handleSaveFee = async (zone: RadiusZone, fee: string, min: string, time: string) => {
    setSaving(zone.id)
    try {
      await fetch(`/api/delivery-areas/${zone.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deliveryFee: fee,
          minOrderValue: min || null,
          estimatedTime: time || null,
        }),
      })
      await loadZones()
    } finally {
      setSaving(null)
    }
  }

  const circles = zones
    .filter((z) => z.centerLatitude != null && z.centerLongitude != null && z.radiusKm != null)
    .map((z) => ({
      id: z.id,
      center: { lat: z.centerLatitude!, lng: z.centerLongitude! },
      radiusKm: z.radiusKm!,
      label: z.name,
    }))

  if (pendingCircle) {
    circles.push({
      id: '__pending__',
      center: { lat: pendingCircle.lat, lng: pendingCircle.lng },
      radiusKm: pendingCircle.radiusKm,
      label: 'Novo raio',
      color: '#10B981',
    } as (typeof circles)[0])
  }

  if (!storeCoords) {
    return (
      <div className="p-6 text-center py-12">
        {geoLoading ? (
          <>
            <Loader2 className="w-10 h-10 mx-auto mb-3 text-blue-500 animate-spin" />
            <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Localizando endereço da loja…</p>
          </>
        ) : (
          <>
            <Target className="w-10 h-10 mx-auto mb-3 text-gray-300 dark:text-gray-600" />
            <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Endereço da loja não encontrado</p>
            <p className="text-xs text-gray-400 dark:text-gray-600 mt-1 max-w-sm mx-auto">
              Cadastre o endereço em <strong>Dados da loja</strong> (Perfil). O sistema detecta a posição no mapa
              automaticamente.
            </p>
          </>
        )}
      </div>
    )
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-medium text-gray-900 dark:text-white">Zonas por raio</h3>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            Clique em &ldquo;Desenhar raio&rdquo; e arraste no mapa para definir a área de cobertura.
          </p>
        </div>
        <Button
          size="sm"
          variant={drawing ? 'default' : 'outline'}
          className={drawing ? tenantPanelAccent.btnPrimary : ''}
          onClick={() => setDrawing((v) => !v)}
        >
          <Circle className="w-4 h-4 mr-1.5" />
          {drawing ? 'Cancelar desenho' : 'Desenhar raio'}
        </Button>
      </div>

      {/* Map */}
      <Suspense fallback={<div className="h-[420px] bg-gray-100 dark:bg-gray-800 rounded-2xl animate-pulse" />}>
        <GoogleMapDelivery
          center={storeCoords}
          zoom={17}
          height="420px"
          circles={circles}
          drawingMode={drawing ? 'circle' : null}
          onCircleDrawn={handleCircleDrawn}
          storeMarker={storeCoords}
        />
      </Suspense>

      {drawing && (
        <p className="text-sm text-blue-600 dark:text-blue-400 text-center animate-pulse">
          Clique e arraste no mapa para desenhar o raio de entrega
        </p>
      )}

      {/* New zone form (after drawing) */}
      {pendingCircle && (
        <form onSubmit={handleCreate} className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-700 rounded-2xl p-5 space-y-4">
          <h4 className="font-medium text-emerald-900 dark:text-emerald-200 text-sm">
            Novo raio desenhado — {pendingCircle.radiusKm} km
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">Nome da zona</Label>
              <Input
                className={`mt-1 ${tenantPanelInputClass}`}
                placeholder={`Raio ${pendingCircle.radiusKm}km`}
                value={newForm.name}
                onChange={(e) => setNewForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div>
              <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">Raio (km)</Label>
              <Input
                type="number"
                step="0.1"
                min="0.1"
                required
                className={`mt-1 ${tenantPanelInputClass}`}
                value={newForm.radiusKm}
                onChange={(e) => {
                  setNewForm((f) => ({ ...f, radiusKm: e.target.value }))
                  if (pendingCircle) setPendingCircle({ ...pendingCircle, radiusKm: parseFloat(e.target.value) || 0 })
                }}
              />
            </div>
            <div>
              <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">Taxa de entrega (R$) *</Label>
              <Input
                required
                type="number"
                step="0.01"
                min="0"
                className={`mt-1 ${tenantPanelInputClass}`}
                placeholder="8,00"
                value={newForm.deliveryFee}
                onChange={(e) => setNewForm((f) => ({ ...f, deliveryFee: e.target.value }))}
              />
            </div>
            <div>
              <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">Pedido mínimo (R$)</Label>
              <Input
                type="number"
                step="0.01"
                className={`mt-1 ${tenantPanelInputClass}`}
                placeholder="Opcional"
                value={newForm.minOrderValue}
                onChange={(e) => setNewForm((f) => ({ ...f, minOrderValue: e.target.value }))}
              />
            </div>
            <div>
              <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">Tempo estimado (min)</Label>
              <Input
                type="number"
                className={`mt-1 ${tenantPanelInputClass}`}
                placeholder="40"
                value={newForm.estimatedTime}
                onChange={(e) => setNewForm((f) => ({ ...f, estimatedTime: e.target.value }))}
              />
            </div>
          </div>
          <div className="flex gap-2 justify-end">
            <Button type="button" variant="outline" size="sm" onClick={() => setPendingCircle(null)}>
              Descartar
            </Button>
            <Button type="submit" size="sm" disabled={creating} className={tenantPanelAccent.btnPrimary}>
              {creating ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Plus className="w-4 h-4 mr-1.5" />}
              Criar zona
            </Button>
          </div>
        </form>
      )}

      {/* Existing zones list */}
      {loading ? (
        <div className="flex justify-center py-6">
          <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : zones.length === 0 && !pendingCircle ? (
        <div className="text-center py-8 text-gray-400 dark:text-gray-600">
          <Circle className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">Nenhuma zona de raio cadastrada</p>
          <p className="text-xs mt-1">Use o botão &ldquo;Desenhar raio&rdquo; no mapa acima</p>
        </div>
      ) : (
        <div className="space-y-3">
          {zones.map((zone) => (
            <ZoneRow
              key={zone.id}
              zone={zone}
              saving={saving === zone.id}
              deleting={deleting === zone.id}
              onSave={handleSaveFee}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function ZoneRow({
  zone,
  saving,
  deleting,
  onSave,
  onDelete,
}: {
  zone: RadiusZone
  saving: boolean
  deleting: boolean
  onSave: (zone: RadiusZone, fee: string, min: string, time: string) => void
  onDelete: (id: string) => void
}) {
  const [fee, setFee] = useState(String(zone.deliveryFee))
  const [min, setMin] = useState(zone.minOrderValue != null ? String(zone.minOrderValue) : '')
  const [time, setTime] = useState(zone.estimatedTime != null ? String(zone.estimatedTime) : '')

  return (
    <div className="border border-gray-200 dark:border-gray-700 rounded-2xl p-4">
      <div className="flex items-center gap-3 mb-3">
        <div className="flex-1">
          <span className="font-medium text-sm text-gray-900 dark:text-white">{zone.name}</span>
          <div className="text-xs text-gray-500 mt-0.5">
            Raio: {zone.radiusKm} km • Centro: {zone.centerLatitude?.toFixed(4)}, {zone.centerLongitude?.toFixed(4)}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <Label className="text-xs text-gray-500">Taxa (R$)</Label>
          <Input type="number" step="0.01" className={`mt-1 ${tenantPanelInputClass}`} value={fee} onChange={(e) => setFee(e.target.value)} />
        </div>
        <div>
          <Label className="text-xs text-gray-500">Pedido mín. (R$)</Label>
          <Input type="number" step="0.01" className={`mt-1 ${tenantPanelInputClass}`} value={min} onChange={(e) => setMin(e.target.value)} />
        </div>
        <div>
          <Label className="text-xs text-gray-500">Tempo (min)</Label>
          <Input type="number" className={`mt-1 ${tenantPanelInputClass}`} value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
      </div>
      <div className="flex justify-between mt-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="text-red-600 border-red-200 hover:bg-red-50 dark:text-red-400 dark:border-red-800"
          disabled={deleting}
          onClick={() => onDelete(zone.id)}
        >
          {deleting ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Trash2 className="w-4 h-4 mr-1" />}
          Excluir
        </Button>
        <Button type="button" size="sm" className={tenantPanelAccent.btnPrimary} disabled={saving} onClick={() => onSave(zone, fee, min, time)}>
          {saving ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Save className="w-4 h-4 mr-1" />}
          Salvar
        </Button>
      </div>
    </div>
  )
}
