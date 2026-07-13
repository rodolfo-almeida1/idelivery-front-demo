'use client'

import { useState, useEffect } from 'react'
import { Plus, Trash2, ChevronDown, ChevronUp, Tag, Loader2, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { tenantPanelAccent, tenantPanelInputClass } from '@/lib/tenant/tenant-panel-styles'

interface DeliveryZone {
  id: string
  name: string
  type: string
  city: string
  state: string
  neighborhoods: string[]
  deliveryFee: number
  minOrderValue: number | null
  estimatedTime: number | null
  isActive: boolean
}

interface ZoneFormState {
  name: string
  city: string
  state: string
  neighborhoods: string
  deliveryFee: string
  minOrderValue: string
  estimatedTime: string
}

const emptyForm = (): ZoneFormState => ({
  name: '',
  city: '',
  state: '',
  neighborhoods: '',
  deliveryFee: '',
  minOrderValue: '',
  estimatedTime: '',
})

export default function DeliveryNeighborhoodTab() {
  const [zones, setZones] = useState<DeliveryZone[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [showNewForm, setShowNewForm] = useState(false)
  const [newForm, setNewForm] = useState(emptyForm())
  const [creating, setCreating] = useState(false)
  const [editForms, setEditForms] = useState<Record<string, ZoneFormState>>({})

  const loadZones = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/delivery-areas')
      const data = await res.json()
      const neighborhood = (data.areas ?? []).filter((z: DeliveryZone) => z.type === 'NEIGHBORHOOD')
      setZones(neighborhood)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadZones() }, [])

  const getEditForm = (zone: DeliveryZone): ZoneFormState => {
    if (editForms[zone.id]) return editForms[zone.id]
    return {
      name: zone.name,
      city: zone.city,
      state: zone.state,
      neighborhoods: zone.neighborhoods.join(', '),
      deliveryFee: String(zone.deliveryFee),
      minOrderValue: zone.minOrderValue != null ? String(zone.minOrderValue) : '',
      estimatedTime: zone.estimatedTime != null ? String(zone.estimatedTime) : '',
    }
  }

  const setEditForm = (id: string, patch: Partial<ZoneFormState>) =>
    setEditForms((prev) => ({ ...prev, [id]: { ...getEditForm(zones.find((z) => z.id === id)!), ...prev[id], ...patch } }))

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreating(true)
    try {
      const neighborhoods = newForm.neighborhoods
        .split(/[,\n]/)
        .map((s) => s.trim())
        .filter(Boolean)
      const res = await fetch('/api/delivery-areas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'NEIGHBORHOOD',
          name: newForm.name || undefined,
          city: newForm.city,
          state: newForm.state,
          neighborhoods,
          deliveryFee: newForm.deliveryFee,
          minOrderValue: newForm.minOrderValue || null,
          estimatedTime: newForm.estimatedTime || null,
        }),
      })
      if (res.ok) {
        setNewForm(emptyForm())
        setShowNewForm(false)
        await loadZones()
      }
    } finally {
      setCreating(false)
    }
  }

  const handleSave = async (zone: DeliveryZone) => {
    const form = editForms[zone.id] ?? getEditForm(zone)
    setSaving(zone.id)
    try {
      const neighborhoods = form.neighborhoods
        .split(/[,\n]/)
        .map((s) => s.trim())
        .filter(Boolean)
      await fetch(`/api/delivery-areas/${zone.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          city: form.city,
          state: form.state,
          neighborhoods,
          deliveryFee: form.deliveryFee,
          minOrderValue: form.minOrderValue || null,
          estimatedTime: form.estimatedTime || null,
        }),
      })
      await loadZones()
    } finally {
      setSaving(null)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Excluir esta área de entrega?')) return
    setDeleting(id)
    try {
      await fetch(`/api/delivery-areas/${id}`, { method: 'DELETE' })
      await loadZones()
    } finally {
      setDeleting(null)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-medium text-gray-900 dark:text-white">Zonas por bairro</h3>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            Cada zona cobre um conjunto de bairros com a mesma taxa.
          </p>
        </div>
        <Button
          size="sm"
          className={tenantPanelAccent.btnPrimary}
          onClick={() => setShowNewForm((v) => !v)}
        >
          <Plus className="w-4 h-4 mr-1.5" />
          Nova zona
        </Button>
      </div>

      {/* New zone form */}
      {showNewForm && (
        <form onSubmit={handleCreate} className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-700 rounded-2xl p-5 space-y-4">
          <h4 className="font-medium text-blue-900 dark:text-blue-200 text-sm">Nova zona por bairro</h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">Nome da zona</Label>
              <Input
                className={`mt-1 ${tenantPanelInputClass}`}
                placeholder="Ex.: Centro"
                value={newForm.name}
                onChange={(e) => setNewForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div>
              <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">Cidade *</Label>
              <Input
                required
                className={`mt-1 ${tenantPanelInputClass}`}
                placeholder="Recife"
                value={newForm.city}
                onChange={(e) => setNewForm((f) => ({ ...f, city: e.target.value }))}
              />
            </div>
            <div>
              <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">Estado (UF) *</Label>
              <Input
                required
                maxLength={2}
                className={`mt-1 ${tenantPanelInputClass} uppercase`}
                placeholder="PE"
                value={newForm.state}
                onChange={(e) => setNewForm((f) => ({ ...f, state: e.target.value.toUpperCase() }))}
              />
            </div>
          </div>
          <div>
            <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">
              Bairros atendidos (separe por vírgula ou linha)
            </Label>
            <textarea
              className={`mt-1 w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm px-3 py-2.5 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-400 dark:text-white placeholder-gray-400 min-h-[80px]`}
              placeholder="Boa Viagem, Pina, Imbiribeira"
              value={newForm.neighborhoods}
              onChange={(e) => setNewForm((f) => ({ ...f, neighborhoods: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">Taxa de entrega (R$) *</Label>
              <Input
                required
                type="number"
                step="0.01"
                min="0"
                className={`mt-1 ${tenantPanelInputClass}`}
                placeholder="5,00"
                value={newForm.deliveryFee}
                onChange={(e) => setNewForm((f) => ({ ...f, deliveryFee: e.target.value }))}
              />
            </div>
            <div>
              <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">Pedido mínimo (R$)</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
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
                min="1"
                className={`mt-1 ${tenantPanelInputClass}`}
                placeholder="40"
                value={newForm.estimatedTime}
                onChange={(e) => setNewForm((f) => ({ ...f, estimatedTime: e.target.value }))}
              />
            </div>
          </div>
          <div className="flex gap-2 justify-end">
            <Button type="button" variant="outline" size="sm" onClick={() => setShowNewForm(false)}>
              Cancelar
            </Button>
            <Button type="submit" size="sm" disabled={creating} className={tenantPanelAccent.btnPrimary}>
              {creating ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Plus className="w-4 h-4 mr-1.5" />}
              Criar zona
            </Button>
          </div>
        </form>
      )}

      {/* Zone list */}
      {zones.length === 0 && !showNewForm && (
        <div className="text-center py-12 text-gray-400 dark:text-gray-600">
          <Tag className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">Nenhuma zona cadastrada</p>
          <p className="text-xs mt-1">Clique em &ldquo;Nova zona&rdquo; para começar</p>
        </div>
      )}

      <div className="space-y-3">
        {zones.map((zone) => {
          const expanded = expandedId === zone.id
          const form = editForms[zone.id] ?? getEditForm(zone)
          return (
            <div
              key={zone.id}
              className="border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden"
            >
              {/* Header */}
              <button
                type="button"
                onClick={() => setExpandedId(expanded ? null : zone.id)}
                className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors text-left"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm text-gray-900 dark:text-white truncate">{zone.name}</span>
                    <span className="text-xs px-1.5 py-0.5 rounded-md bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400">
                      {zone.city}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 mt-0.5">
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      R$ {zone.deliveryFee.toFixed(2).replace('.', ',')}
                    </span>
                    {zone.estimatedTime && (
                      <span className="text-xs text-gray-500 dark:text-gray-400">{zone.estimatedTime} min</span>
                    )}
                    <span className="text-xs text-gray-400 dark:text-gray-500">
                      {zone.neighborhoods.length} bairro{zone.neighborhoods.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                </div>
                {expanded ? (
                  <ChevronUp className="w-4 h-4 text-gray-400 flex-shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" />
                )}
              </button>

              {/* Expanded edit form */}
              {expanded && (
                <div className="border-t border-gray-100 dark:border-gray-700 p-4 space-y-4 bg-gray-50/50 dark:bg-gray-800/30">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">Nome</Label>
                      <Input
                        className={`mt-1 ${tenantPanelInputClass}`}
                        value={form.name}
                        onChange={(e) => setEditForm(zone.id, { name: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">Cidade</Label>
                      <Input
                        className={`mt-1 ${tenantPanelInputClass}`}
                        value={form.city}
                        onChange={(e) => setEditForm(zone.id, { city: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">UF</Label>
                      <Input
                        className={`mt-1 ${tenantPanelInputClass} uppercase`}
                        maxLength={2}
                        value={form.state}
                        onChange={(e) => setEditForm(zone.id, { state: e.target.value.toUpperCase() })}
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">Bairros</Label>
                    <textarea
                      className="mt-1 w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm px-3 py-2.5 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-400 dark:text-white min-h-[72px]"
                      value={form.neighborhoods}
                      onChange={(e) => setEditForm(zone.id, { neighborhoods: e.target.value })}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">Taxa (R$)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        className={`mt-1 ${tenantPanelInputClass}`}
                        value={form.deliveryFee}
                        onChange={(e) => setEditForm(zone.id, { deliveryFee: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">Pedido mín. (R$)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        className={`mt-1 ${tenantPanelInputClass}`}
                        value={form.minOrderValue}
                        onChange={(e) => setEditForm(zone.id, { minOrderValue: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label className="text-xs font-medium text-gray-600 dark:text-gray-400">Tempo (min)</Label>
                      <Input
                        type="number"
                        className={`mt-1 ${tenantPanelInputClass}`}
                        value={form.estimatedTime}
                        onChange={(e) => setEditForm(zone.id, { estimatedTime: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="text-red-600 border-red-200 hover:bg-red-50 dark:text-red-400 dark:border-red-800 dark:hover:bg-red-900/20"
                      disabled={deleting === zone.id}
                      onClick={() => handleDelete(zone.id)}
                    >
                      {deleting === zone.id ? (
                        <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4 mr-1.5" />
                      )}
                      Excluir
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className={tenantPanelAccent.btnPrimary}
                      disabled={saving === zone.id}
                      onClick={() => handleSave(zone)}
                    >
                      {saving === zone.id ? (
                        <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4 mr-1.5" />
                      )}
                      Salvar
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
