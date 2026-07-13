'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Download, ImageIcon, Layers, Loader2, RefreshCw, Trash2, Upload, Wand2, X } from 'lucide-react'
import { StudioProductReferencePicker } from '@/components/studio/StudioProductReferencePicker'
import { StudioShell } from '@/components/studio/StudioShell'
import { useStudioWallet } from '@/components/studio/StudioWalletContext'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { toast } from '@/hooks/useToast'
import { formatStudioLongDate } from '@/lib/studio/datetime'
import { cn } from '@/lib/utils'
import { STUDIO_MAX_REFERENCE_PHOTOS, STUDIO_MAX_REFERENCE_PRODUCTS } from '@/lib/studio/constants'

type StyleMode = 'BRAND' | 'GENERIC' | 'TEMPLATE'

type DraftState = {
  sceneNotes: string
  aspectRatio: string
  styleMode: StyleMode
  addLogo: boolean
  trafficMargin: boolean
  artText: string
  useReferenceArt: boolean
  referenceArtUrl: string | null
  referencePhotoUrls: string[]
  referencePoseFreedom: boolean
  useTenantContext: boolean
  referenceProductIds: string[]
  referenceProductIncludePrices: boolean
}

const EMPTY_PHOTO_SLOTS: [string, string, string, string] = ['', '', '', '']

function coercePhotoSlots(raw: unknown): [string, string, string, string] {
  const fromDraft = Array.isArray(raw)
    ? raw
        .filter((x): x is string => typeof x === 'string')
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
    : []
  const o = fromDraft.slice(0, STUDIO_MAX_REFERENCE_PHOTOS)
  while (o.length < STUDIO_MAX_REFERENCE_PHOTOS) o.push('')
  return [o[0] || '', o[1] || '', o[2] || '', o[3] || '']
}

const ASPECT_OPTIONS: { id: string; label: string; hint: string }[] = [
  { id: '1:1', label: 'Quadrado', hint: '1:1' },
  { id: '4:5', label: 'Retrato', hint: '4:5' },
  { id: '9:16', label: 'Stories', hint: '9:16' },
  { id: '16:9', label: 'YouTube', hint: '16:9' },
]

function parseDraft(raw: unknown): Partial<DraftState> {
  if (!raw || typeof raw !== 'object') return {}
  const o = raw as Record<string, unknown>
  const out: Partial<DraftState> = {}
  if (typeof o.sceneNotes === 'string') out.sceneNotes = o.sceneNotes
  if (typeof o.aspectRatio === 'string') out.aspectRatio = o.aspectRatio
  if (o.styleMode === 'BRAND' || o.styleMode === 'GENERIC' || o.styleMode === 'TEMPLATE')
    out.styleMode = o.styleMode
  if (typeof o.addLogo === 'boolean') out.addLogo = o.addLogo
  if (typeof o.trafficMargin === 'boolean') out.trafficMargin = o.trafficMargin
  if (typeof o.artText === 'string') out.artText = o.artText
  if (typeof o.useReferenceArt === 'boolean') out.useReferenceArt = o.useReferenceArt
  if (typeof o.referenceArtUrl === 'string' && o.referenceArtUrl.trim())
    out.referenceArtUrl = o.referenceArtUrl.trim()
  else if (o.referenceArtUrl === null) out.referenceArtUrl = null
  if (Array.isArray(o.referencePhotoUrls)) {
    out.referencePhotoUrls = [...coercePhotoSlots(o.referencePhotoUrls)]
  }
  if (typeof o.referencePoseFreedom === 'boolean') out.referencePoseFreedom = o.referencePoseFreedom
  if (typeof o.useTenantContext === 'boolean') out.useTenantContext = o.useTenantContext
  if (Array.isArray(o.referenceProductIds)) {
    const ids = o.referenceProductIds
      .filter((x): x is string => typeof x === 'string')
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
    out.referenceProductIds = [...new Set(ids)].slice(0, STUDIO_MAX_REFERENCE_PRODUCTS)
  }
  if (typeof o.referenceProductIncludePrices === 'boolean')
    out.referenceProductIncludePrices = o.referenceProductIncludePrices
  return out
}

export function StudioEditorPageClient({ projectId }: { projectId: string }) {
  return (
    <StudioShell>
      <StudioEditorWorkspace projectId={projectId} />
    </StudioShell>
  )
}

function StudioEditorWorkspace({ projectId }: { projectId: string }) {
  const router = useRouter()
  const { reload: reloadWallet, wallet } = useStudioWallet()
  const [title, setTitle] = useState('')
  const [createdAt, setCreatedAt] = useState<Date | null>(null)
  const [creativesCount, setCreativesCount] = useState(0)
  const [creatives, setCreatives] = useState<
    { id: string; imageUrl: string | null; aspectRatio: string; createdAt: string }[]
  >([])
  const [sceneNotes, setSceneNotes] = useState('fundo neutro, sem efeitos especiais, pouco brilho')
  const [aspectRatio, setAspectRatio] = useState('9:16')
  const [styleMode, setStyleMode] = useState<StyleMode>('GENERIC')
  const [addLogo, setAddLogo] = useState(false)
  const [trafficMargin, setTrafficMargin] = useState(false)
  const [useReferenceArt, setUseReferenceArt] = useState(false)
  const [referenceArtUrl, setReferenceArtUrl] = useState<string | null>(null)
  const [photoSlots, setPhotoSlots] = useState<[string, string, string, string]>(EMPTY_PHOTO_SLOTS)
  const [referencePoseFreedom, setReferencePoseFreedom] = useState(false)
  const [useTenantContext, setUseTenantContext] = useState(true)
  const [referenceProductIds, setReferenceProductIds] = useState<string[]>([])
  const [referenceProductIncludePrices, setReferenceProductIncludePrices] = useState(false)
  const [brandProfileId, setBrandProfileId] = useState<string | null>(null)
  const [brandProfiles, setBrandProfiles] = useState<{ id: string; name: string }[]>([])
  const [artText, setArtText] = useState('')
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [thumbIndex, setThumbIndex] = useState(0)
  const saveDraftTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const saveTitleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const studioFileTargetRef = useRef<'referenceArt' | 0 | 1 | 2 | 3 | null>(null)
  const studioFileInputRef = useRef<HTMLInputElement>(null)
  const [studioUploadBusy, setStudioUploadBusy] = useState(false)

  const buildDraft = useCallback(
    (): DraftState => ({
      sceneNotes,
      aspectRatio,
      styleMode,
      addLogo,
      trafficMargin,
      artText,
      useReferenceArt,
      referenceArtUrl,
      referencePhotoUrls: photoSlots.filter((x) => x.length > 0),
      referencePoseFreedom,
      useTenantContext,
      referenceProductIds,
      referenceProductIncludePrices,
    }),
    [
      sceneNotes,
      aspectRatio,
      styleMode,
      addLogo,
      trafficMargin,
      artText,
      useReferenceArt,
      referenceArtUrl,
      photoSlots,
      referencePoseFreedom,
      useTenantContext,
      referenceProductIds,
      referenceProductIncludePrices,
    ]
  )

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/tenant/studio/projects/${projectId}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Projeto não encontrado')
      const p = data.project
      setTitle(p.title || '')
      setCreatedAt(new Date(p.createdAt))
      setCreatives(p.creatives || [])
      setCreativesCount(Array.isArray(p.creatives) ? p.creatives.length : 0)
      setThumbIndex(0)
      setBrandProfileId(typeof p.brandProfileId === 'string' && p.brandProfileId ? p.brandProfileId : null)

      const draft = parseDraft(p.draft)
      if (draft.sceneNotes !== undefined) setSceneNotes(draft.sceneNotes)
      if (draft.aspectRatio !== undefined) setAspectRatio(draft.aspectRatio)
      if (draft.styleMode !== undefined) setStyleMode(draft.styleMode)
      if (draft.addLogo !== undefined) setAddLogo(draft.addLogo)
      if (draft.trafficMargin !== undefined) setTrafficMargin(draft.trafficMargin)
      if (draft.artText !== undefined) setArtText(draft.artText)
      if (draft.useReferenceArt !== undefined) setUseReferenceArt(draft.useReferenceArt)
      if (draft.referencePhotoUrls !== undefined) {
        setPhotoSlots(coercePhotoSlots(draft.referencePhotoUrls))
      }
      if (draft.referenceArtUrl !== undefined) {
        setReferenceArtUrl(draft.referenceArtUrl)
      }
      if (draft.referencePoseFreedom !== undefined) setReferencePoseFreedom(draft.referencePoseFreedom)
      if (draft.useTenantContext !== undefined) setUseTenantContext(draft.useTenantContext)
      if (draft.referenceProductIds !== undefined) setReferenceProductIds(draft.referenceProductIds)
      if (draft.referenceProductIncludePrices !== undefined)
        setReferenceProductIncludePrices(draft.referenceProductIncludePrices)
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
      router.push('/studio')
    } finally {
      setLoading(false)
    }
  }, [projectId, router])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (referenceProductIds.length === 0) setReferenceProductIncludePrices(false)
  }, [referenceProductIds.length])

  useEffect(() => {
    void fetch('/api/tenant/studio/brand-profiles')
      .then((res) => res.json())
      .then((data) => {
        const list = Array.isArray(data.profiles)
          ? data.profiles.map((p: { id: string; name: string }) => ({ id: p.id, name: p.name }))
          : []
        setBrandProfiles(list)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (loading) return
    if (saveDraftTimer.current) clearTimeout(saveDraftTimer.current)
    saveDraftTimer.current = setTimeout(() => {
      void fetch(`/api/tenant/studio/projects/${projectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ draft: buildDraft() }),
      }).catch(() => {})
    }, 700)
    return () => {
      if (saveDraftTimer.current) clearTimeout(saveDraftTimer.current)
    }
  }, [buildDraft, loading, projectId])

  useEffect(() => {
    if (loading || !title.trim()) return
    if (saveTitleTimer.current) clearTimeout(saveTitleTimer.current)
    saveTitleTimer.current = setTimeout(() => {
      void fetch(`/api/tenant/studio/projects/${projectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim() }),
      }).catch(() => {})
    }, 500)
    return () => {
      if (saveTitleTimer.current) clearTimeout(saveTitleTimer.current)
    }
  }, [title, loading, projectId])

  async function handleDelete() {
    if (!confirm('Excluir este projeto?')) return
    try {
      const res = await fetch(`/api/tenant/studio/projects/${projectId}`, { method: 'DELETE' })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Erro')
      }
      toast({ title: 'Projeto excluído.', variant: 'success' })
      router.push('/studio')
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    }
  }

  async function uploadStudioReferenceFile(
    file: File | undefined,
    forcedTarget?: 'referenceArt' | 0 | 1 | 2 | 3
  ) {
    if (!file) return
    const target = forcedTarget ?? studioFileTargetRef.current
    if (target === null || target === undefined) {
      toast({ title: 'Destino da imagem inválido. Tente de novo.', variant: 'destructive' })
      return
    }

    if (!file.type.startsWith('image/')) {
      toast({ title: 'Use uma imagem (JPEG, PNG, WebP ou GIF).', variant: 'destructive' })
      return
    }
    if (file.size > 12 * 1024 * 1024) {
      toast({ title: 'Arquivo muito grande (máximo 12 MB).', variant: 'destructive' })
      return
    }
    setStudioUploadBusy(true)
    try {
      const form = new FormData()
      form.append('file', file)
      form.append('type', 'studio')
      const res = await fetch('/api/upload', { method: 'POST', body: form })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.url) throw new Error(data.error || 'Falha no upload')
      const url = String(data.url)
      if (target === 'referenceArt') setReferenceArtUrl(url)
      else if (target === 0 || target === 1 || target === 2 || target === 3) {
        setPhotoSlots((prev) => {
          const n = [...prev] as [string, string, string, string]
          n[target] = url
          return n
        })
      }
      toast({ title: 'Imagem enviada', variant: 'success' })
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro no upload', variant: 'destructive' })
    } finally {
      studioFileTargetRef.current = null
      setStudioUploadBusy(false)
    }
  }

  function openStudioFilePicker(target: 'referenceArt' | 0 | 1 | 2 | 3) {
    studioFileTargetRef.current = target
    studioFileInputRef.current?.click()
  }

  function onStudioFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (f) void uploadStudioReferenceFile(f)
  }

  async function handleGenerate() {
    setGenerating(true)
    try {
      const res = await fetch(`/api/tenant/studio/projects/${projectId}/creatives`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          aspectRatio,
          sceneNotes,
          artText,
          styleMode,
          addLogo,
          trafficMargin,
          useReferenceArt,
          referenceArtUrl: referenceArtUrl || undefined,
          referencePhotoUrls: photoSlots.filter((x) => x.length > 0),
          referencePoseFreedom,
          useTenantContext,
          referenceProductIds,
          referenceProductIncludePrices,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        error?: string
        code?: string
        chargeType?: 'free' | 'paid'
        creative?: unknown
      }
      if (res.status === 402 || data.code === 'STUDIO_OUT_OF_CREDITS') {
        toast({
          title: data.error || 'Sem gerações disponíveis.',
          variant: 'destructive',
        })
        void reloadWallet()
        return
      }
      if (res.status === 409 || data.code === 'STUDIO_DEBIT_CONFLICT') {
        toast({
          title:
            data.error ||
            'Saldo alterado enquanto a imagem era gerada. Atualize e tente de novo.',
          variant: 'destructive',
        })
        void reloadWallet()
        await load()
        return
      }
      if (!res.ok) {
        void reloadWallet()
        throw new Error(data.error || 'Erro ao gerar')
      }

      await reloadWallet()
      await load()
      const freeMsg =
        data.chargeType === 'free'
          ? 'Gratuito (uma das suas 3 imagens de teste).'
          : 'Consumiu 1 crédito.'
      toast({
        title: 'Imagem gerada!',
        description: freeMsg,
        variant: 'success',
      })
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    } finally {
      setGenerating(false)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center py-24">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-zinc-700 border-t-blue-500" />
      </div>
    )
  }

  const idx = creatives.length === 0 ? 0 : Math.min(thumbIndex, creatives.length - 1)
  const activeCreative = creatives[idx]
  const previewUrl = activeCreative?.imageUrl ?? null

  async function handleDownload() {
    if (!previewUrl) return
    try {
      const res = await fetch(previewUrl)
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `criativo-studio-${Date.now()}.png`
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      toast({ title: 'Não foi possível baixar a imagem.', variant: 'destructive' })
    }
  }

  function handleUseAsBase() {
    if (!previewUrl) return
    setReferenceArtUrl(previewUrl)
    setUseReferenceArt(true)
    toast({ title: 'Imagem definida como arte de referência.', variant: 'success' })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const creativesChrono = [...creatives].reverse()

  const outOfGenerations =
    wallet != null ? wallet.disposable < 1 : false

  const referencePhotoCount = photoSlots.filter((x) => x.length > 0).length
  const hasVisualRefs = Boolean(referenceArtUrl) || referencePhotoCount > 0

  return (
    <>
      <input
        ref={studioFileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        aria-hidden="true"
        onChange={onStudioFileInputChange}
      />

      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800/90 bg-black/35 px-4 py-5 sm:px-8">
        <div className="min-w-0 flex-1">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full max-w-xl border-none bg-transparent text-xl font-semibold text-white outline-none ring-0 placeholder:text-zinc-600 focus:ring-2 focus:ring-blue-500/40 rounded-md px-1 -ml-1"
            placeholder="Nome do projeto"
          />
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <span>
              {creativesCount} {creativesCount === 1 ? 'arte' : 'artes'}
            </span>
            <span>·</span>
            {createdAt ? <span>Criado em {formatStudioLongDate(createdAt)}</span> : null}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="border-zinc-700 text-zinc-300 hover:bg-white/5"
            onClick={() => router.push('/studio')}
          >
            ← Projetos
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDelete}
            className="border-red-900/50 text-red-400 hover:bg-red-950/40"
          >
            <Trash2 className="mr-1 h-4 w-4" />
            Excluir
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <section className="w-full shrink-0 overflow-y-auto border-b border-zinc-800/90 bg-[#0c0c0e] px-4 py-6 sm:px-6 lg:w-[380px] xl:w-[420px] lg:border-b-0 lg:border-r">
          <div className="space-y-6">
            {wallet && outOfGenerations ? (
              <div className="rounded-xl border border-amber-600/55 bg-amber-950/30 px-4 py-3 text-xs leading-snug text-amber-200/95">
                Sem créditos disponíveis. Use o botão{' '}
                <strong className="text-amber-100">+</strong> na barra à esquerda para adicionar mais.
              </div>
            ) : null}

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/50 p-4 space-y-3">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={useReferenceArt}
                  onChange={(e) => setUseReferenceArt(e.target.checked)}
                  className="mt-1 accent-blue-600"
                />
                <div className="min-w-0">
                  <span className="text-sm font-medium text-zinc-200">Usar arte como referência</span>
                  <p className="mt-1 text-xs text-zinc-500">
                    Altere texto, destaque elementos ou evolua um layout pronto usando uma arte anterior como
                    base (a primeira imagem enviada abaixo, quando marcado).
                  </p>
                </div>
              </label>
              {useReferenceArt ? (
                <div className="space-y-2">
                  {!referenceArtUrl ? (
                    <button
                      type="button"
                      disabled={studioUploadBusy}
                      onClick={() => openStudioFilePicker('referenceArt')}
                      onDragOver={(ev) => {
                        ev.preventDefault()
                        ev.stopPropagation()
                      }}
                      onDrop={(ev) => {
                        ev.preventDefault()
                        ev.stopPropagation()
                        const f = ev.dataTransfer.files?.[0]
                        void uploadStudioReferenceFile(f, 'referenceArt')
                      }}
                      className={cn(
                        'flex min-h-[100px] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-blue-900/55 bg-blue-950/15 px-3 py-6 text-xs text-blue-200/95 transition-colors hover:border-blue-700/65 hover:bg-blue-950/25',
                        studioUploadBusy && 'pointer-events-none opacity-60'
                      )}
                    >
                      {studioUploadBusy ? (
                        <Loader2 className="h-6 w-6 animate-spin" />
                      ) : (
                        <Upload className="h-7 w-7 text-blue-400" aria-hidden />
                      )}
                      Arraste ou{' '}
                      <span className="font-semibold text-blue-300 underline-offset-2">selecionar arte</span>
                    </button>
                  ) : (
                    <div className="relative overflow-hidden rounded-xl border border-blue-900/35 bg-black/40">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={referenceArtUrl} alt="" className="max-h-[180px] w-full object-contain" />
                      <div className="flex flex-wrap gap-2 border-t border-zinc-800/80 bg-zinc-950/80 px-2 py-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={studioUploadBusy}
                          onClick={() => openStudioFilePicker('referenceArt')}
                          className="border-blue-900/55 text-blue-200 hover:bg-blue-950/40"
                        >
                          Trocar
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setReferenceArtUrl(null)}
                          className="text-zinc-400 hover:text-red-300"
                        >
                          <X className="mr-1 h-4 w-4" />
                          Remover
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/50 p-4 space-y-2">
              <Label className="text-zinc-300">Perfil de marca (opcional)</Label>
              <p className="text-xs text-zinc-500">
                Refina cores e briefing em cima do cadastro da loja.{' '}
                <Link href="/studio/brands" className="text-amber-400/90 underline-offset-2 hover:underline">
                  Gerenciar perfis
                </Link>
              </p>
              <select
                value={brandProfileId ?? ''}
                onChange={(e) => {
                  const v = e.target.value.trim()
                  const next = v.length ? v : null
                  setBrandProfileId(next)
                  void fetch(`/api/tenant/studio/projects/${projectId}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ brandProfileId: next }),
                  }).catch(() => {})
                }}
                className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2 text-sm text-zinc-200 outline-none ring-blue-500/30 focus:ring-2"
              >
                <option value="">Só identidade da loja (padrão)</option>
                {brandProfiles.map((bp) => (
                  <option key={bp.id} value={bp.id}>
                    {bp.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <p className="text-sm font-medium text-zinc-200">Estilo do criativo</p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {[
                  { id: 'BRAND' as const, label: 'Marca' },
                  { id: 'GENERIC' as const, label: 'Genérico' },
                  { id: 'TEMPLATE' as const, label: 'Template' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStyleMode(opt.id)}
                    className={cn(
                      'rounded-xl border px-2 py-2.5 text-xs font-medium transition-colors',
                      styleMode === opt.id
                        ? 'border-blue-500/80 bg-blue-500/15 text-blue-300'
                        : 'border-zinc-800 bg-zinc-950/80 text-zinc-400 hover:border-zinc-600'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <StudioProductReferencePicker
              selectedIds={referenceProductIds}
              onChange={setReferenceProductIds}
              includeCatalogPrices={referenceProductIncludePrices}
              onIncludeCatalogPricesChange={setReferenceProductIncludePrices}
            />

            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <Label className="text-zinc-300 flex items-center gap-2">
                  <ImageIcon className="h-4 w-4 text-blue-500" aria-hidden />
                  Fotos e referências
                </Label>
                <span className="text-[11px] font-medium tabular-nums text-zinc-500">
                  {referencePhotoCount}/{STUDIO_MAX_REFERENCE_PHOTOS}
                </span>
              </div>
              <p className="text-xs text-zinc-500 mb-2">
                Até {STUDIO_MAX_REFERENCE_PHOTOS} imagens para orientar estilo, pratos ou ambiente. Quem marca
                &quot;Usar arte como referência&quot; envia primeiro a arte base; estas somam até o limite
                máximo conjunto (<strong className="text-zinc-400">5 imagens ao todo</strong> analisadas em
                sequência pelo sistema).
              </p>
              <div className="grid grid-cols-4 gap-2">
                {([0, 1, 2, 3] as const).map((slotIdx) => {
                  const url = photoSlots[slotIdx]
                  return (
                    <div key={slotIdx} className="relative aspect-square">
                      {url ? (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={url}
                            alt=""
                            className="h-full w-full rounded-xl border border-zinc-800 object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setPhotoSlots((prev) => {
                                const n = [...prev] as [string, string, string, string]
                                n[slotIdx] = ''
                                return n
                              })
                            }
                            className="absolute right-1 top-1 rounded-md bg-black/70 p-1 text-zinc-200 hover:bg-red-950/70 hover:text-white"
                            aria-label={`Remover referência ${slotIdx + 1}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={studioUploadBusy}
                          onClick={() => openStudioFilePicker(slotIdx)}
                          onDragOver={(ev) => {
                            ev.preventDefault()
                            ev.stopPropagation()
                          }}
                          onDrop={(ev) => {
                            ev.preventDefault()
                            ev.stopPropagation()
                            const f = ev.dataTransfer.files?.[0]
                            void uploadStudioReferenceFile(f, slotIdx)
                          }}
                          className={cn(
                            'flex h-full w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-zinc-700 bg-zinc-950/50 text-[10px] font-medium uppercase tracking-wide text-zinc-500 transition-colors hover:border-blue-900/65 hover:bg-blue-950/15 hover:text-blue-400',
                            studioUploadBusy && 'pointer-events-none opacity-60'
                          )}
                        >
                          {studioUploadBusy ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <span className="text-xl leading-none text-zinc-600">+</span>
                          )}
                          Adicionar
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            <div>
              <Label className="text-zinc-300">Orientação de design e cena</Label>
              <textarea
                value={sceneNotes}
                onChange={(e) => setSceneNotes(e.target.value)}
                rows={3}
                className="mt-1.5 w-full resize-none rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2 text-sm text-zinc-200 outline-none ring-blue-500/30 focus:ring-2"
              />
            </div>

            <div>
              <Label className="text-zinc-300">Texto da arte (não é prompt)</Label>
              <textarea
                value={artText}
                onChange={(e) => setArtText(e.target.value)}
                rows={3}
                placeholder="Descreva o criativo que quer (mensagem principal, nome do produto, preço especial…)"
                className="mt-1.5 w-full resize-none rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2 text-sm text-zinc-200 outline-none ring-blue-500/30 focus:ring-2 placeholder:text-zinc-600"
              />
            </div>

            <div>
              <Label className="mb-2 block text-zinc-300">Formato</Label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
                {ASPECT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAspectRatio(opt.id)}
                    className={cn(
                      'flex flex-col items-center rounded-xl border px-2 py-3 text-center transition-colors',
                      aspectRatio === opt.id
                        ? 'border-blue-500/85 bg-blue-500/10 text-blue-200'
                        : 'border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-zinc-700'
                    )}
                  >
                    <span className="text-[10px] uppercase tracking-wide">{opt.hint}</span>
                    <span className="mt-1 text-xs font-medium">{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/40 p-4">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={useTenantContext}
                  onChange={(e) => setUseTenantContext(e.target.checked)}
                  className="mt-1 accent-blue-600"
                />
                <div>
                  <span className="text-sm font-medium text-zinc-200">
                    Usar dados da loja e cardápio para criar
                  </span>
                  <p className="text-xs text-zinc-500">
                    Ligado: considera cardápio/promoções/campanhas da loja. Desligado: segue mais puro o
                    que você escreveu (estilo ChatGPT, com melhoria automática de prompt).
                  </p>
                </div>
              </label>
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={addLogo}
                  onChange={(e) => setAddLogo(e.target.checked)}
                  className="mt-1 accent-blue-600"
                />
                <div>
                  <span className="text-sm font-medium text-zinc-200">Adicionar logo no criativo</span>
                  <p className="text-xs text-zinc-500">
                    Após gerar em HD, a plataforma <strong className="text-zinc-400">cola automaticamente</strong>{' '}
                    a logo que você cadastrou em Perfil sobre o canto inferior direito. Ative apenas se já tiver
                    enviado a imagem oficial da marca.
                  </p>
                </div>
              </label>
              <label
                className={cn(
                  'flex cursor-pointer items-start gap-3',
                  !hasVisualRefs && 'opacity-50 pointer-events-none'
                )}
              >
                <input
                  type="checkbox"
                  disabled={!hasVisualRefs}
                  checked={referencePoseFreedom}
                  onChange={(e) => setReferencePoseFreedom(e.target.checked)}
                  className="mt-1 accent-blue-600"
                />
                <div>
                  <span className="text-sm font-medium text-zinc-200">Permitir mudar pose e expressões</span>
                  <p className="text-xs text-zinc-500">
                    {hasVisualRefs
                      ? 'Só faz sentido com pessoas/personagens nas referências — o modelo poderá reposicionar o olhar quando couber ao pedido.'
                      : 'Carregue referências primeiro para usar esta opção.'}
                  </p>
                </div>
              </label>
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={trafficMargin}
                  onChange={(e) => setTrafficMargin(e.target.checked)}
                  className="mt-1 accent-blue-600"
                />
                <div>
                  <span className="text-sm font-medium text-zinc-200">Margem inferior para Tráfego Pago</span>
                  <p className="text-xs text-zinc-500">Reserva espaço para botões de anúncio.</p>
                </div>
              </label>
            </div>

            <Button
              type="button"
              onClick={handleGenerate}
              disabled={generating || outOfGenerations}
              className="w-full rounded-xl border border-blue-500/40 bg-gradient-to-r from-blue-600 to-blue-500 py-6 text-base font-semibold text-white shadow-[0_0_24px_-6px_rgba(37,99,235,0.5)] hover:from-blue-500 hover:to-blue-500 disabled:opacity-50"
            >
              <Wand2 className="mr-2 h-5 w-5" />
              {generating
                ? 'Gerando…'
                : outOfGenerations
                  ? 'Sem créditos'
                  : 'Gerar imagem (1 grátis ou 1 crédito)'}
            </Button>
            <p className="text-center text-[11px] text-zinc-600">
              O rascunho do formulário é salvo automaticamente no projeto.
            </p>
          </div>
        </section>

        <section className="relative flex min-h-[50vh] flex-1 flex-col bg-[#09090b]">
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.35]"
            style={{
              backgroundImage:
                'radial-gradient(circle at 1px 1px, rgb(63 63 70 / 0.4) 1px, transparent 0)',
              backgroundSize: '22px 22px',
            }}
          />
          <div className="relative flex flex-1 flex-col items-center justify-center p-6 lg:p-10">
            {/* Preview container — sempre no aspect-ratio correto do formato escolhido */}
            <div
              className={cn(
                'relative w-full overflow-hidden rounded-2xl border shadow-2xl',
                generating || previewUrl ? 'border-zinc-800' : 'border-zinc-800/50 border-dashed',
                aspectRatio === '16:9' && 'aspect-video max-w-3xl',
                aspectRatio === '1:1' && 'aspect-square max-w-[320px]',
                aspectRatio === '4:5' && 'aspect-[4/5] max-w-[300px]',
                aspectRatio === '9:16' && 'aspect-[9/16] max-w-[280px]'
              )}
            >
              {generating ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-900">
                  <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-blue-950/50 via-zinc-900/80 to-zinc-950" />
                  <div className="absolute inset-x-0 top-0 h-[55%] animate-[shimmer_2s_infinite] bg-gradient-to-b from-blue-900/10 via-blue-800/5 to-transparent" />
                  <div className="relative z-10 flex flex-col items-center gap-3">
                    <Wand2 className="h-8 w-8 text-blue-400 animate-bounce" />
                    <span className="text-sm font-medium text-blue-300">Gerando imagem…</span>
                    <span className="text-[11px] text-zinc-500">Aguarde alguns segundos</span>
                  </div>
                  <div className="absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-zinc-900/90 to-transparent" />
                </div>
              ) : previewUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={previewUrl} alt="Arte gerada" className="absolute inset-0 h-full w-full object-cover" />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-zinc-950">
                  <Wand2 className="h-10 w-10 text-zinc-700" aria-hidden />
                  <p className="text-center text-xs text-zinc-600 px-6">
                    Configure o criativo ao lado<br />e clique em{' '}
                    <strong className="text-zinc-500">Gerar imagem</strong>
                  </p>
                </div>
              )}
            </div>

            {/* Botões de ação — exibidos após gerar */}
            {previewUrl && !generating && (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleDownload()}
                  className="border-zinc-700 text-zinc-300 hover:bg-white/5 gap-1.5"
                >
                  <Download className="h-3.5 w-3.5" />
                  Baixar
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleGenerate()}
                  disabled={outOfGenerations}
                  className="border-zinc-700 text-zinc-300 hover:bg-white/5 gap-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Recriar
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleUseAsBase}
                  className="border-blue-900/60 text-blue-300 hover:bg-blue-950/30 gap-1.5"
                >
                  <Layers className="h-3.5 w-3.5" />
                  Usar como base
                </Button>
              </div>
            )}

            {/* Miniaturas de criativos anteriores */}
            {creativesChrono.length > 0 && (
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {creativesChrono.map((c, revIdx) => {
                  const actualIndex = creatives.length - 1 - revIdx
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setThumbIndex(actualIndex)}
                      className={cn(
                        'rounded-lg border px-3 py-1 text-xs transition-colors',
                        idx === actualIndex
                          ? 'border-blue-500 bg-blue-500/10 text-blue-200'
                          : 'border-zinc-800 text-zinc-500 hover:border-zinc-600'
                      )}
                    >
                      Arte {creatives.length - revIdx}{' · '}
                      {new Date(c.createdAt).toLocaleTimeString('pt-BR', {
                        timeZone: 'America/Sao_Paulo',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </>
  )
}
