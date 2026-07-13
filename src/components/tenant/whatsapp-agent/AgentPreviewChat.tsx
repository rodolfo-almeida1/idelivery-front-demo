'use client'

import { useState } from 'react'
import { Loader2, MessageCircle, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { agentDisplayName, normalizeAgentAvatar, WHATSAPP_AGENT_AVATARS } from '@/lib/whatsapp/agent-settings'

type ChatLine = { role: 'user' | 'assistant'; text: string }

type Props = {
  storeName: string
  agentName: string | null | undefined
  agentAvatar: string | null | undefined
}

const SUGGESTIONS = [
  'Vocês aceitam pix? E qual o prazo de entrega?',
  'Quero fazer um pedido',
  'Qual o horário de funcionamento?',
]

export function AgentPreviewChat({ storeName, agentName, agentAvatar }: Props) {
  const [lines, setLines] = useState<ChatLine[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const displayName = agentDisplayName(agentName, storeName)
  const avatarEmoji =
    WHATSAPP_AGENT_AVATARS.find((a) => a.id === normalizeAgentAvatar(agentAvatar))?.emoji ?? '👨‍🍳'

  const send = async (text: string) => {
    const msg = text.trim()
    if (!msg || loading) return
    setError(null)
    setInput('')
    setLines((prev) => [...prev, { role: 'user', text: msg }])
    setLoading(true)
    try {
      const res = await fetch('/api/tenant/whatsapp-agent-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: msg }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'Não foi possível gerar a resposta.')
        return
      }
      setLines((prev) => [...prev, { role: 'assistant', text: String(data.reply || '') }])
    } catch {
      setError('Erro de rede ao testar o atendente.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex h-full min-h-[420px] flex-col overflow-hidden rounded-2xl border border-gray-200/90 bg-gradient-to-b from-sky-50/80 to-white shadow-sm dark:border-white/10 dark:from-sky-950/20 dark:to-[#1a1814]">
      <div className="flex items-center justify-between gap-2 border-b border-sky-100/80 bg-sky-50/90 px-4 py-3 dark:border-white/10 dark:bg-sky-950/30">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-lg shadow-sm dark:bg-white/10">
            {avatarEmoji}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
              Converse com {displayName}
            </p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">Simulação em tempo real</p>
          </div>
        </div>
        <MessageCircle className="h-4 w-4 shrink-0 text-sky-500 dark:text-sky-400" aria-hidden />
      </div>

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
        {lines.length === 0 ? (
          <div className="space-y-3">
            <p className="text-xs leading-relaxed text-gray-600 dark:text-gray-300">
              Teste como sua atendente responde. Experimente perguntar:
            </p>
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void send(s)}
                className="block w-full rounded-xl border border-gray-200/90 bg-white px-3 py-2.5 text-left text-xs text-gray-700 shadow-sm transition hover:border-blue-300/60 hover:bg-blue-50/50 dark:border-white/10 dark:bg-white/5 dark:text-gray-200 dark:hover:border-blue-500/40 dark:hover:bg-blue-950/20"
              >
                {s}
              </button>
            ))}
          </div>
        ) : (
          lines.map((line, i) => (
            <div
              key={`${i}-${line.role}`}
              className={`max-w-[92%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                line.role === 'user'
                  ? 'ml-auto bg-emerald-600 text-white'
                  : 'mr-auto border border-gray-200/80 bg-white text-gray-800 dark:border-white/10 dark:bg-[#25221c] dark:text-gray-100'
              }`}
            >
              {line.text}
            </div>
          ))
        )}
        {loading ? (
          <div className="mr-auto inline-flex items-center gap-2 rounded-2xl border border-gray-200/80 bg-white px-3 py-2 text-xs text-gray-500 dark:border-white/10 dark:bg-[#25221c]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Digitando…
          </div>
        ) : null}
        {error ? (
          <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
        ) : null}
      </div>

      <form
        className="flex gap-2 border-t border-gray-200/80 p-3 dark:border-white/10"
        onSubmit={(e) => {
          e.preventDefault()
          void send(input)
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Digite uma mensagem de teste…"
          className="min-w-0 flex-1 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none ring-emerald-500/30 focus:ring-2 dark:border-white/10 dark:bg-white/5 dark:text-white"
          disabled={loading}
        />
        <Button
          type="submit"
          size="icon"
          disabled={loading || !input.trim()}
          className="shrink-0 bg-emerald-600 hover:bg-emerald-700"
          aria-label="Enviar teste"
        >
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  )
}
