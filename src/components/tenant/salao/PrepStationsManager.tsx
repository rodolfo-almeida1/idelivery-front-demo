'use client'

import { useCallback, useEffect, useState } from 'react'
import { Plus, Pencil, Trash2, ChefHat, GripVertical, ExternalLink, X, Check, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toast } from '@/hooks/useToast'

export type PrepStation = {
  id: string
  slug: string
  name: string
  color: string
  icon: string | null
  isActive: boolean
  sortOrder: number
  kdsEnabled: boolean
  printerEnabled: boolean
  printerIp: string | null
  printerPort: number | null
  printerPaperWidth: number
  garcomCanSend: boolean
  qrAutoSend: boolean
}

const ICON_OPTIONS = ['🍳', '🔥', '🍹', '🍕', '🥩', '🍰', '🥗', '🍜', '☕', '🍺', '🎂', '🧁']
const COLOR_OPTIONS = [
  { value: '#0ea5e9', label: 'Azul' },
  { value: '#10b981', label: 'Verde' },
  { value: '#f59e0b', label: 'Âmbar' },
  { value: '#ef4444', label: 'Vermelho' },
  { value: '#8b5cf6', label: 'Violeta' },
  { value: '#ec4899', label: 'Rosa' },
  { value: '#f97316', label: 'Laranja' },
  { value: '#6366f1', label: 'Índigo' },
]

const STATION_PRESETS = [
  { slug: 'kitchen', name: 'Cozinha', icon: '🍳', color: '#0ea5e9' },
  { slug: 'bar', name: 'Bar / Copa', icon: '🍹', color: '#8b5cf6' },
  { slug: 'churrasqueira', name: 'Churrasqueira', icon: '🔥', color: '#ef4444' },
  { slug: 'pizza', name: 'Pizzaria', icon: '🍕', color: '#f59e0b' },
  { slug: 'confeitaria', name: 'Confeitaria', icon: '🍰', color: '#ec4899' },
]

type FormState = {
  slug: string
  name: string
  color: string
  icon: string
  kdsEnabled: boolean
  printerEnabled: boolean
  printerIp: string
  printerPort: string
  printerPaperWidth: number
  garcomCanSend: boolean
  qrAutoSend: boolean
}

const emptyForm = (): FormState => ({
  slug: '',
  name: '',
  color: '#0ea5e9',
  icon: '🍳',
  kdsEnabled: true,
  printerEnabled: false,
  printerIp: '',
  printerPort: '',
  printerPaperWidth: 80,
  garcomCanSend: true,
  qrAutoSend: false,
})

function stationToForm(s: PrepStation): FormState {
  return {
    slug: s.slug,
    name: s.name,
    color: s.color,
    icon: s.icon ?? '🍳',
    kdsEnabled: s.kdsEnabled,
    printerEnabled: s.printerEnabled,
    printerIp: s.printerIp ?? '',
    printerPort: s.printerPort != null ? String(s.printerPort) : '',
    printerPaperWidth: s.printerPaperWidth,
    garcomCanSend: s.garcomCanSend,
    qrAutoSend: s.qrAutoSend,
  }
}

function StationCard({
  station,
  onEdit,
  onDelete,
  onToggleActive,
}: {
  station: PrepStation
  onEdit: (s: PrepStation) => void
  onDelete: (s: PrepStation) => void
  onToggleActive: (s: PrepStation) => void
}) {
  return (
    <div className={`flex items-center gap-3 rounded-xl border p-4 ${station.isActive ? 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900' : 'border-dashed border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 opacity-60'}`}>
      <GripVertical className="h-4 w-4 text-gray-300 shrink-0 cursor-grab" />

      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-lg"
        style={{ backgroundColor: station.color + '22', border: `2px solid ${station.color}` }}
      >
        {station.icon ?? '🍳'}
      </span>

      <div className="flex-1 min-w-0">
        <p className="font-semibold text-gray-900 dark:text-white text-sm">{station.name}</p>
        <p className="text-xs text-gray-500">
          /{station.slug}
          {station.kdsEnabled ? ' · KDS' : ''}
          {station.printerEnabled && station.printerIp ? ` · Impressora ${station.printerIp}` : ''}
          {station.garcomCanSend ? ' · Garçom' : ''}
          {station.qrAutoSend ? ' · QR auto' : ''}
        </p>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {station.kdsEnabled ? (
          <a
            href={`/prep/${station.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-violet-600"
            title="Abrir KDS"
          >
            <ExternalLink className="h-4 w-4" />
          </a>
        ) : null}

        <button
          type="button"
          onClick={() => onToggleActive(station)}
          className={`px-2 py-1 rounded-md text-xs font-semibold transition-colors ${station.isActive ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' : 'bg-gray-100 text-gray-500 dark:bg-gray-800'}`}
          title={station.isActive ? 'Ativa — clique para desativar' : 'Inativa — clique para ativar'}
        >
          {station.isActive ? 'Ativa' : 'Inativa'}
        </button>

        <button
          type="button"
          onClick={() => onEdit(station)}
          className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500"
        >
          <Pencil className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => onDelete(station)}
          className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 text-red-400"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}

function SwitchField({
  id,
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  id: string
  label: string
  description?: string
  checked: boolean
  disabled?: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <div className={`flex items-start gap-3 ${disabled ? 'opacity-50' : ''}`}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        disabled={disabled}
        onClick={() => !disabled && onChange(!checked)}
        className={`mt-0.5 relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors focus-visible:outline-none ${checked ? 'bg-violet-600' : 'bg-gray-200 dark:bg-gray-700'}`}
      >
        <span className={`inline-block h-4 w-4 mt-0.5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-4' : 'translate-x-0.5'}`} />
      </button>
      <div>
        <label id={`${id}-label`} className="text-sm font-medium text-gray-700 dark:text-gray-200 cursor-pointer" onClick={() => !disabled && onChange(!checked)}>
          {label}
        </label>
        {description ? <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{description}</p> : null}
      </div>
    </div>
  )
}

function StationForm({
  initial,
  editing,
  existingSlugs,
  onSave,
  onCancel,
  saving,
}: {
  initial: FormState
  editing: boolean
  existingSlugs: string[]
  onSave: (f: FormState) => void
  onCancel: () => void
  saving: boolean
}) {
  const [form, setForm] = useState<FormState>(initial)

  const applyPreset = (preset: typeof STATION_PRESETS[number]) => {
    setForm((f) => ({
      ...f,
      slug: preset.slug,
      name: preset.name,
      icon: preset.icon,
      color: preset.color,
    }))
  }

  const slugError =
    !editing && existingSlugs.includes(form.slug)
      ? 'Já existe uma estação com este slug.'
      : form.slug && !/^[a-z0-9-]+$/.test(form.slug)
        ? 'Só letras minúsculas, números e hífen.'
        : null

  return (
    <div className="rounded-xl border-2 border-violet-400 dark:border-violet-600 bg-violet-50/50 dark:bg-violet-950/20 p-5 space-y-5">
      <div className="flex items-center justify-between">
        <h4 className="font-semibold text-gray-900 dark:text-white text-sm">
          {editing ? 'Editar estação' : 'Nova estação de preparo'}
        </h4>
        <button type="button" onClick={onCancel} className="text-gray-400 hover:text-gray-600">
          <X className="h-4 w-4" />
        </button>
      </div>

      {!editing ? (
        <div>
          <p className="text-xs font-medium text-gray-600 dark:text-gray-400 mb-2">Modelos prontos</p>
          <div className="flex flex-wrap gap-2">
            {STATION_PRESETS.map((p) => (
              <button
                key={p.slug}
                type="button"
                onClick={() => applyPreset(p)}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:border-violet-400 transition-colors"
              >
                <span>{p.icon}</span> {p.name}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
            Nome *
          </label>
          <input
            className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="Ex.: Cozinha"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
            Slug (URL) {editing ? <span className="text-gray-400">(fixo)</span> : '*'}
          </label>
          <input
            className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500 disabled:opacity-50"
            value={form.slug}
            disabled={editing}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''),
              }))
            }
            placeholder="kitchen"
          />
          {slugError ? <p className="text-xs text-red-500 mt-1">{slugError}</p> : null}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Ícone</label>
          <div className="flex flex-wrap gap-1.5">
            {ICON_OPTIONS.map((ic) => (
              <button
                key={ic}
                type="button"
                onClick={() => setForm((f) => ({ ...f, icon: ic }))}
                className={`h-8 w-8 rounded-lg text-base flex items-center justify-center transition-colors ${form.icon === ic ? 'ring-2 ring-violet-500 bg-violet-50 dark:bg-violet-900/30' : 'hover:bg-gray-100 dark:hover:bg-gray-800'}`}
              >
                {ic}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Cor</label>
          <div className="flex flex-wrap gap-1.5">
            {COLOR_OPTIONS.map((c) => (
              <button
                key={c.value}
                type="button"
                title={c.label}
                onClick={() => setForm((f) => ({ ...f, color: c.value }))}
                className={`h-7 w-7 rounded-full transition-all ${form.color === c.value ? 'ring-2 ring-offset-2 ring-gray-400' : ''}`}
                style={{ backgroundColor: c.value }}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="border-t border-gray-200 dark:border-gray-700 pt-4 space-y-3">
        <p className="text-xs font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wider">Saídas</p>
        <SwitchField
          id="kdsEnabled"
          label="Painel KDS (tela)"
          description={`Painel dedicado em /prep/${form.slug || 'slug'} — abra em tablet na estação.`}
          checked={form.kdsEnabled}
          onChange={(v) => setForm((f) => ({ ...f, kdsEnabled: v }))}
        />
        <SwitchField
          id="printerEnabled"
          label="Impressora térmica"
          description="Imprime automaticamente ao receber uma rodada nesta estação."
          checked={form.printerEnabled}
          onChange={(v) => setForm((f) => ({ ...f, printerEnabled: v }))}
        />
        {form.printerEnabled ? (
          <div className="ml-12 grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-gray-600 dark:text-gray-400 mb-1">IP da impressora</label>
              <input
                className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-1.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                value={form.printerIp}
                onChange={(e) => setForm((f) => ({ ...f, printerIp: e.target.value }))}
                placeholder="192.168.1.100"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-600 dark:text-gray-400 mb-1">Porta (padrão: 9100)</label>
              <input
                type="number"
                className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-1.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                value={form.printerPort}
                onChange={(e) => setForm((f) => ({ ...f, printerPort: e.target.value }))}
                placeholder="9100"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-600 dark:text-gray-400 mb-1">Largura do papel</label>
              <select
                className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-1.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                value={form.printerPaperWidth}
                onChange={(e) => setForm((f) => ({ ...f, printerPaperWidth: Number(e.target.value) }))}
              >
                <option value={58}>58 mm</option>
                <option value={80}>80 mm</option>
              </select>
            </div>
          </div>
        ) : null}
      </div>

      <div className="border-t border-gray-200 dark:border-gray-700 pt-4 space-y-3">
        <p className="text-xs font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wider">Permissões</p>
        <SwitchField
          id="garcomCanSend"
          label="Garçom pode enviar para esta estação"
          description="Aparece como botão no app garçom."
          checked={form.garcomCanSend}
          onChange={(v) => setForm((f) => ({ ...f, garcomCanSend: v }))}
        />
        <SwitchField
          id="qrAutoSend"
          label="QR: enviar automaticamente ao receber pedido"
          description="Itens com destino nesta estação são enviados imediatamente após pedido pelo QR da mesa."
          checked={form.qrAutoSend}
          onChange={(v) => setForm((f) => ({ ...f, qrAutoSend: v }))}
        />
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={saving}>
          Cancelar
        </Button>
        <Button
          type="button"
          size="sm"
          className="bg-violet-600 hover:bg-violet-700 text-white"
          disabled={saving || !form.name.trim() || !form.slug.trim() || Boolean(slugError)}
          onClick={() => onSave(form)}
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4 mr-1" />}
          {editing ? 'Atualizar' : 'Criar estação'}
        </Button>
      </div>
    </div>
  )
}

export function PrepStationsManager() {
  const [stations, setStations] = useState<PrepStation[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [editingStation, setEditingStation] = useState<PrepStation | null>(null)

  const reload = useCallback(async () => {
    try {
      const res = await fetch('/api/presencial/prep-stations', { cache: 'no-store' })
      if (res.ok) setStations(await res.json())
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void reload() }, [reload])

  const handleCreate = async (form: FormState) => {
    setSaving(true)
    try {
      const res = await fetch('/api/presencial/prep-stations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          printerPort: form.printerPort ? Number(form.printerPort) : null,
          icon: form.icon || null,
          printerIp: form.printerIp || null,
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        toast({ title: 'Erro', description: (err as { error?: string }).error ?? 'Erro ao criar', variant: 'destructive' })
        return
      }
      toast({ title: 'Estação criada!' })
      setShowForm(false)
      await reload()
    } finally {
      setSaving(false)
    }
  }

  const handleUpdate = async (form: FormState) => {
    if (!editingStation) return
    setSaving(true)
    try {
      const res = await fetch(`/api/presencial/prep-stations/${editingStation.slug}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          color: form.color,
          icon: form.icon || null,
          kdsEnabled: form.kdsEnabled,
          printerEnabled: form.printerEnabled,
          printerIp: form.printerIp || null,
          printerPort: form.printerPort ? Number(form.printerPort) : null,
          printerPaperWidth: form.printerPaperWidth,
          garcomCanSend: form.garcomCanSend,
          qrAutoSend: form.qrAutoSend,
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        toast({ title: 'Erro', description: (err as { error?: string }).error ?? 'Erro ao atualizar', variant: 'destructive' })
        return
      }
      toast({ title: 'Estação atualizada!' })
      setEditingStation(null)
      await reload()
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (station: PrepStation) => {
    if (!confirm(`Excluir "${station.name}"? Esta ação não pode ser desfeita.`)) return
    setSaving(true)
    try {
      await fetch(`/api/presencial/prep-stations/${station.slug}`, { method: 'DELETE' })
      toast({ title: 'Estação removida.' })
      await reload()
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActive = async (station: PrepStation) => {
    setSaving(true)
    try {
      await fetch(`/api/presencial/prep-stations/${station.slug}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !station.isActive }),
      })
      await reload()
    } finally {
      setSaving(false)
    }
  }

  const existingSlugs = stations.map((s) => s.slug)

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-4 text-sm text-gray-400">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando estações…
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {stations.length === 0 && !showForm ? (
        <div className="rounded-xl border border-dashed border-gray-300 dark:border-gray-700 p-6 text-center">
          <ChefHat className="h-8 w-8 text-gray-300 mx-auto mb-2" />
          <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Nenhuma estação cadastrada.</p>
          <p className="text-xs text-gray-400 mt-1">
            Crie estações como Cozinha, Bar ou Churrasqueira. Cada uma pode ter painel KDS e/ou impressora própria.
          </p>
        </div>
      ) : null}

      {stations.map((s) =>
        editingStation?.id === s.id ? (
          <StationForm
            key={s.id}
            initial={stationToForm(s)}
            editing
            existingSlugs={existingSlugs}
            onSave={handleUpdate}
            onCancel={() => setEditingStation(null)}
            saving={saving}
          />
        ) : (
          <StationCard
            key={s.id}
            station={s}
            onEdit={setEditingStation}
            onDelete={handleDelete}
            onToggleActive={handleToggleActive}
          />
        )
      )}

      {showForm && !editingStation ? (
        <StationForm
          initial={emptyForm()}
          editing={false}
          existingSlugs={existingSlugs}
          onSave={handleCreate}
          onCancel={() => setShowForm(false)}
          saving={saving}
        />
      ) : null}

      {!showForm && !editingStation ? (
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-200 dark:border-gray-700 py-3 text-sm font-medium text-violet-600 hover:border-violet-400 hover:bg-violet-50/50 dark:hover:bg-violet-950/20 transition-colors"
        >
          <Plus className="h-4 w-4" /> Adicionar estação
        </button>
      ) : null}
    </div>
  )
}
