'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Loader2, Palette, Pencil, Plus, Trash2 } from 'lucide-react'
import { StudioShell } from '@/components/studio/StudioShell'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { toast } from '@/hooks/useToast'
import { cn } from '@/lib/utils'

export type StudioBrandProfileRow = {
  id: string
  tenantId: string
  name: string
  description: string | null
  visualStyleNotes: string | null
  primaryColorOverride: string | null
  secondaryColorOverride: string | null
  buttonColorOverride: string | null
  createdAt: string
  updatedAt: string
}

const emptyForm = {
  name: '',
  description: '',
  visualStyleNotes: '',
  primaryColorOverride: '',
  secondaryColorOverride: '',
  buttonColorOverride: '',
}

export function StudioBrandProfilesPageClient() {
  return (
    <StudioShell>
      <StudioBrandProfilesInner />
    </StudioShell>
  )
}

function StudioBrandProfilesInner() {
  const [profiles, setProfiles] = useState<StudioBrandProfileRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(emptyForm)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/tenant/studio/brand-profiles')
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar')
      setProfiles(data.profiles || [])
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  function openCreate() {
    setEditingId(null)
    setForm(emptyForm)
    setShowForm(true)
  }

  function openEdit(p: StudioBrandProfileRow) {
    setEditingId(p.id)
    setForm({
      name: p.name,
      description: p.description || '',
      visualStyleNotes: p.visualStyleNotes || '',
      primaryColorOverride: p.primaryColorOverride || '',
      secondaryColorOverride: p.secondaryColorOverride || '',
      buttonColorOverride: p.buttonColorOverride || '',
    })
    setShowForm(true)
  }

  function closeForm() {
    setShowForm(false)
    setEditingId(null)
    setForm(emptyForm)
  }

  async function handleSave() {
    const name = form.name.trim()
    if (!name) {
      toast({ title: 'Informe um nome para o perfil.', variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      const payload = {
        name,
        description: form.description.trim() || null,
        visualStyleNotes: form.visualStyleNotes.trim() || null,
        primaryColorOverride: form.primaryColorOverride.trim() || null,
        secondaryColorOverride: form.secondaryColorOverride.trim() || null,
        buttonColorOverride: form.buttonColorOverride.trim() || null,
      }
      if (editingId) {
        const res = await fetch(`/api/tenant/studio/brand-profiles/${editingId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || 'Erro ao salvar')
        toast({ title: 'Perfil atualizado.', variant: 'success' })
      } else {
        const res = await fetch('/api/tenant/studio/brand-profiles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || 'Erro ao criar')
        toast({ title: 'Perfil criado.', variant: 'success' })
      }
      closeForm()
      await load()
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Excluir este perfil? Projetos que o usavam passam a usar só a identidade da loja.')) return
    try {
      const res = await fetch(`/api/tenant/studio/brand-profiles/${id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao excluir')
      toast({ title: 'Perfil excluído.', variant: 'success' })
      await load()
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    }
  }

  const n = profiles.length

  return (
    <div className="flex-1 overflow-auto">
      <div
        className="border-b border-zinc-800/90 bg-black/40 px-4 py-6 sm:px-8"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgb(63 63 70 / 0.25) 1px, transparent 0)',
          backgroundSize: '20px 20px',
        }}
      >
        <div className="mx-auto max-w-4xl rounded-2xl border border-zinc-800/80 bg-zinc-950/75 px-4 py-5 sm:px-8 sm:py-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-500">Studio AI</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Perfis de marca ({n})
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-400">
                Presets que refinam a identidade já cadastrada da loja (logo e cores em{' '}
                <Link href="/perfil" className="text-amber-400 underline-offset-2 hover:underline">
                  Perfil
                </Link>
                ). Use campanhas ou linhas visuais diferentes sem alterar o cadastro principal — cada projeto
                pode escolher um perfil no editor.
              </p>
            </div>
            <Button
              type="button"
              onClick={openCreate}
              className="shrink-0 rounded-xl bg-gradient-to-r from-amber-600 to-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:from-amber-500 hover:to-amber-400"
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Novo perfil
            </Button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-8">
        {showForm ? (
          <div className="mb-8 rounded-2xl border border-zinc-800 bg-[#121214] p-5 sm:p-6">
            <h2 className="text-lg font-semibold text-white">
              {editingId ? 'Editar perfil' : 'Novo perfil de marca'}
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              Campos vazios de cor usam automaticamente as cores da loja no prompt de geração.
            </p>
            <div className="mt-5 space-y-4">
              <div>
                <Label className="text-zinc-300">Nome</Label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Ex.: Black Friday 2026, Linha premium…"
                  className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2 text-sm text-zinc-200 outline-none ring-amber-500/25 focus:ring-2"
                />
              </div>
              <div>
                <Label className="text-zinc-300">Briefing (opcional)</Label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  rows={3}
                  placeholder="Tom de voz, público, promessa da campanha…"
                  className="mt-1.5 w-full resize-none rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2 text-sm text-zinc-200 outline-none ring-amber-500/25 focus:ring-2"
                />
              </div>
              <div>
                <Label className="text-zinc-300">Direção visual (opcional)</Label>
                <textarea
                  value={form.visualStyleNotes}
                  onChange={(e) => setForm((f) => ({ ...f, visualStyleNotes: e.target.value }))}
                  rows={3}
                  placeholder="Ex.: fundo escuro, neon suave, estilo minimalista, contraste alto…"
                  className="mt-1.5 w-full resize-none rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2 text-sm text-zinc-200 outline-none ring-amber-500/25 focus:ring-2"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {(
                  [
                    ['primaryColorOverride', 'Cor primária'],
                    ['secondaryColorOverride', 'Cor secundária'],
                    ['buttonColorOverride', 'Cor de destaque'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key}>
                    <Label className="text-zinc-300">{label}</Label>
                    <input
                      type="text"
                      value={form[key]}
                      onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                      placeholder="#F97316"
                      className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2 font-mono text-sm text-zinc-200 outline-none ring-amber-500/25 focus:ring-2"
                    />
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="rounded-xl bg-gradient-to-r from-amber-600 to-amber-500 text-zinc-950 hover:from-amber-500 hover:to-amber-400"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {editingId ? 'Salvar alterações' : 'Criar perfil'}
              </Button>
              <Button type="button" variant="outline" onClick={closeForm} className="border-zinc-700 text-zinc-300">
                Cancelar
              </Button>
            </div>
          </div>
        ) : null}

        {loading ? (
          <div className="flex justify-center py-24">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-zinc-700 border-t-amber-500" />
          </div>
        ) : n === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/25 px-6 py-16 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-500/80">
              <Palette className="h-9 w-9" aria-hidden />
            </div>
            <p className="mt-6 text-lg font-medium text-zinc-200">Nenhum perfil de marca ainda</p>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-zinc-500">
              Crie o primeiro para orientar criativos com uma direção extra — sem sair da identidade base que
              você já cadastrou na loja.
            </p>
            <Button
              type="button"
              onClick={openCreate}
              className="mt-8 rounded-xl bg-gradient-to-r from-amber-600 to-amber-500 px-6 py-3 text-sm font-semibold text-zinc-950 hover:from-amber-500 hover:to-amber-400"
            >
              <Plus className="mr-2 h-4 w-4" />
              Criar perfil de marca
            </Button>
          </div>
        ) : (
          <ul className="space-y-3">
            {profiles.map((p) => (
              <li
                key={p.id}
                className="flex flex-col gap-3 rounded-2xl border border-zinc-800/95 bg-[#121214] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-zinc-100">{p.name}</p>
                  {p.description ? (
                    <p className="mt-1 line-clamp-2 text-xs text-zinc-500">{p.description}</p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {p.primaryColorOverride ? (
                      <ColorChip label="P" value={p.primaryColorOverride} />
                    ) : null}
                    {p.secondaryColorOverride ? (
                      <ColorChip label="S" value={p.secondaryColorOverride} />
                    ) : null}
                    {p.buttonColorOverride ? (
                      <ColorChip label="D" value={p.buttonColorOverride} />
                    ) : null}
                    {!p.primaryColorOverride && !p.secondaryColorOverride && !p.buttonColorOverride ? (
                      <span className="text-[11px] text-zinc-600">Cores da loja (padrão)</span>
                    ) : null}
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => openEdit(p)}
                    className="border-zinc-700 text-zinc-300"
                  >
                    <Pencil className="mr-1 h-3.5 w-3.5" />
                    Editar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleDelete(p.id)}
                    className="border-red-900/50 text-red-400 hover:bg-red-950/30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <p className="mt-10 text-center text-[11px] text-zinc-600">
          <Link href="/studio" className="text-zinc-500 hover:text-amber-400">
            ← Voltar ao Studio AI
          </Link>
        </p>
      </div>
    </div>
  )
}

function ColorChip({ label, value }: { label: string; value: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950/80 px-2 py-0.5',
        'font-mono text-[10px] text-zinc-400'
      )}
    >
      <span
        className="h-3 w-3 rounded-full border border-zinc-700"
        style={{ backgroundColor: value }}
        title={value}
      />
      {label} {value}
    </span>
  )
}
