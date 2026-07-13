'use client'

import { useState, useEffect, lazy, Suspense } from 'react'
import { Plus, Trash2, Layers, Loader2, Save, PenLine } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTenantSettings } from '@/hooks/useTenantSettings'
import { getStoreCoords } from '@/lib/delivery/geocode-address'
import { tenantPanelAccent, tenantPanelInputClass } from '@/lib/tenant/tenant-panel-styles'

const GoogleMapDelivery = lazy(() => import('./GoogleMapDelivery'))

interface LatLng { lat: number; lng: number }

interface CustomZone {
  id: string
  name: string
  type: string
  deliveryFee: number
  minOrderValue: number | null
  estimatedTime: number | null
  isActive: boolean
  neighborhoods: string[] // stored as "lat,lng" strings
}

function parsePolygon(zone: CustomZone): LatLng[] {
  return zone.neighborhoods
    .map((s) => {
      const [lat, lng] = s.split(',').map(Number)
      return isNaN(lat) || isNaN(lng) ? null : { lat, lng }
    })
    .filter(Boolean) as LatLng[]
}

interface NewZoneForm {
  name: string
  deliveryFee: string
  minOrderValue: string
  estimatedTime: string
}

const emptyForm = (): NewZoneForm => ({ name: '', deliveryFee: '', minOrderValue: '', estimatedTime: '' })

export default function DeliveryCustomTab() {
  const { settings } = useTenantSettings()
  const [zones, setZones] = useState<CustomZone[]>([])
  const [loading, setLoading] = useState(true)
  const [drawing, setDrawing] = useState(false)
  const [pendingPolygon, setPendingPolygon] = useState<LatLng[] | null>(null)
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
      setZones((data.areas ?? []).filter((z: CustomZone) => z.type === 'CUSTOM'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadZones() }, [])

  const handlePolygonDrawn = (points: LatLng[]) => {
    setPendingPolygon(points)
    setDrawing(false)
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pendingPolygon || pendingPolygon.length < 3) return
    setCreating(true)
    try {
      const res = await fetch('/api/delivery-areas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'CUSTOM',
          name: newForm.name || 'Área personalizada',
          deliveryFee: newForm.deliveryFee,
          minOrderValue: newForm.minOrderValue || null,
          estimatedTime: newForm.estimatedTime || null,
          neighborhoods: pendingPolygon.map((p) => `${p.lat},${p.lng}`),
        }),
      })
      if (res.ok) {
        setPendingPolygon(null)
        setNewForm(emptyForm())
        await loadZones()
      }
    } finally {
      setCreating(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Excluir esta área personalizada?')) return
    setDeleting(id)
    try {
      await fetch(`/api/delivery-areas/${id}`, { method: 'DELETE' })
      await loadZones()
    } finally {
      setDeleting(null)
    }
  }

  const handleSave = async (zone: CustomZone, fee: string, min: string, time: string) => {
    setSaving(zone.id)
    try {
      await fetch(`/api/delivery-areas/${zone.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deliveryFee: fee, minOrderValue: min || null, estimatedTime: time || null }),
      })
      await loadZones()
    } finally {
      setSaving(null)
    }
  }

  const polygons = zones.map((z) => ({
    id: z.id,
    points: parsePolygon(z),
    label: z.name,
  }))

  if (pendingPolygon) {
    polygons.push({
      id: '__pending__',
      points: pendingPolygon,
      label: 'Nova área',
    })
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-medium text-gray-900 dark:text-white">Áreas personalizadas</h3>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            Desenhe polígonos livres no mapa para definir zonas de cobertura irregular.
          </p>
        </div>
        <Button
          size="sm"
          variant={drawing ? 'default' : 'outline'}
          className={drawing ? tenantPanelAccent.btnPrimary : ''}
          onClick={() => setDrawing((v) => !v)}
        >
          <PenLine className="w-4 h-4 mr-1.5" />
          {drawing ? 'Cancelar' : 'Desenhar área'}
        </Button>
      </div>

      {/* Map */}
      <Suspense fallback={<div className="h-[420px] bg-gray-100 dark:bg-gray-800 rounded-2xl animate-pulse" />}>
        <GoogleMapDelivery
          center={storeCoords ?? { lat: -8.0476, lng: -34.877 }}
          zoom={17}
          height="420px"
          polygons={polygons}
          drawingMode={drawing ? 'polygon' : null}
          onPolygonDrawn={handlePolygonDrawn}
          storeMarker={storeCoords}
        />
      </Suspense>

      {drawing && (
        <p className="text-sm text-violet-600 dark:text-violet-400 text-center animate-pulse">
          Clique no mapa para adicionar vértices do polígono. Dê duplo clique para finalizar.
        </p>
      )}

      {/* New zone form */}
      {pendingPolygon && (
        <form onSubmit={handleCreate} className="bg-violet-50 dark:bg-violet-900/20 border border-violet-200 dark:border-violet-700 rounded-2xl p-5 space-y-4">
          <h4 className="font-medium text-violet-900 dark:text-violet-200 text-sm">
            Área desenhada — {pendingPolygon.length} pontos
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">Nome da área</Label>
              <Input
                required
                className={`mt-1 ${tenantPanelInputClass}`}
                placeholder="Ex.: Zona Industrial Sul"
                value={newForm.name}
                onChange={(e) => setNewForm((f) => ({ ...f, name: e.target.value }))}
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
                value={newForm.minOrderValue}
                onChange={(e) => setNewForm((f) => ({ ...f, minOrderValue: e.target.value }))}
              />
            </div>
            <div>
              <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">Tempo estimado (min)</Label>
              <Input
                type="number"
                className={`mt-1 ${tenantPanelInputClass}`}
                value={newForm.estimatedTime}
                onChange={(e) => setNewForm((f) => ({ ...f, estimatedTime: e.target.value }))}
              />
            </div>
          </div>
          <div className="flex gap-2 justify-end">
            <Button type="button" variant="outline" size="sm" onClick={() => setPendingPolygon(null)}>
              Descartar
            </Button>
            <Button type="submit" size="sm" disabled={creating} className={tenantPanelAccent.btnPrimary}>
              {creating ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Plus className="w-4 h-4 mr-1.5" />}
              Criar área
            </Button>
          </div>
        </form>
      )}

      {/* List */}
      {loading ? (
        <div className="flex justify-center py-6">
          <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : zones.length === 0 && !pendingPolygon ? (
        <div className="text-center py-8 text-gray-400 dark:text-gray-600">
          <Layers className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">Nenhuma área personalizada cadastrada</p>
          <p className="text-xs mt-1">Use &ldquo;Desenhar área&rdquo; para criar um polígono no mapa</p>
        </div>
      ) : (
        <div className="space-y-3">
          {zones.map((zone) => (
            <CustomZoneRow
              key={zone.id}
              zone={zone}
              saving={saving === zone.id}
              deleting={deleting === zone.id}
              onSave={handleSave}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function CustomZoneRow({
  zone,
  saving,
  deleting,
  onSave,
  onDelete,
}: {
  zone: CustomZone
  saving: boolean
  deleting: boolean
  onSave: (zone: CustomZone, fee: string, min: string, time: string) => void
  onDelete: (id: string) => void
}) {
  const [fee, setFee] = useState(String(zone.deliveryFee))
  const [min, setMin] = useState(zone.minOrderValue != null ? String(zone.minOrderValue) : '')
  const [time, setTime] = useState(zone.estimatedTime != null ? String(zone.estimatedTime) : '')
  const points = zone.neighborhoods.length

  return (
    <div className="border border-gray-200 dark:border-gray-700 rounded-2xl p-4">
      <div className="flex items-center gap-3 mb-3">
        <div className="flex-1">
          <span className="font-medium text-sm text-gray-900 dark:text-white">{zone.name}</span>
          <div className="text-xs text-gray-500 mt-0.5">{points} pontos no polígono</div>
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
          className="text-red-600 border-red-200 hover:bg-red-50"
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
