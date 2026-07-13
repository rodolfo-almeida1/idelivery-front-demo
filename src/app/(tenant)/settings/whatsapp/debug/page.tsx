'use client'

import { useState, useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { RefreshCw, Send, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { toast } from '@/hooks/useToast'

interface DebugInfo {
  timestamp: string
  tenant: {
    id: string
    name: string
    phone: string | null
    whatsappEnabled: boolean
    whatsappBotActive: boolean
    whatsappClientId: string | null
    whatsappWebhookUrl: string | null
    hasToken: boolean
    tokenPrefix: string
  }
  bot: {
    status: string
    details: any
  }
  session: any
  webhook: {
    url: string
    expectedPayload: any
    curlExample: string
  }
  checks: {
    hasClientId: boolean
    hasWebhookUrl: boolean
    hasToken: boolean
    isEnabled: boolean
    isActive: boolean
    allGood: boolean
  }
}

export default function WhatsAppDebugPage() {
  const [info, setInfo] = useState<DebugInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [cleaning, setCleaning] = useState(false)
  const [testResult, setTestResult] = useState<any>(null)

  const loadInfo = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/whatsapp/debug', { cache: 'no-store' })
      if (res.ok) {
        const data = await res.json()
        setInfo(data)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const autoCleanupDone = useRef(false)

  useEffect(() => {
    loadInfo()
  }, [])

  // Se houver sessões desconectadas E uma READY, executa limpeza automática uma vez
  useEffect(() => {
    if (autoCleanupDone.current || !info?.session?.success || !Array.isArray(info?.session?.data)) return
    const hasDisconnected = info.session.data.some((s: { status?: string }) => s.status === 'DISCONNECTED' || s.status === 'FAILED')
    const hasReady = info.session.data.some((s: { status?: string }) => s.status === 'READY' || s.status === 'AUTHENTICATED')
    if (hasDisconnected && hasReady) {
      autoCleanupDone.current = true
      fetch('/api/whatsapp/cleanup-sessions', { method: 'POST' })
        .then((res) => res.json().catch(() => ({})))
        .then((data) => {
          if (data.success) {
            toast({ title: 'Sessões limpas!', description: `${data.deleted || 0} sessão(ões) antiga(s) removida(s). O bot deve voltar a responder.`, variant: 'success' })
            loadInfo()
          }
        })
        .catch(() => {})
    }
  }, [info?.session])

  const hasDisconnectedSessions = info?.session?.success && Array.isArray(info?.session?.data) &&
    info.session.data.some((s: { status?: string }) => s.status === 'DISCONNECTED' || s.status === 'FAILED')

  const runCleanup = async () => {
    setCleaning(true)
    try {
      const res = await fetch('/api/whatsapp/cleanup-sessions', { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.success) {
        toast({ title: 'Limpeza concluída!', description: `${data.deleted || 0} sessão(ões) removida(s). O bot deve voltar a responder.`, variant: 'success' })
        await loadInfo()
      } else {
        toast({ title: 'Erro', description: data.error || 'Falha ao limpar sessões', variant: 'destructive' })
      }
    } catch (e) {
      toast({ title: 'Erro', description: 'Falha ao limpar sessões', variant: 'destructive' })
    } finally {
      setCleaning(false)
    }
  }

  const sendTestMessage = async () => {
    if (!info?.tenant.whatsappClientId) return
    setSending(true)
    setTestResult(null)
    try {
      const payload = {
        clientId: info.tenant.whatsappClientId,
        from: info.tenant.phone || '5587999999999',
        message: 'oi',
        type: 'text'
      }
      const res = await fetch('/api/whatsapp/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
      const result = await res.json()
      setTestResult({ ok: res.ok, status: res.status, data: result })
    } catch (e) {
      setTestResult({ ok: false, error: e instanceof Error ? e.message : String(e) })
    } finally {
      setSending(false)
    }
  }

  if (loading) {
    return (
      <div className="w-full p-4 md:p-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Debug WhatsApp</h1>
        </div>
        <p className="text-gray-500">Carregando...</p>
      </div>
    )
  }

  if (!info) {
    return (
      <div className="w-full p-4 md:p-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Debug WhatsApp</h1>
        </div>
        <p className="text-red-600">Erro ao carregar informações</p>
      </div>
    )
  }

  return (
    <div className="w-full p-4 md:p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Debug WhatsApp</h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Diagnóstico e testes da integração
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={loadInfo}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Atualizar
          </Button>
          <Link href="/atendimento/configuracoes">
            <Button variant="outline" size="sm">
              Voltar
            </Button>
          </Link>
        </div>
      </div>

      {/* Status Geral */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
        <h2 className="text-lg font-semibold mb-4">Status Geral</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex items-center gap-2">
            <span className={info.checks.isEnabled ? 'text-green-600' : 'text-red-600'}>
              {info.checks.isEnabled ? '✅' : '❌'}
            </span>
            <span className="text-sm">WhatsApp Habilitado</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={info.checks.isActive ? 'text-green-600' : 'text-red-600'}>
              {info.checks.isActive ? '✅' : '❌'}
            </span>
            <span className="text-sm">Bot Ativo</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={info.checks.hasClientId ? 'text-green-600' : 'text-red-600'}>
              {info.checks.hasClientId ? '✅' : '❌'}
            </span>
            <span className="text-sm">Client ID Configurado</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={info.checks.hasWebhookUrl ? 'text-green-600' : 'text-red-600'}>
              {info.checks.hasWebhookUrl ? '✅' : '❌'}
            </span>
            <span className="text-sm">Webhook URL Configurada</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={info.checks.hasToken ? 'text-green-600' : 'text-red-600'}>
              {info.checks.hasToken ? '✅' : '❌'}
            </span>
            <span className="text-sm">Token Configurado</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={info.checks.allGood ? 'text-green-600 font-bold' : 'text-red-600 font-bold'}>
              {info.checks.allGood ? '✅' : '❌'}
            </span>
            <span className="text-sm font-semibold">Tudo OK</span>
          </div>
        </div>
      </div>

      {/* Configuração */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
        <h2 className="text-lg font-semibold mb-4">Configuração</h2>
        <div className="space-y-3 text-sm">
          <div>
            <span className="font-medium">Tenant:</span> {info.tenant.name} ({info.tenant.id})
          </div>
          <div>
            <span className="font-medium">Telefone:</span> {info.tenant.phone || 'não definido'}
          </div>
          <div>
            <span className="font-medium">Client ID:</span> {info.tenant.whatsappClientId || 'não definido'}
          </div>
          <div>
            <span className="font-medium">Webhook URL:</span> {info.tenant.whatsappWebhookUrl || 'não definido'}
          </div>
          <div>
            <span className="font-medium">Token:</span> {info.tenant.tokenPrefix || 'não definido'}
          </div>
        </div>
      </div>

      {/* Status do Bot */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
        <h2 className="text-lg font-semibold mb-4">Status do Bot</h2>
        <div className="space-y-3 text-sm">
          <div>
            <span className="font-medium">Status:</span> {info.bot.status}
          </div>
          {info.bot.details && (
            <div>
              <span className="font-medium">Detalhes:</span>
              <pre className="mt-2 p-3 bg-gray-100 dark:bg-gray-900 rounded text-xs overflow-x-auto">
                {JSON.stringify(info.bot.details, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </div>

      {/* Sessão WhatsApp */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Sessão WhatsApp</h2>
          {hasDisconnectedSessions && (
            <Button
              variant="destructive"
              size="sm"
              onClick={runCleanup}
              disabled={cleaning}
            >
              <Trash2 className="h-4 w-4 mr-2" />
              {cleaning ? 'Limpando...' : 'Limpar sessões desconectadas'}
            </Button>
          )}
        </div>
        {hasDisconnectedSessions && (
          <div className="mb-4 p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
            <p className="text-sm text-amber-800 dark:text-amber-300">
              ⚠️ Há sessões desconectadas que podem impedir o bot de responder. Clique em <strong>Limpar sessões desconectadas</strong> para remover a sessão antiga e manter apenas a conectada.
            </p>
          </div>
        )}
        <pre className="p-3 bg-gray-100 dark:bg-gray-900 rounded text-xs overflow-x-auto">
          {JSON.stringify(info.session, null, 2)}
        </pre>
      </div>

      {/* Teste Manual */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
        <h2 className="text-lg font-semibold mb-4">Teste Manual</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
          Simula uma mensagem recebida do WhatsApp (como se um cliente tivesse enviado &quot;oi&quot;)
        </p>
        <Button 
          onClick={sendTestMessage} 
          disabled={sending || !info.checks.hasClientId}
          className="bg-green-600 hover:bg-green-700"
        >
          <Send className="h-4 w-4 mr-2" />
          {sending ? 'Enviando...' : 'Enviar Mensagem de Teste'}
        </Button>
        
        {testResult && (
          <div className={`mt-4 p-4 rounded ${testResult.ok ? 'bg-green-50 dark:bg-green-900/20' : 'bg-red-50 dark:bg-red-900/20'}`}>
            <p className={`font-medium mb-2 ${testResult.ok ? 'text-green-800 dark:text-green-300' : 'text-red-800 dark:text-red-300'}`}>
              {testResult.ok ? '✅ Teste enviado' : '❌ Erro no teste'}
            </p>
            <pre className="text-xs overflow-x-auto">
              {JSON.stringify(testResult, null, 2)}
            </pre>
          </div>
        )}
      </div>

      {/* Exemplo cURL */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
        <h2 className="text-lg font-semibold mb-4">Teste via cURL</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
          Execute este comando no terminal para testar o webhook:
        </p>
        <pre className="p-3 bg-gray-100 dark:bg-gray-900 rounded text-xs overflow-x-auto whitespace-pre-wrap break-all">
          {info.webhook.curlExample}
        </pre>
      </div>

      {/* Por que o bot pode não responder? */}
      <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-6">
        <h2 className="text-lg font-semibold mb-3 text-amber-900 dark:text-amber-100">Se o bot não responde no WhatsApp</h2>
        <ul className="text-sm text-amber-800 dark:text-amber-200 space-y-2 list-disc list-inside">
          <li><strong>O bot</strong> (serviço em bot.idelivery.app ou na porta 3002) precisa, ao receber uma mensagem, chamar <code className="bg-amber-100 dark:bg-amber-800 px-1 rounded">GET https://painel.idelivery.app/api/whatsapp/tenant-info?clientId=SEU_CLIENT_ID</code>, obter <code>webhookUrl</code> e fazer <code>POST</code> nessa URL com <code>{`{ clientId, from, message }`}</code>.</li>
          <li>Se o bot <em>não</em> fizer isso, o painel nunca recebe a mensagem e não pode responder.</li>
          <li><strong>Várias sessões:</strong> use &quot;Limpar sessões desconectadas&quot; e mantenha só uma sessão READY.</li>
          <li>Nos logs do servidor, se aparecer <code>[WhatsApp Webhook] 📩 Chamada recebida</code>, o bot está chamando o painel; se não aparecer, o problema está na configuração do bot.</li>
        </ul>
      </div>

      {/* Lembrete pós-cardápio */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
        <h2 className="text-lg font-semibold mb-3">Lembrete para quem viu o cardápio e não pediu</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
          Quando o cliente recebe o cardápio e <strong>não faz pedido em 10 minutos</strong>, o bot pode enviar uma mensagem amigável (ex.: &quot;Vi que você deu uma olhada no cardápio... conseguiu escolher?&quot;). Para isso funcionar, configure um <strong>cron</strong> no servidor chamando a rota de lembretes a cada 5–10 minutos.
        </p>
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
          Na mesma rota, o sistema também envia <strong>remarketing de PIX</strong>: se o cliente fez pedido com PIX (pagamento ainda pendente) e passaram <strong>10 minutos</strong>, recebe uma mensagem de lembrete para concluir o pagamento (uma vez por pedido).
        </p>
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">Exemplo (defina CRON_SECRET ou WHATSAPP_REMINDER_SECRET no .env):</p>
        <pre className="p-3 bg-gray-100 dark:bg-gray-900 rounded text-xs overflow-x-auto">
{`*/10 * * * * curl -s -H "Authorization: Bearer SEU_CRON_SECRET" "https://painel.idelivery.app/api/whatsapp/send-reminders"`}
        </pre>
      </div>

      {/* Logs */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
        <h2 className="text-lg font-semibold mb-4">Logs</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
          Para ver os logs em tempo real, execute no servidor:
        </p>
        <pre className="p-3 bg-gray-100 dark:bg-gray-900 rounded text-xs">
pm2 logs vixe-entrega --lines 50 | grep -i whatsapp
        </pre>
      </div>
    </div>
  )
}
