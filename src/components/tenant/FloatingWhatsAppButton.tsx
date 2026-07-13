'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { MessageCircle, X, CheckCircle2, Settings, RefreshCw, Send, Bell, BellOff, Bot } from 'lucide-react'
import { formatDateTime } from '@/lib/utils/format'
import { WHATSAPP_HANDOFF_OPEN_INBOX_EVENT } from '@/lib/tenant/panel-attention-events'

type LoadInboxOpts = { conversationId?: string | null; contactId?: string | null }

/** `false` = widget flutuante do inbox oculto no painel do tenant (reative quando estiver pronto). */
export const FLOATING_WHATSAPP_INBOX_ENABLED = false

const STATUS_REFRESH_MS = 60000
const INBOX_REFRESH_MS = 7000
const INBOX_SOUND_KEY = 'idelivery-whatsapp-inbox-sound-enabled'
const WHATSAPP_FAB_POS_KEY = 'idelivery-whatsapp-fab-pos-v1'

type FabPosition = {
  x: number
  y: number
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function getDefaultFabPosition(): FabPosition {
  if (typeof window === 'undefined') return { x: 0, y: 0 }
  const size = window.innerWidth >= 640 ? 56 : 48
  const margin = 16
  return {
    x: window.innerWidth - margin - size,
    y: window.innerHeight - margin - size,
  }
}

type SessionCheckResponse = {
  success?: boolean
  data?: {
    status?: string
    sessionId?: string
  }
}

type TenantSettingsResponse = {
  whatsappEnabled?: boolean
  whatsappBotActive?: boolean
  whatsappClientId?: string | null
  whatsappBotToken?: string | null
}

type Conversation = {
  id: string
  contactId: string
  contactPhone?: string | null
  contactName?: string | null
  avatarUrl?: string | null
  lastMessageText?: string | null
  lastMessageAt: string
  unreadCount: number
  isArchived?: boolean
  tags?: string[]
  awaitingResponse?: boolean
  waitingSince?: string | null
}

type ConversationMessage = {
  id: string
  direction: 'IN' | 'OUT' | string
  body: string
  createdAt: string
}

type InboxResponse = {
  conversations: Conversation[]
  selectedConversationId: string | null
  messages: ConversationMessage[]
}

const QUICK_REPLIES = [
  'Olá! Como posso te ajudar agora?',
  'Segue nosso cardápio atualizado: 😊',
  'Seu pedido já está em preparo e em breve envio atualização.',
  'Pode me confirmar o endereço completo, por favor?',
  'Recebido! Já estou verificando e te retorno em instantes.',
]

const PRODUCTIVITY_TAGS = ['Novo', 'Pagamento', 'Entrega', 'Suporte', 'Urgente']

function formatContactLabel(conversation: Conversation) {
  if (conversation.contactName?.trim()) return conversation.contactName.trim()
  if (conversation.contactPhone) return conversation.contactPhone
  return conversation.contactId
}

function renderAvatar(conversation: Conversation, className = 'h-9 w-9') {
  const label = formatContactLabel(conversation)
  const initial = label?.trim()?.charAt(0)?.toUpperCase() || '?'
  if (conversation.avatarUrl) {
    return (
      <img
        src={conversation.avatarUrl}
        alt={label}
        className={`${className} rounded-full object-cover border border-gray-200 dark:border-gray-700`}
      />
    )
  }
  return (
    <div className={`${className} rounded-full bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300 font-semibold flex items-center justify-center border border-gray-200 dark:border-gray-700`}>
      {initial}
    </div>
  )
}

function getSlaInfo(conversation: Conversation): { label: string; tone: string } | null {
  if (!conversation.awaitingResponse || !conversation.waitingSince) return null
  const elapsedMs = Date.now() - new Date(conversation.waitingSince).getTime()
  const elapsedMin = Math.max(1, Math.floor(elapsedMs / 60000))
  if (elapsedMin >= 20) {
    return { label: `${elapsedMin}m sem resposta`, tone: 'text-red-600 dark:text-red-400' }
  }
  if (elapsedMin >= 10) {
    return { label: `${elapsedMin}m sem resposta`, tone: 'text-amber-600 dark:text-amber-400' }
  }
  return { label: `${elapsedMin}m aguardando`, tone: 'text-blue-600 dark:text-blue-400' }
}

export function FloatingWhatsAppButton() {
  const [visible, setVisible] = useState(false)
  const [open, setOpen] = useState(false)
  const [checking, setChecking] = useState(false)
  const [statusText, setStatusText] = useState('Conectado')
  const [botActive, setBotActive] = useState(true)
  const [togglingBot, setTogglingBot] = useState(false)

  const [loadingInbox, setLoadingInbox] = useState(false)
  const [sending, setSending] = useState(false)
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ConversationMessage[]>([])
  const [draftMessage, setDraftMessage] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [viewMode, setViewMode] = useState<'open' | 'archived'>('open')
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [sortMode, setSortMode] = useState<'recent' | 'sla'>('recent')
  const [highlightedConversationId, setHighlightedConversationId] = useState<string | null>(null)
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [fabPosition, setFabPosition] = useState<FabPosition | null>(null)
  const [viewport, setViewport] = useState({ w: 0, h: 0 })
  const highlightTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dragStateRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
    moved: boolean
  } | null>(null)
  const fabSize = viewport.w >= 640 ? 56 : 48
  const fabMargin = 8

  const selectedConversation = useMemo(
    () => conversations.find((c) => c.id === selectedConversationId) ?? null,
    [conversations, selectedConversationId]
  )

  const unreadTotal = useMemo(
    () => conversations.reduce((sum, conversation) => sum + (conversation.unreadCount || 0), 0),
    [conversations]
  )

  const filteredConversations = useMemo(() => {
    const query = searchTerm.trim().toLowerCase()
    if (!query) return conversations
    return conversations.filter((conversation) => {
      const name = (conversation.contactName || '').toLowerCase()
      const phone = (conversation.contactPhone || '').toLowerCase()
      const contactId = (conversation.contactId || '').toLowerCase()
      const lastMessage = (conversation.lastMessageText || '').toLowerCase()
      return (
        name.includes(query) ||
        phone.includes(query) ||
        contactId.includes(query) ||
        lastMessage.includes(query)
      )
    })
  }, [conversations, searchTerm])

  const applyConversationUpdate = useCallback(async (conversationId: string, payload: Record<string, unknown>) => {
    await fetch(`/api/whatsapp/conversations/${conversationId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  }, [])

  const playNotificationSound = useCallback(() => {
    if (typeof window === 'undefined') return
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext
    if (!AudioContextClass) return

    try {
      const audioContext = new AudioContextClass()
      const oscillator = audioContext.createOscillator()
      const gainNode = audioContext.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(880, audioContext.currentTime)
      gainNode.gain.setValueAtTime(0.0001, audioContext.currentTime)
      gainNode.gain.exponentialRampToValueAtTime(0.08, audioContext.currentTime + 0.01)
      gainNode.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + 0.22)
      oscillator.connect(gainNode)
      gainNode.connect(audioContext.destination)
      oscillator.start(audioContext.currentTime)
      oscillator.stop(audioContext.currentTime + 0.24)
      oscillator.onended = () => {
        void audioContext.close().catch(() => undefined)
      }
    } catch {
      // Melhor esforço
    }
  }, [])

  const checkVisibility = useCallback(async () => {
    try {
      setChecking(true)

      const settingsRes = await fetch('/api/tenant/settings', {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      })

      if (!settingsRes.ok) {
        setVisible(false)
        return
      }

      const settings = (await settingsRes.json()) as TenantSettingsResponse
      const canUseWhatsApp = !!settings?.whatsappEnabled

      if (!canUseWhatsApp) {
        setVisible(false)
        return
      }

      setBotActive(settings?.whatsappBotActive !== false)

      // Se está habilitado, o botão deve aparecer mesmo com oscilação de status do bot.
      setVisible(true)
      setStatusText(settings?.whatsappBotActive === false ? 'Agente pausado (conectado)' : 'WhatsApp habilitado')

      const statusRes = await fetch(`/api/whatsapp/session?checkStatus=true&_=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      })

      if (!statusRes.ok) {
        // Falha temporária do bot/status não deve esconder o botão
        setStatusText('Conexão em verificação')
        return
      }

      const statusData = (await statusRes.json()) as SessionCheckResponse
      const currentStatus = String(statusData?.data?.status || '').toUpperCase()
      const isConnected = currentStatus === 'READY' || currentStatus === 'AUTHENTICATED'

      setStatusText(isConnected ? 'Conectado e pronto' : 'Conexão instável')
    } catch {
      // Mantém estado atual em caso de erro transitório
    } finally {
      setChecking(false)
    }
  }, [])

  const markConversationRead = useCallback(async (conversationId: string) => {
    try {
      await fetch(`/api/whatsapp/conversations/${conversationId}/read`, {
        method: 'POST',
      })
      setConversations((prev) =>
        prev.map((conversation) =>
          conversation.id === conversationId
            ? { ...conversation, unreadCount: 0 }
            : conversation
        )
      )
    } catch {
      // Melhor esforço
    }
  }, [])

  const loadInbox = useCallback(
    async (opts?: LoadInboxOpts) => {
      try {
        setLoadingInbox(true)
        const pinContactId = opts?.contactId?.trim() || null
        const hasExplicitConversation = opts && 'conversationId' in opts
        const targetId = hasExplicitConversation
          ? opts.conversationId ?? null
          : pinContactId
            ? null
            : selectedConversationId
        const params = new URLSearchParams()
        params.set('view', viewMode)
        params.set('sort', sortMode)
        if (unreadOnly) params.set('unreadOnly', 'true')
        if (targetId) params.set('conversationId', targetId)
        if (pinContactId) params.set('contactId', pinContactId)
        const url = `/api/whatsapp/conversations?${params.toString()}`

        const res = await fetch(url, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' },
        })

        if (!res.ok) {
          setConversations([])
          setMessages([])
          setSelectedConversationId(null)
          return
        }

        const data = (await res.json()) as InboxResponse
        const nextConversations = Array.isArray(data.conversations) ? data.conversations : []
        setConversations((prev) => {
          const topConversation = nextConversations[0]
          if (topConversation) {
            const prevIndex = prev.findIndex((item) => item.id === topConversation.id)
            const hasMovedToTop = prevIndex > 0

            if (hasMovedToTop) {
              setHighlightedConversationId(topConversation.id)
              if (soundEnabled) {
                playNotificationSound()
              }
              if (highlightTimeoutRef.current) {
                clearTimeout(highlightTimeoutRef.current)
              }
              highlightTimeoutRef.current = setTimeout(() => {
                setHighlightedConversationId(null)
              }, 2500)
            }
          }
          return nextConversations
        })
        setMessages(Array.isArray(data.messages) ? data.messages : [])
        setSelectedConversationId(data.selectedConversationId ?? null)

        if (data.selectedConversationId) {
          const selected = (data.conversations || []).find((c) => c.id === data.selectedConversationId)
          if (selected && selected.unreadCount > 0) {
            markConversationRead(data.selectedConversationId)
          }
        }
      } finally {
        setLoadingInbox(false)
      }
    },
    [selectedConversationId, markConversationRead, soundEnabled, playNotificationSound, viewMode, unreadOnly, sortMode]
  )

  useEffect(() => {
    if (typeof window === 'undefined') return
    const stored = window.localStorage.getItem(INBOX_SOUND_KEY)
    if (stored === '0') {
      setSoundEnabled(false)
    } else {
      setSoundEnabled(true)
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const raw = window.localStorage.getItem(WHATSAPP_FAB_POS_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw)
      const x = Number(parsed?.x)
      const y = Number(parsed?.y)
      if (Number.isFinite(x) && Number.isFinite(y)) {
        setFabPosition({ x, y })
      }
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const updateViewport = () => {
      const next = { w: window.innerWidth, h: window.innerHeight }
      setViewport(next)
      setFabPosition((prev) => {
        const fallback = getDefaultFabPosition()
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
  }, [fabMargin, fabSize])

  useEffect(() => {
    if (!fabPosition || typeof window === 'undefined') return
    window.localStorage.setItem(WHATSAPP_FAB_POS_KEY, JSON.stringify(fabPosition))
  }, [fabPosition])

  useEffect(() => {
    return () => {
      if (highlightTimeoutRef.current) {
        clearTimeout(highlightTimeoutRef.current)
      }
    }
  }, [])

  useEffect(() => {
    checkVisibility()
    const interval = setInterval(checkVisibility, STATUS_REFRESH_MS)
    return () => clearInterval(interval)
  }, [checkVisibility])

  useEffect(() => {
    if (!open) return
    loadInbox()
    const interval = setInterval(() => {
      void loadInbox()
    }, INBOX_REFRESH_MS)
    return () => clearInterval(interval)
  }, [open, loadInbox])

  useEffect(() => {
    if (!open) return
    loadInbox()
  }, [open, viewMode, unreadOnly, sortMode, loadInbox])

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ contactId?: string }>).detail
      const cid = detail?.contactId?.trim()
      if (!cid) return
      setOpen(true)
      void loadInbox({ contactId: cid })
    }
    window.addEventListener(WHATSAPP_HANDOFF_OPEN_INBOX_EVENT, handler as EventListener)
    return () => window.removeEventListener(WHATSAPP_HANDOFF_OPEN_INBOX_EVENT, handler as EventListener)
  }, [loadInbox])

  const handleSelectConversation = async (conversationId: string) => {
    setSelectedConversationId(conversationId)
    await loadInbox({ conversationId: conversationId })
    await markConversationRead(conversationId)
  }

  const handleSend = async () => {
    const text = draftMessage.trim()
    if (!text || !selectedConversationId || sending) return

    setSending(true)
    try {
      const res = await fetch('/api/whatsapp/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: selectedConversationId,
          message: text,
        }),
      })
      if (res.ok) {
        setDraftMessage('')
        await loadInbox({ conversationId: selectedConversationId })
      }
    } finally {
      setSending(false)
    }
  }

  const handleToggleSound = () => {
    const next = !soundEnabled
    setSoundEnabled(next)
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(INBOX_SOUND_KEY, next ? '1' : '0')
    }
  }

  const handleToggleArchive = async () => {
    if (!selectedConversation) return
    await applyConversationUpdate(selectedConversation.id, {
      isArchived: !selectedConversation.isArchived,
      markUnread: false,
    })
    setSelectedConversationId(null)
    setMessages([])
    await loadInbox()
  }

  const handleToggleBotActive = async () => {
    if (togglingBot) return
    const next = !botActive
    setTogglingBot(true)
    try {
      const res = await fetch('/api/tenant/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ whatsappBotActive: next }),
      })
      if (!res.ok) return
      setBotActive(next)
      setStatusText(next ? 'Agente ativo' : 'Agente pausado (conectado)')
    } finally {
      setTogglingBot(false)
    }
  }

  const handleToggleTag = async (tag: string) => {
    if (!selectedConversation) return
    const currentTags = Array.isArray(selectedConversation.tags) ? selectedConversation.tags : []
    const nextTags = currentTags.includes(tag)
      ? currentTags.filter((item) => item !== tag)
      : [...currentTags, tag]
    await applyConversationUpdate(selectedConversation.id, { tags: nextTags })
    setConversations((prev) =>
      prev.map((conversation) =>
        conversation.id === selectedConversation.id
          ? { ...conversation, tags: nextTags }
          : conversation
      )
    )
  }

  const handleUseQuickReply = (text: string) => {
    setDraftMessage(text)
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
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.moved = true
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
      setOpen(true)
    }
  }

  if (!visible) return null

  return (
    <>
      <button
        type="button"
        onPointerDown={handleFabPointerDown}
        onPointerMove={handleFabPointerMove}
        onPointerUp={handleFabPointerUp}
        onPointerCancel={handleFabPointerUp}
        className="fixed z-50 h-12 w-12 sm:h-14 sm:w-14 rounded-full bg-green-500 text-white shadow-xl hover:bg-green-600 transition-colors flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
        style={{
          left: `${fabPosition?.x ?? 16}px`,
          top: `${fabPosition?.y ?? 16}px`,
        }}
        aria-label="Abrir WhatsApp"
        title="WhatsApp conectado"
      >
        <MessageCircle className="h-6 w-6 sm:h-7 sm:w-7" />
        {unreadTotal > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[22px] h-[22px] px-1 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center border-2 border-white dark:border-gray-900">
            {unreadTotal > 99 ? '99+' : unreadTotal}
          </span>
        )}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[60] bg-black/50 flex items-end sm:items-center justify-center p-2 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false)
          }}
        >
          <div className="w-full max-w-6xl h-[88vh] bg-[#0b141a] rounded-2xl border border-gray-700 shadow-2xl flex flex-col overflow-hidden">
            <div className="p-3 border-b border-[#2a3942] bg-[#202c33] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageCircle className="h-5 w-5 text-[#25d366]" />
                <h3 className="text-base font-semibold text-white">WhatsApp</h3>
                <span className="ml-2 inline-flex items-center gap-1 text-xs text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  {statusText}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    checkVisibility()
                    loadInbox()
                  }}
                  disabled={checking || loadingInbox}
                  className="h-8 border-[#3b4a54] bg-[#111b21] text-slate-200 hover:bg-[#1f2c33]"
                >
                  <RefreshCw className={`h-4 w-4 mr-2 ${checking || loadingInbox ? 'animate-spin' : ''}`} />
                  Atualizar
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleToggleSound}
                  className="h-8 border-[#3b4a54] bg-[#111b21] text-slate-200 hover:bg-[#1f2c33]"
                  title={soundEnabled ? 'Desativar som de notificação' : 'Ativar som de notificação'}
                >
                  {soundEnabled ? (
                    <Bell className="h-4 w-4 mr-2" />
                  ) : (
                    <BellOff className="h-4 w-4 mr-2" />
                  )}
                  {soundEnabled ? 'Som ligado' : 'Som desligado'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleToggleBotActive}
                  disabled={togglingBot}
                  className={`h-8 border-[#3b4a54] ${
                    botActive
                      ? 'bg-[#123328] text-emerald-200 hover:bg-[#184536]'
                      : 'bg-[#3a1a1a] text-red-200 hover:bg-[#4b2323]'
                  }`}
                  title={botActive ? 'Desativar respostas automáticas' : 'Ativar respostas automáticas'}
                >
                  <Bot className={`h-4 w-4 mr-2 ${togglingBot ? 'animate-pulse' : ''}`} />
                  {botActive ? 'Agente ativo' : 'Agente pausado'}
                </Button>
                <Link href="/atendimento/configuracoes">
                  <Button type="button" className="h-8 bg-[#25d366] hover:bg-[#20bd5a] text-[#0b141a] font-semibold">
                    <Settings className="h-4 w-4 mr-2" />
                    Configurações
                  </Button>
                </Link>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-2 rounded-lg hover:bg-[#2a3942]"
                  aria-label="Fechar"
                >
                  <X className="h-4 w-4 text-slate-200" />
                </button>
              </div>
            </div>

            <div className="flex-1 grid grid-cols-1 md:grid-cols-[360px_1fr] min-h-0">
              <aside className="border-r border-[#2a3942] overflow-y-auto bg-[#111b21]">
                <div className="p-3 border-b border-[#2a3942]">
                  <div className="flex gap-2 mb-2">
                    <button
                      type="button"
                      onClick={() => setViewMode('open')}
                      className={`px-2 py-1 rounded-md text-xs border ${
                        viewMode === 'open'
                          ? 'bg-green-600 text-white border-green-600'
                          : 'bg-[#111b21] text-slate-300 border-[#3b4a54]'
                      }`}
                    >
                      Abertas
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('archived')}
                      className={`px-2 py-1 rounded-md text-xs border ${
                        viewMode === 'archived'
                          ? 'bg-green-600 text-white border-green-600'
                          : 'bg-[#111b21] text-slate-300 border-[#3b4a54]'
                      }`}
                    >
                      Arquivadas
                    </button>
                    <button
                      type="button"
                      onClick={() => setUnreadOnly((prev) => !prev)}
                      className={`px-2 py-1 rounded-md text-xs border ${
                        unreadOnly
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-[#111b21] text-slate-300 border-[#3b4a54]'
                      }`}
                    >
                      Não lidas
                    </button>
                    <button
                      type="button"
                      onClick={() => setSortMode((prev) => (prev === 'sla' ? 'recent' : 'sla'))}
                      className={`px-2 py-1 rounded-md text-xs border ${
                        sortMode === 'sla'
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-[#111b21] text-slate-300 border-[#3b4a54]'
                      }`}
                    >
                      SLA
                    </button>
                  </div>
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Buscar por nome, telefone..."
                    className="w-full h-9 px-3 rounded-lg border border-[#3b4a54] bg-[#0b141a] text-sm text-white"
                  />
                </div>
                {filteredConversations.length === 0 ? (
                  <div className="p-4 text-sm text-slate-400">
                    {conversations.length === 0
                      ? 'Nenhuma conversa disponível ainda.'
                      : 'Nenhuma conversa encontrada para esta busca.'}
                  </div>
                ) : (
                  filteredConversations.map((conversation) => {
                    const selected = conversation.id === selectedConversationId
                    const highlighted = conversation.id === highlightedConversationId
                    const slaInfo = getSlaInfo(conversation)
                    return (
                      <button
                        key={conversation.id}
                        type="button"
                        onClick={() => handleSelectConversation(conversation.id)}
                        className={`w-full text-left px-4 py-3 border-b border-[#1f2c33] hover:bg-[#1f2c33] transition-colors ${
                          selected ? 'bg-[#2a3942]' : ''
                        } ${
                          highlighted ? 'bg-[#1d4637] animate-pulse' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {renderAvatar(conversation, 'h-8 w-8')}
                            <p className="font-medium text-sm text-white truncate">
                              {formatContactLabel(conversation)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1">
                            {conversation.unreadCount > 0 && (
                              <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1 rounded-full text-xs bg-green-600 text-white">
                                {conversation.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="text-xs text-slate-400 truncate mt-1">
                          {conversation.lastMessageText || 'Sem mensagens'}
                        </p>
                        {Array.isArray(conversation.tags) && conversation.tags.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {conversation.tags.slice(0, 3).map((tag) => (
                              <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded bg-[#2a3942] text-slate-200">
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                        <p className="text-[11px] text-slate-500 mt-1">
                          {formatDateTime(new Date(conversation.lastMessageAt))}
                        </p>
                        {slaInfo && (
                          <p className={`text-[11px] mt-1 font-medium ${slaInfo.tone}`}>
                            {slaInfo.label}
                          </p>
                        )}
                      </button>
                    )
                  })
                )}
              </aside>

              <section className="flex flex-col min-h-0 bg-[#0b141a]">
                {!selectedConversation ? (
                  <div className="h-full flex items-center justify-center text-sm text-slate-400 p-4">
                    Selecione uma conversa para visualizar as mensagens.
                  </div>
                ) : (
                  <>
                    <div className="px-4 py-3 border-b border-[#2a3942] bg-[#202c33] space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          {renderAvatar(selectedConversation, 'h-10 w-10')}
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-white truncate">
                              {formatContactLabel(selectedConversation)}
                            </p>
                            <p className="text-xs text-slate-300 truncate">
                              {selectedConversation.contactId}
                            </p>
                          </div>
                        </div>
                        <Button type="button" variant="outline" className="h-8 text-xs border-[#3b4a54] bg-[#111b21] text-slate-200 hover:bg-[#1f2c33]" onClick={handleToggleArchive}>
                          {selectedConversation.isArchived ? 'Desarquivar' : 'Arquivar'}
                        </Button>
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {PRODUCTIVITY_TAGS.map((tag) => {
                          const selected = Array.isArray(selectedConversation.tags) && selectedConversation.tags.includes(tag)
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => handleToggleTag(tag)}
                              className={`px-2 py-1 rounded text-[11px] border ${
                                selected
                                  ? 'bg-blue-600 text-white border-blue-600'
                                  : 'bg-[#111b21] text-slate-300 border-[#3b4a54]'
                              }`}
                            >
                              {tag}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div
                      className="flex-1 overflow-y-auto p-4 space-y-2"
                      style={{
                        backgroundColor: '#0b141a',
                        backgroundImage:
                          'radial-gradient(rgba(255,255,255,0.03) 1px, transparent 1px)',
                        backgroundSize: '12px 12px',
                      }}
                    >
                      {messages.length === 0 ? (
                        <p className="text-sm text-slate-400">Sem mensagens nessa conversa.</p>
                      ) : (
                        messages.map((message) => {
                          const isOutgoing = String(message.direction).toUpperCase() === 'OUT'
                          return (
                            <div
                              key={message.id}
                              className={`flex ${isOutgoing ? 'justify-end' : 'justify-start'}`}
                            >
                              <div
                                className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                                  isOutgoing
                                    ? 'bg-[#005c4b] text-white'
                                    : 'bg-[#202c33] text-white border border-[#2a3942]'
                                }`}
                              >
                                <p className="whitespace-pre-wrap break-words">{message.body}</p>
                                <p className={`mt-1 text-[11px] ${isOutgoing ? 'text-emerald-200' : 'text-slate-400'}`}>
                                  {formatDateTime(new Date(message.createdAt))}
                                </p>
                              </div>
                            </div>
                          )
                        })
                      )}
                    </div>

                    <div className="p-3 border-t border-[#2a3942] bg-[#202c33] space-y-2">
                      <div className="flex gap-1 overflow-x-auto pb-1">
                        {QUICK_REPLIES.map((reply) => (
                          <button
                            key={reply}
                            type="button"
                            onClick={() => handleUseQuickReply(reply)}
                            className="shrink-0 text-[11px] px-2 py-1 rounded border border-[#3b4a54] bg-[#111b21] text-slate-200 hover:bg-[#1f2c33]"
                          >
                            {reply}
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-2">
                      <input
                        type="text"
                        value={draftMessage}
                        onChange={(e) => setDraftMessage(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault()
                            handleSend()
                          }
                        }}
                        placeholder="Digite uma mensagem..."
                        className="flex-1 h-10 px-3 rounded-lg border border-[#3b4a54] bg-[#111b21] text-sm text-white"
                      />
                      <Button
                        type="button"
                        className="h-10 bg-[#25d366] hover:bg-[#20bd5a] text-[#0b141a] font-semibold"
                        disabled={sending || !draftMessage.trim()}
                        onClick={handleSend}
                      >
                        <Send className="h-4 w-4 mr-2" />
                        Enviar
                      </Button>
                      </div>
                    </div>
                  </>
                )}
              </section>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

