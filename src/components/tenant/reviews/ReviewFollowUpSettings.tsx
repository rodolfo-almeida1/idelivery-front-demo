'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Loader2, MessageCircle } from 'lucide-react'
import { PanelSwitch } from '@/components/tenant/marketing/PanelSwitch'
import { toast } from '@/hooks/useToast'

type Settings = {
  reviewWhatsappFollowUpEnabled: boolean
  whatsappEnabled: boolean
  whatsappBotActive: boolean
  agentReady: boolean
  agentName: string
  messagePreview: string
}

export function ReviewFollowUpSettings() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [settings, setSettings] = useState<Settings | null>(null)

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/tenant/reviews/settings', { cache: 'no-store' })
        const data = await res.json()
        if (res.ok) setSettings(data)
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const toggle = async (enabled: boolean) => {
    if (!settings) return
    setSaving(true)
    try {
      const res = await fetch('/api/tenant/reviews/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewWhatsappFollowUpEnabled: enabled }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar')
      setSettings((s) => (s ? { ...s, reviewWhatsappFollowUpEnabled: enabled } : s))
      toast({
        title: enabled ? 'Pesquisa pós-entrega ativada' : 'Pesquisa pós-entrega desativada',
        variant: 'success',
      })
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao salvar',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="mb-6 rounded-lg border border-gray-200 bg-white p-6 shadow dark:border-gray-700 dark:bg-gray-800">
        <p className="flex items-center gap-2 text-sm text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Carregando configurações...
        </p>
      </div>
    )
  }

  if (!settings) return null

  return (
    <div className="mb-6 rounded-lg border border-gray-200 bg-white p-6 shadow dark:border-gray-700 dark:bg-gray-800">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-green-600 dark:text-green-400" />
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Pesquisa pós-entrega no WhatsApp
            </h2>
          </div>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
            Com o agente ativo, {settings.agentName} envia uma mensagem humanizada cerca de{' '}
            <strong>10 minutos</strong> após o pedido ser marcado como entregue, perguntando o que o
            cliente achou. Se o cliente responder, a avaliação entra automaticamente em{' '}
            <strong>Avaliações</strong> e o agente agradece o feedback com naturalidade.
          </p>
          {!settings.agentReady && (
            <p className="mt-2 text-sm text-amber-700 dark:text-amber-400">
              Ative o agente do WhatsApp em{' '}
              <Link href="/atendimento" className="font-medium underline">
                Atendimento
              </Link>{' '}
              para habilitar esta função.
            </p>
          )}
        </div>
        <PanelSwitch
          id="review-follow-up"
          checked={settings.reviewWhatsappFollowUpEnabled}
          disabled={saving || !settings.agentReady}
          onChange={(v) => void toggle(v)}
          label={settings.reviewWhatsappFollowUpEnabled ? 'Ativado' : 'Desativado'}
        />
      </div>

      <div className="mt-4 rounded-xl border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-900/40">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">
          Exemplo de mensagem
        </p>
        <p className="whitespace-pre-wrap text-sm text-gray-700 dark:text-gray-300">
          {settings.messagePreview}
        </p>
      </div>

      <ul className="mt-3 list-inside list-disc text-xs text-gray-500 dark:text-gray-400">
        <li>Respostas no WhatsApp viram avaliação com estrelas no painel (nota inferida do texto).</li>
        <li>Não envia se o pedido já foi avaliado.</li>
        <li>Não envia para pedidos iFood ou Quero Delivery.</li>
        <li>Usa o nome e a personalidade configurados do agente.</li>
      </ul>
    </div>
  )
}
