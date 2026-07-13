'use client'

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { usePathname } from 'next/navigation'
import { Bot, Loader2, Mic, Send, Undo2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTenantId } from '@/contexts/TenantContext'
import { toast } from '@/hooks/useToast'

type OpsRole = 'user' | 'assistant' | 'status'

type OpsMessage = {
  id: string
  role: OpsRole
  text: string
}

type OperationPlan = {
  operationId: string
  intent: string
  summary: string
  actions: unknown[]
  confirmationText?: string
  operationIntentToken: string
  expiresAt: string
}

type PreviewPayload = {
  impactSummary: string
  warnings: string[]
  ambiguities: string[]
  affectedProducts: string[]
  plannedCreates?: string[]
  suggestedQuestions: string[]
  actionsDigest: string
}

type ParseResponse = {
  ok?: boolean
  plan?: OperationPlan
}

type PreviewResponse = {
  ok?: boolean
  preview?: PreviewPayload
}

type ExecuteResponse = {
  ok?: boolean
  operationId?: string
  report?: {
    summary: string
    changedProducts: string[]
    changedProductIds?: string[]
    deletedProducts?: string[]
    deletedProductIds?: string[]
  }
}

type UndoResponse = {
  ok?: boolean
  report?: {
    summary: string
  }
}

function buildConfirmationMessage(plan: OperationPlan, preview: PreviewPayload) {
  const lines: string[] = []
  lines.push((plan.confirmationText || plan.summary || 'Entendi sua solicitação.').trim())
  lines.push('')
  lines.push(`Prévia: ${preview.impactSummary}`)
  if (preview.affectedProducts?.length) {
    lines.push(`Produtos impactados: ${preview.affectedProducts.join(', ')}`)
  }
  if (preview.plannedCreates?.length) {
    lines.push(`Produtos que serão criados: ${preview.plannedCreates.join(', ')}`)
  }
  if (preview.warnings?.length) {
    lines.push(`Atenção: ${preview.warnings.join(' | ')}`)
  }
  if (preview.ambiguities?.length) {
    lines.push(`Preciso confirmar antes de aplicar: ${preview.ambiguities.join(' | ')}`)
  }
  lines.push('')
  lines.push('Se estiver correto, clique em "Confirmar e aplicar".')
  return lines.join('\n')
}

type BrowserSpeechRecognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  start: () => void
  stop: () => void
  onresult: ((event: any) => void) | null
  onerror: ((event: any) => void) | null
  onend: (() => void) | null
}

type BrowserSpeechRecognitionCtor = new () => BrowserSpeechRecognition

const STORAGE_KEY_BASE = 'ops-agent-widget-v1'

type FabPosition = {
  x: number
  y: number
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function getDefaultFabPosition(isDashboard: boolean): FabPosition {
  if (typeof window === 'undefined') return { x: 0, y: 0 }
  const size = window.innerWidth >= 640 ? 56 : 48
  const margin = 16
  const rightOffset = isDashboard ? (window.innerWidth >= 640 ? 96 : 80) : margin
  return {
    x: window.innerWidth - rightOffset - size,
    y: window.innerHeight - margin - size,
  }
}

export function FloatingOpsAgentWidget() {
  const pathname = usePathname() || ''
  const tenantId = useTenantId()
  const [open, setOpen] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [messages, setMessages] = useState<OpsMessage[]>([])
  const [loading, setLoading] = useState(false)
  const [pendingPlan, setPendingPlan] = useState<OperationPlan | null>(null)
  const [preview, setPreview] = useState<PreviewPayload | null>(null)
  const [lastOperationId, setLastOperationId] = useState<string | null>(null)
  const [voiceSupported, setVoiceSupported] = useState(false)
  const [voiceListening, setVoiceListening] = useState(false)
  const [fabPosition, setFabPosition] = useState<FabPosition | null>(null)
  const [viewport, setViewport] = useState({ w: 0, h: 0 })
  const speechRecognitionRef = useRef<BrowserSpeechRecognition | null>(null)
  const voiceChunksRef = useRef<string[]>([])
  const messagesEndRef = useRef<HTMLDivElement | null>(null)
  const fabRef = useRef<HTMLButtonElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const dragStateRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
    moved: boolean
  } | null>(null)

  const storageKey = useMemo(
    () => `${STORAGE_KEY_BASE}:${tenantId || 'unknown'}`,
    [tenantId]
  )

  const isDashboard = pathname === '/tenant-dashboard' || pathname.replace(/\/$/, '') === '/tenant-dashboard'
  const fabSize = viewport.w >= 640 ? 56 : 48
  const fabMargin = 8

  const appendMessage = (role: OpsRole, text: string) => {
    setMessages((prev) => [...prev, { id: `${role}-${Date.now()}-${Math.random()}`, role, text }])
  }

  const persistState = () => {
    if (typeof window === 'undefined') return
    const payload = {
      open,
      messages,
      pendingPlan,
      preview,
      lastOperationId,
      fabPosition,
      updatedAt: Date.now(),
    }
    window.localStorage.setItem(storageKey, JSON.stringify(payload))
  }

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const raw = window.localStorage.getItem(storageKey)
      if (!raw) return
      const parsed = JSON.parse(raw)
      if (typeof parsed.open === 'boolean') setOpen(parsed.open)
      if (Array.isArray(parsed.messages)) setMessages(parsed.messages as OpsMessage[])
      if (parsed.pendingPlan && typeof parsed.pendingPlan === 'object') {
        setPendingPlan(parsed.pendingPlan as OperationPlan)
      }
      if (parsed.preview && typeof parsed.preview === 'object') {
        setPreview(parsed.preview as PreviewPayload)
      }
      if (typeof parsed.lastOperationId === 'string') setLastOperationId(parsed.lastOperationId)
      if (parsed.fabPosition && typeof parsed.fabPosition === 'object') {
        const x = Number((parsed.fabPosition as any).x)
        const y = Number((parsed.fabPosition as any).y)
        if (Number.isFinite(x) && Number.isFinite(y)) {
          setFabPosition({ x, y })
        }
      }
    } catch {
      // ignore
    }
  }, [storageKey])

  useEffect(() => {
    persistState()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, messages, pendingPlan, preview, lastOperationId, fabPosition, storageKey])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, loading, preview])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const updateViewport = () => {
      const next = { w: window.innerWidth, h: window.innerHeight }
      setViewport(next)
      setFabPosition((prev) => {
        const fallback = getDefaultFabPosition(isDashboard)
        const current = prev || fallback
        const maxX = Math.max(fabMargin, next.w - fabSize - fabMargin)
        const maxY = Math.max(fabMargin, next.h - fabSize - fabMargin)
        return {
          x: clamp(current.x, fabMargin, maxX),
          y: clamp(current.y, fabMargin, maxY),
        }
      })
    }
    updateViewport()
    window.addEventListener('resize', updateViewport)
    return () => window.removeEventListener('resize', updateViewport)
  }, [isDashboard, fabMargin, fabSize])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const maybeCtor = (
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition
    ) as BrowserSpeechRecognitionCtor | undefined
    if (!maybeCtor) return

    const recognition = new maybeCtor()
    recognition.lang = 'pt-BR'
    recognition.continuous = true
    recognition.interimResults = false
    recognition.onresult = (event: any) => {
      const startIndex = typeof event?.resultIndex === 'number' ? event.resultIndex : 0
      const chunks: string[] = []
      for (let i = startIndex; i < event.results.length; i += 1) {
        const transcript = event.results?.[i]?.[0]?.transcript
        if (typeof transcript === 'string' && transcript.trim()) {
          chunks.push(transcript.trim())
        }
      }
      if (chunks.length) {
        voiceChunksRef.current = [...voiceChunksRef.current, ...chunks]
      }
    }
    recognition.onerror = () => {
      setVoiceListening(false)
    }
    recognition.onend = () => {
      setVoiceListening(false)
      const spoken = voiceChunksRef.current.join(' ').trim()
      voiceChunksRef.current = []
      if (!spoken) return
      setPrompt((prev) => `${prev}${prev ? ' ' : ''}${spoken}`.trim())
    }
    speechRecognitionRef.current = recognition
    setVoiceSupported(true)

    return () => {
      try {
        recognition.stop()
      } catch {
        // ignore
      }
      speechRecognitionRef.current = null
      setVoiceListening(false)
    }
  }, [])

  useEffect(() => {
    if (!open || typeof window === 'undefined') return

    const handleOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (fabRef.current?.contains(target)) return
      if (panelRef.current?.contains(target)) return
      setOpen(false)
    }

    window.addEventListener('pointerdown', handleOutsidePointerDown)
    return () => {
      window.removeEventListener('pointerdown', handleOutsidePointerDown)
    }
  }, [open])

  const runParseAndPreview = async (text: string) => {
    setLoading(true)
    try {
      appendMessage('user', text)
      setPrompt('')

      const parseRes = await fetch('/api/ai/ops-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'parse', command: text }),
      })
      const parseData = (await parseRes.json().catch(() => ({}))) as ParseResponse & { error?: string }
      if (!parseRes.ok || !parseData?.plan) {
        throw new Error(parseData?.error || 'Não consegui interpretar seu pedido agora.')
      }
      setPendingPlan(parseData.plan)

      const previewRes = await fetch('/api/ai/ops-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'preview', plan: parseData.plan }),
      })
      const previewData = (await previewRes.json().catch(() => ({}))) as PreviewResponse & { error?: string }
      if (!previewRes.ok || !previewData?.preview) {
        throw new Error(previewData?.error || 'Não consegui gerar a prévia de impacto.')
      }
      setPreview(previewData.preview)
      appendMessage('assistant', buildConfirmationMessage(parseData.plan, previewData.preview))
    } catch (error: any) {
      appendMessage('status', error?.message || 'Falha ao processar comando.')
    } finally {
      setLoading(false)
    }
  }

  const confirmExecution = async () => {
    if (!pendingPlan) return
    setLoading(true)
    try {
      const idempotencyKey = `ops-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const res = await fetch('/api/ai/ops-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'execute',
          plan: pendingPlan,
          operationIntentToken: pendingPlan.operationIntentToken,
          idempotencyKey,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as ExecuteResponse & { error?: string }
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Não foi possível aplicar as alterações.')
      }
      setLastOperationId(data.operationId || null)
      appendMessage('assistant', data.report?.summary || 'Alterações aplicadas com sucesso.')
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('ops-agent-products-updated', {
            detail: {
              changedProductIds: data.report?.changedProductIds || [],
              deletedProductIds: data.report?.deletedProductIds || [],
              changedProducts: data.report?.changedProducts || [],
              deletedProducts: data.report?.deletedProducts || [],
              operationId: data.operationId || null,
            },
          })
        )
      }
      setPendingPlan(null)
      setPreview(null)
      toast({ title: 'Agente aplicado', description: 'Alterações do dia executadas com segurança.', variant: 'success' })
    } catch (error: any) {
      appendMessage('status', error?.message || 'Falha ao confirmar operação.')
    } finally {
      setLoading(false)
    }
  }

  const undoLastOperation = async () => {
    if (!lastOperationId) return
    setLoading(true)
    try {
      const res = await fetch('/api/ai/ops-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'undo', operationId: lastOperationId }),
      })
      const data = (await res.json().catch(() => ({}))) as UndoResponse & { error?: string }
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Não foi possível desfazer a última operação.')
      }
      appendMessage('assistant', data.report?.summary || 'Última operação desfeita com sucesso.')
      setLastOperationId(null)
    } catch (error: any) {
      appendMessage('status', error?.message || 'Falha ao desfazer operação.')
    } finally {
      setLoading(false)
    }
  }

  const toggleVoiceInput = () => {
    const recognition = speechRecognitionRef.current
    if (!recognition) return
    if (voiceListening) {
      try {
        recognition.stop()
      } catch {
        // ignore
      }
      setVoiceListening(false)
      return
    }
    voiceChunksRef.current = []
    try {
      recognition.start()
      setVoiceListening(true)
    } catch {
      setVoiceListening(false)
    }
  }

  const clearConversation = () => {
    setMessages([])
    setPendingPlan(null)
    setPreview(null)
    setLastOperationId(null)
  }

  const handleFabPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!fabPosition) return
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: fabPosition.x,
      originY: fabPosition.y,
      moved: false,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handleFabPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      drag.moved = true
    }
    const maxX = Math.max(fabMargin, viewport.w - fabSize - fabMargin)
    const maxY = Math.max(fabMargin, viewport.h - fabSize - fabMargin)
    setFabPosition({
      x: clamp(drag.originX + dx, fabMargin, maxX),
      y: clamp(drag.originY + dy, fabMargin, maxY),
    })
  }

  const handleFabPointerUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    event.currentTarget.releasePointerCapture(event.pointerId)
    dragStateRef.current = null
    if (!drag.moved) {
      setOpen((prev) => !prev)
    }
  }

  const panelWidth = Math.min(448, Math.max(320, viewport.w - 16))
  const panelMaxHeight = Math.min(560, Math.max(360, viewport.h - 16))
  const panelX = fabPosition
    ? clamp(fabPosition.x + fabSize - panelWidth, 8, Math.max(8, viewport.w - panelWidth - 8))
    : 8
  const panelY = fabPosition
    ? clamp(
        fabPosition.y + fabSize / 2 - panelMaxHeight / 2,
        8,
        Math.max(8, viewport.h - panelMaxHeight - 8)
      )
    : 8

  return (
    <>
      <button
        ref={fabRef}
        type="button"
        onPointerDown={handleFabPointerDown}
        onPointerMove={handleFabPointerMove}
        onPointerUp={handleFabPointerUp}
        onPointerCancel={handleFabPointerUp}
        className="fixed z-[65] h-12 w-12 sm:h-14 sm:w-14 rounded-full bg-gradient-to-br from-indigo-500 via-violet-600 to-blue-600 text-white shadow-xl hover:brightness-110 transition-all flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
        style={{
          left: `${fabPosition?.x ?? 16}px`,
          top: `${fabPosition?.y ?? 16}px`,
        }}
        aria-label={open ? 'Fechar agente operacional' : 'Abrir agente operacional'}
        title="Agente IA operacional (arrastável)"
      >
        {open ? <X className="h-5 w-5 sm:h-6 sm:w-6" /> : <Bot className="h-6 w-6 sm:h-7 sm:w-7" />}
      </button>

      {open ? (
        <div
          ref={panelRef}
          className="fixed z-[64] rounded-2xl border border-slate-700 bg-slate-900/95 shadow-2xl backdrop-blur"
          style={{
            left: `${panelX}px`,
            top: `${panelY}px`,
            width: `${panelWidth}px`,
            maxHeight: `${panelMaxHeight}px`,
            maxWidth: 'calc(100vw - 1rem)',
          }}
        >
          <div className="border-b border-slate-700 px-3 py-2 flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-white">Agente Diário</p>
              <p className="text-[11px] text-slate-400">Comandos rápidos de operação do cardápio</p>
            </div>
            <Button type="button" size="sm" variant="ghost" onClick={clearConversation}>
              Limpar
            </Button>
          </div>

          <div className="max-h-[45vh] overflow-y-auto px-3 pb-2 space-y-2">
            {messages.length === 0 ? (
              <p className="text-xs text-slate-400">
                Descreva ações como: “Frango em falta, retire da Marmita M e G”.
              </p>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-xl px-3 py-2 text-xs whitespace-pre-line ${
                    msg.role === 'user'
                      ? 'bg-indigo-600 text-white ml-6'
                      : msg.role === 'status'
                        ? 'bg-amber-950/40 border border-amber-800/60 text-amber-200'
                        : 'bg-slate-800 border border-slate-700 text-slate-100 mr-6'
                  }`}
                >
                  {msg.text}
                </div>
              ))
            )}
            {preview ? (
              <div className="rounded-xl border border-emerald-800/70 bg-emerald-950/30 px-3 py-2 text-[11px] text-emerald-100 space-y-1">
                <p className="font-semibold">Prévia de impacto</p>
                <p>{preview.impactSummary}</p>
                {preview.suggestedQuestions?.length ? (
                  <p>Pontos de confirmação: {preview.suggestedQuestions.join(' | ')}</p>
                ) : null}
              </div>
            ) : null}
            <div ref={messagesEndRef} />
          </div>

          <div className="border-t border-slate-700 p-2 space-y-2">
            {pendingPlan ? (
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={confirmExecution} disabled={loading}>
                  Confirmar e aplicar
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setPendingPlan(null)} disabled={loading}>
                  Ajustar comando
                </Button>
                {lastOperationId ? (
                  <Button type="button" size="sm" variant="outline" onClick={undoLastOperation} disabled={loading}>
                    <Undo2 className="h-4 w-4 mr-1" />
                    Desfazer última
                  </Button>
                ) : null}
              </div>
            ) : null}

            <div className="flex items-end gap-2">
              <textarea
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                rows={2}
                className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                placeholder="Ex.: Coca-Cola em falta, deixe indisponível."
              />
              {voiceSupported ? (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={toggleVoiceInput}
                  className={`h-9 w-9 border border-slate-600 bg-slate-800 text-slate-100 ${voiceListening ? 'border-rose-500 text-rose-300' : ''}`}
                  title={voiceListening ? 'Parar gravação' : 'Falar com voz'}
                >
                  <Mic className="h-5 w-5" />
                </Button>
              ) : null}
              <Button
                type="button"
                size="icon"
                onClick={() => {
                  const text = prompt.trim()
                  if (!text || loading) return
                  void runParseAndPreview(text)
                }}
                disabled={loading || prompt.trim().length < 4}
                className="h-9 w-9 bg-indigo-600 hover:bg-indigo-700"
                title="Enviar comando"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}

