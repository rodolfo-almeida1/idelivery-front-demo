'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import NextImage from 'next/image'
import { Eye, Image as ImageIcon, Loader2, Plus, Shield, Phone, Sparkles, Play, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PanelSwitch } from '@/components/tenant/marketing/PanelSwitch'
import { DispatchPreviewModal } from '@/components/tenant/marketing/DispatchPreviewModal'
import { toast } from '@/hooks/useToast'
import { tenantPanelAccent } from '@/lib/tenant/tenant-panel-styles'
import { cn } from '@/lib/utils'
import { DispatchIntervalSelector } from '@/components/tenant/marketing/DispatchIntervalSelector'
import {
  DEFAULT_DISPATCH_MESSAGE_INTERVAL_SECONDS,
  type DispatchMessageIntervalSeconds,
} from '@/lib/marketing/disparos-safety'
import {
  SCHEDULED_AUDIENCE_OPTIONS,
  SCHEDULED_CONTENT_MODE_OPTIONS,
  type ScheduledCampaignAudience,
  type ScheduledCampaignContentMode,
  validateScheduledCampaignInput,
} from '@/lib/marketing/scheduled-campaign-types'

type Campaign = {
  id: string
  name: string
  status: string
  sentCount: number
  scheduledAt: string | null
  message: string
  imageUrl: string | null
  contentMode: string
  audienceSegment: string
}

const defaultForm = {
  name: '',
  message: '',
  scheduledAt: '',
  imageUrl: null as string | null,
  contentMode: 'TEXT' as ScheduledCampaignContentMode,
  audienceSegment: 'ALL' as ScheduledCampaignAudience,
}

export function DisparosProgramadosClient() {
  const [spamEnabled, setSpamEnabled] = useState(true)
  const [spamDays, setSpamDays] = useState(7)
  const [messageIntervalSeconds, setMessageIntervalSeconds] =
    useState<DispatchMessageIntervalSeconds>(DEFAULT_DISPATCH_MESSAGE_INTERVAL_SECONDS)
  const [reachable, setReachable] = useState(0)
  const [audienceCount, setAudienceCount] = useState(0)
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState(defaultForm)
  const [useAi, setUseAi] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [startingId, setStartingId] = useState<string | null>(null)
  const [cancellingId, setCancellingId] = useState<string | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewCampaign, setPreviewCampaign] = useState<Campaign | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const loadSettings = useCallback(async () => {
    const res = await fetch('/api/marketing/smart-campaigns')
    const data = await res.json()
    if (res.ok && data.settings) {
      setSpamEnabled(Boolean(data.settings.spamControlEnabled))
      setSpamDays(Number(data.settings.spamControlDays) || 7)
      const sec = Number(data.settings.messageIntervalSeconds)
      if (sec === 15 || sec === 30 || sec === 45) setMessageIntervalSeconds(sec)
    }
  }, [])

  const loadCampaigns = useCallback(async () => {
    const [campRes, statsRes] = await Promise.all([
      fetch('/api/marketing/promotional-campaigns'),
      fetch('/api/marketing/disparos/stats?type=scheduled'),
    ])
    const campData = await campRes.json()
    const statsData = await statsRes.json()
    if (campRes.ok) setCampaigns(campData.campaigns || [])
    if (statsRes.ok) setReachable(Number(statsData.reachableContacts || 0))
  }, [])

  const loadAudienceCount = useCallback(async (segment: ScheduledCampaignAudience) => {
    const res = await fetch(`/api/marketing/disparos/audience?segment=${segment}`)
    const data = await res.json()
    if (res.ok) setAudienceCount(Number(data.total || 0))
  }, [])

  useEffect(() => {
    void loadSettings()
    void loadCampaigns()
  }, [loadSettings, loadCampaigns])

  useEffect(() => {
    if (!modalOpen) return
    void loadAudienceCount(form.audienceSegment)
  }, [modalOpen, form.audienceSegment, loadAudienceCount])

  const saveSettings = async (patch: {
    spamControlEnabled?: boolean
    spamControlDays?: number
    messageIntervalSeconds?: DispatchMessageIntervalSeconds
  }) => {
    const res = await fetch('/api/marketing/smart-campaigns', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
    if (res.ok) {
      const title = patch.messageIntervalSeconds != null ? 'Intervalo salvo' : 'Controle de spam salvo'
      toast({ title, variant: 'success' })
    }
  }

  const uploadImage = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: 'Arquivo muito grande. Máximo 5MB.', variant: 'destructive' })
      return
    }
    setUploadingImage(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('type', 'tenant')
      const res = await fetch('/api/upload', { method: 'POST', body: formData })
      const data = await res.json()
      if (!res.ok || !data.url) throw new Error(data.error)
      setForm((f) => ({ ...f, imageUrl: data.url }))
      toast({ title: 'Imagem enviada', variant: 'success' })
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao enviar imagem',
        variant: 'destructive',
      })
    } finally {
      setUploadingImage(false)
    }
  }

  const createCampaign = async () => {
    if (!form.name.trim()) {
      toast({ title: 'Informe o nome da campanha', variant: 'destructive' })
      return
    }
    const validationError = validateScheduledCampaignInput({
      contentMode: form.contentMode,
      message: useAi && (form.contentMode === 'TEXT' || form.contentMode === 'IMAGE_TEXT') ? 'placeholder' : form.message,
      imageUrl: form.imageUrl,
    })
    if (validationError && !(useAi && (form.contentMode === 'TEXT' || form.contentMode === 'IMAGE_TEXT'))) {
      toast({ title: validationError, variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/marketing/promotional-campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          message: useAi ? '' : form.message,
          generateWithAi: useAi,
          scheduledAt: form.scheduledAt || null,
          contentMode: form.contentMode,
          audienceSegment: form.audienceSegment,
          imageUrl: form.imageUrl,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      toast({ title: 'Disparo criado', variant: 'success' })
      setModalOpen(false)
      setForm(defaultForm)
      setUseAi(true)
      void loadCampaigns()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao criar',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const cancelCampaign = async (id: string) => {
    setCancellingId(id)
    try {
      const res = await fetch(`/api/marketing/promotional-campaigns/${id}/cancel`, {
        method: 'POST',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      toast({ title: 'Disparo cancelado', variant: 'success' })
      void loadCampaigns()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao cancelar',
        variant: 'destructive',
      })
    } finally {
      setCancellingId(null)
    }
  }

  const startCampaign = async (id: string) => {
    setStartingId(id)
    try {
      const res = await fetch(`/api/marketing/promotional-campaigns/${id}/start`, {
        method: 'POST',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      toast({
        title: 'Disparo iniciado',
        description: data.message || 'Os envios começaram em segundo plano. Acompanhe na lista abaixo.',
        variant: 'success',
      })
      setPreviewOpen(false)
      setPreviewCampaign(null)
      void loadCampaigns()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao disparar',
        variant: 'destructive',
      })
    } finally {
      setStartingId(null)
    }
  }

  const audienceLabel = (segment: string) =>
    SCHEDULED_AUDIENCE_OPTIONS.find((o) => o.value === segment)?.label ?? segment

  const contentModeLabel = (mode: string) =>
    SCHEDULED_CONTENT_MODE_OPTIONS.find((o) => o.value === mode)?.label ?? mode

  const statusLabel: Record<string, string> = {
    DRAFT: 'Rascunho',
    SCHEDULED: 'Agendado',
    RUNNING: 'Enviando',
    COMPLETED: 'Concluído',
    CANCELLED: 'Cancelado',
  }

  const showMessageField =
    !useAi && (form.contentMode === 'TEXT' || form.contentMode === 'IMAGE_TEXT')
  const showImageField = form.contentMode === 'IMAGE' || form.contentMode === 'IMAGE_TEXT'

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <p className="max-w-2xl text-sm text-gray-600 dark:text-gray-400">
          Escolha o público, o tipo de conteúdo (texto, imagem ou ambos), visualize o preview e dispare
          com proteção anti-spam. Mensagens só saem entre 9h e 20h (Brasília).
        </p>
        <Button className={tenantPanelAccent.btnPrimary} onClick={() => setModalOpen(true)}>
          <Plus className="mr-1.5 h-4 w-4" />
          Novo disparo
        </Button>
      </div>

      <DispatchIntervalSelector
        value={messageIntervalSeconds}
        onChange={(sec) => {
          setMessageIntervalSeconds(sec)
          void saveSettings({ messageIntervalSeconds: sec })
        }}
      />

      <div className="rounded-xl border border-gray-200 p-5 dark:border-gray-700 dark:bg-gray-900/30">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex gap-3">
            <Shield className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
            <div>
              <p className="font-semibold text-gray-900 dark:text-white">Controle de Spam</p>
              <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
                Intervalo mínimo entre campanhas para o mesmo cliente (recomendado: 7 dias).
              </p>
              {spamEnabled && (
                <div className="mt-3 flex items-center gap-2">
                  <Label htmlFor="spam-days" className="text-xs">
                    Dias
                  </Label>
                  <Input
                    id="spam-days"
                    type="number"
                    min={1}
                    max={30}
                    value={spamDays}
                    onChange={(e) => setSpamDays(Number(e.target.value))}
                    onBlur={() => void saveSettings({ spamControlEnabled: true, spamControlDays: spamDays })}
                    className="max-w-[80px] dark:bg-gray-800"
                  />
                </div>
              )}
            </div>
          </div>
          <PanelSwitch
            id="spam-control"
            checked={spamEnabled}
            onChange={(v) => {
              setSpamEnabled(v)
              void saveSettings({ spamControlEnabled: v, spamControlDays: spamDays })
            }}
            label={spamEnabled ? 'Ativado' : 'Desativado'}
          />
        </div>
        <div className="mt-4 flex items-center gap-2 border-t border-gray-100 pt-4 dark:border-gray-800">
          <Phone className="h-4 w-4 text-gray-500" />
          <span className="text-sm text-gray-600 dark:text-gray-400">Contatos alcançáveis:</span>
          <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-sm font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
            {reachable}
          </span>
        </div>
      </div>

      {campaigns.length === 0 ? (
        <p className="py-16 text-center text-sm text-gray-500">Nenhum disparo criado ainda</p>
      ) : (
        <ul className="space-y-3">
          {campaigns.map((c) => (
            <li
              key={c.id}
              className="flex flex-col gap-3 rounded-xl border border-gray-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-gray-700"
            >
              <div>
                <p className="font-medium text-gray-900 dark:text-white">{c.name}</p>
                <p className="text-xs text-gray-500">
                  {statusLabel[c.status] || c.status} · {c.sentCount} envios ·{' '}
                  {audienceLabel(c.audienceSegment || 'ALL')} · {contentModeLabel(c.contentMode || 'TEXT')}
                  {c.scheduledAt &&
                    ` · agendado ${new Date(c.scheduledAt).toLocaleString('pt-BR')}`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setPreviewCampaign(c)
                    setPreviewOpen(true)
                  }}
                >
                  <Eye className="mr-1 h-3 w-3" />
                  Preview
                </Button>
                {['DRAFT', 'SCHEDULED'].includes(c.status) && (
                  <>
                    <Button
                      size="sm"
                      className={tenantPanelAccent.btnPrimary}
                      disabled={startingId === c.id}
                      onClick={() => {
                        setPreviewCampaign(c)
                        setPreviewOpen(true)
                      }}
                    >
                      {startingId === c.id ? (
                        <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                      ) : (
                        <Play className="mr-1 h-3 w-3" />
                      )}
                      Disparar agora
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={cancellingId === c.id}
                      onClick={() => void cancelCampaign(c.id)}
                    >
                      {cancellingId === c.id ? (
                        <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                      ) : (
                        <X className="mr-1 h-3 w-3" />
                      )}
                      Cancelar
                    </Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-xl dark:border-gray-700 dark:bg-gray-900">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">Novo disparo</h3>
            <div className="mt-4 space-y-4">
              <div>
                <Label htmlFor="camp-name">Nome da campanha</Label>
                <Input
                  id="camp-name"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="mt-1 dark:bg-gray-800"
                />
              </div>

              <div>
                <Label>Público-alvo</Label>
                <select
                  className="mt-1 w-full rounded-md border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-800"
                  value={form.audienceSegment}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      audienceSegment: e.target.value as ScheduledCampaignAudience,
                    }))
                  }
                >
                  {SCHEDULED_AUDIENCE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-blue-600 dark:text-blue-400">
                  {audienceCount} contato(s) elegível(is) neste segmento
                </p>
              </div>

              <div>
                <Label>Tipo de conteúdo</Label>
                <div className="mt-2 grid gap-2">
                  {SCHEDULED_CONTENT_MODE_OPTIONS.map((opt) => (
                    <label
                      key={opt.value}
                      className={cn(
                        'flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm',
                        form.contentMode === opt.value
                          ? 'border-blue-500 bg-blue-50 dark:border-blue-600 dark:bg-blue-950/30'
                          : 'border-gray-200 dark:border-gray-700'
                      )}
                    >
                      <input
                        type="radio"
                        name="contentMode"
                        checked={form.contentMode === opt.value}
                        onChange={() => setForm((f) => ({ ...f, contentMode: opt.value }))}
                        className="mt-0.5"
                      />
                      <span>
                        <span className="font-medium">{opt.label}</span>
                        <span className="mt-0.5 block text-xs text-gray-500">{opt.description}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {showImageField && (
                <div>
                  <Label>Imagem</Label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) void uploadImage(file)
                      e.target.value = ''
                    }}
                  />
                  {form.imageUrl ? (
                    <div className="mt-2 flex items-center gap-3">
                      <div className="relative h-16 w-16 overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
                        <NextImage
                          src={form.imageUrl}
                          alt="Imagem do disparo"
                          fill
                          sizes="64px"
                          className="object-cover"
                          unoptimized
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={uploadingImage}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        Trocar imagem
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setForm((f) => ({ ...f, imageUrl: null }))}
                      >
                        Remover
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-2"
                      disabled={uploadingImage}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      {uploadingImage ? (
                        <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                      ) : (
                        <ImageIcon className="mr-1 h-3 w-3" />
                      )}
                      Adicionar imagem
                    </Button>
                  )}
                </div>
              )}

              {(form.contentMode === 'TEXT' || form.contentMode === 'IMAGE_TEXT') && (
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={useAi}
                    onChange={(e) => setUseAi(e.target.checked)}
                    className="rounded text-blue-600"
                  />
                  <Sparkles className="h-4 w-4 text-blue-600" />
                  Gerar mensagem com IA
                </label>
              )}

              {showMessageField && (
                <div>
                  <Label htmlFor="camp-msg">
                    {form.contentMode === 'IMAGE_TEXT' ? 'Legenda da imagem' : 'Mensagem'}
                  </Label>
                  <textarea
                    id="camp-msg"
                    rows={4}
                    value={form.message}
                    onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
                    className={cn(
                      'mt-1 w-full rounded-md border border-gray-200 px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-800'
                    )}
                  />
                </div>
              )}

              <div>
                <Label htmlFor="camp-schedule">Agendar (opcional)</Label>
                <Input
                  id="camp-schedule"
                  type="datetime-local"
                  value={form.scheduledAt}
                  onChange={(e) => setForm((f) => ({ ...f, scheduledAt: e.target.value }))}
                  className="mt-1 dark:bg-gray-800"
                />
              </div>
            </div>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => setModalOpen(false)}>
                Cancelar
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setPreviewCampaign({
                    id: 'draft',
                    name: form.name || 'Novo disparo',
                    status: 'DRAFT',
                    sentCount: 0,
                    scheduledAt: null,
                    message: form.message,
                    imageUrl: form.imageUrl,
                    contentMode: form.contentMode,
                    audienceSegment: form.audienceSegment,
                  })
                  setPreviewOpen(true)
                }}
              >
                <Eye className="mr-1 h-3 w-3" />
                Preview
              </Button>
              <Button
                className={tenantPanelAccent.btnPrimary}
                disabled={saving}
                onClick={() => void createCampaign()}
              >
                {saving ? 'Salvando...' : 'Criar disparo'}
              </Button>
            </div>
          </div>
        </div>
      )}

      <DispatchPreviewModal
        open={previewOpen}
        onClose={() => {
          setPreviewOpen(false)
          setPreviewCampaign(null)
        }}
        title={previewCampaign?.name ?? 'Disparo'}
        contentMode={normalizePreviewContentMode(previewCampaign?.contentMode)}
        message={previewCampaign?.message ?? ''}
        imageUrl={previewCampaign?.imageUrl}
        audienceLabel={
          previewCampaign ? audienceLabel(previewCampaign.audienceSegment || 'ALL') : undefined
        }
        audienceCount={previewCampaign?.id === 'draft' ? audienceCount : undefined}
        confirmLabel={
          previewCampaign && previewCampaign.id !== 'draft' && ['DRAFT', 'SCHEDULED'].includes(previewCampaign.status)
            ? 'Confirmar e disparar'
            : undefined
        }
        onConfirm={
          previewCampaign && previewCampaign.id !== 'draft' && ['DRAFT', 'SCHEDULED'].includes(previewCampaign.status)
            ? () => void startCampaign(previewCampaign.id)
            : undefined
        }
        confirming={Boolean(startingId)}
      />
    </div>
  )
}

function normalizePreviewContentMode(raw?: string | null): ScheduledCampaignContentMode {
  if (raw === 'IMAGE' || raw === 'IMAGE_TEXT') return raw
  return 'TEXT'
}
