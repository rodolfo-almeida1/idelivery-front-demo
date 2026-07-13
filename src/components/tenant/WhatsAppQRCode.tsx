'use client'

import { useState, useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { toast } from '@/hooks/useToast'
import { QrCode, RefreshCw, CheckCircle2, XCircle, Loader2 } from 'lucide-react'

interface WhatsAppQRCodeProps {
  tenantId: string
  onConnected?: () => void
  /** Dentro de outro card: sem borda própria, só seção com divisor */
  embedded?: boolean
}

/** Tempo mínimo com o mesmo QR visível antes de renovar (Evolution expira rápido no celular). */
const QR_VISIBLE_TTL_MS = 30_000

export function WhatsAppQRCode({ tenantId: _tenantId, onConnected, embedded = false }: WhatsAppQRCodeProps) {
  const [qrCode, setQrCode] = useState<string | null>(null)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [status, setStatus] = useState<
    'idle' | 'checking' | 'loading' | 'qr_pending' | 'connecting' | 'ready' | 'error'
  >('idle')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<string>('')

  type StatusType = 'idle' | 'checking' | 'loading' | 'qr_pending' | 'connecting' | 'ready' | 'error'
  const statusRef = useRef<StatusType>(status)
  const qrShownAtRef = useRef<number | null>(null)
  const renewingQrRef = useRef(false)

  useEffect(() => {
    statusRef.current = status
  }, [status])

  const markQrDisplayed = (code: string) => {
    setQrCode(code)
    qrShownAtRef.current = Date.now()
    setStatus('qr_pending')
    setMessage('Escaneie o QR Code com seu WhatsApp')
  }

  const isQrDisplayLocked = () =>
    Boolean(qrShownAtRef.current && Date.now() - qrShownAtRef.current < QR_VISIBLE_TTL_MS)

  const renewExpiredQr = async () => {
    if (renewingQrRef.current || statusRef.current === 'ready') return
    const shownAt = qrShownAtRef.current
    if (!shownAt || Date.now() - shownAt < QR_VISIBLE_TTL_MS) return

    renewingQrRef.current = true
    const sid = sessionId
    try {
      setMessage('Gerando novo QR Code...')
      if (sid) {
        await fetch(`/api/whatsapp/session?sessionId=${encodeURIComponent(sid)}`, {
          method: 'DELETE',
        })
      }
      qrShownAtRef.current = null
      setQrCode(null)
      await createSession(0)
    } catch {
      setStatus('error')
      setMessage('Não foi possível renovar o QR Code. Tente novamente.')
      toast({
        title: 'Erro',
        description: 'Falha ao renovar o QR Code.',
        variant: 'destructive',
      })
    } finally {
      renewingQrRef.current = false
    }
  }

  const prevStatusForHeader = useRef<StatusType>(status)
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (status === 'ready') {
      window.dispatchEvent(new CustomEvent('idelivery:whatsapp-session-linked'))
    }
    if (prevStatusForHeader.current === 'ready' && status !== 'ready') {
      window.dispatchEvent(new CustomEvent('idelivery:whatsapp-session-unlinked'))
    }
    prevStatusForHeader.current = status
  }, [status])

  const probeExistingSession = async () => {
    setMessage('')
    setStatus('checking')
    try {
      const response = await fetch(`/api/whatsapp/session?checkStatus=true&fresh=1&_=${Date.now()}`, {
        cache: 'no-store',
      })
      const result = await response.json()
      if (result.success && result.data) {
        const { sessionId: foundSessionId, status: sessionStatus, qrCode: foundQRCode } = result.data
        if (sessionStatus === 'READY' || sessionStatus === 'AUTHENTICATED') {
          setSessionId(foundSessionId)
          setStatus('ready')
          setMessage('WhatsApp conectado com sucesso!')
          setQrCode(null)
          return
        }
        if ((sessionStatus === 'QR_CODE_PENDING' || sessionStatus === 'CONNECTING') && foundQRCode) {
          setSessionId(foundSessionId)
          markQrDisplayed(foundQRCode)
          return
        }
        if (sessionStatus === 'QR_CODE_PENDING' || sessionStatus === 'CONNECTING') {
          setSessionId(foundSessionId)
          setStatus('connecting')
          setMessage('Aguardando QR Code...')
          return
        }
      }
      setSessionId(null)
      setQrCode(null)
      setStatus('idle')
      toast({
        title: 'Sem conexão ativa',
        description:
          'Não encontramos sessão conectada ao bot. Se você removeu o aparelho no WhatsApp, isso é esperado — use “Gerar QR Code” para conectar de novo.',
      })
    } catch {
      setStatus('idle')
      toast({
        title: 'Erro',
        description: 'Não foi possível verificar o status agora. Tente de novo em instantes.',
        variant: 'destructive',
      })
    }
  }

  const createSession = async (retryCount: number = 0) => {
    console.log('[QR Code] 🚀 Criando nova sessão...', { retryCount })
    setLoading(true)
    setStatus('loading')
    setQrCode(null)
    setSessionId(null)
    qrShownAtRef.current = null

    try {
      console.log('[QR Code] 📤 Enviando requisição POST para /api/whatsapp/session')
      
      // Adiciona timeout de 60 segundos para evitar travar indefinidamente
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 60000) // 60 segundos
      
      const response = await fetch('/api/whatsapp/session', {
        method: 'POST',
        signal: controller.signal,
      })
      
      clearTimeout(timeoutId)
      console.log('[QR Code] 📥 Resposta recebida:', response.status, response.statusText)

      if (!response.ok) {
        const errorText = await response.text()
        console.error('[QR Code] ❌ Erro HTTP:', response.status, errorText)
        let errorMessage = 'Erro ao criar sessão'
        
        try {
          const errorJson = JSON.parse(errorText)
          errorMessage = errorJson.error || errorJson.message || errorMessage
        } catch {
          errorMessage = errorText || errorMessage
        }
        
        // Se receber erro de rate limiting, não tenta novamente automaticamente
        // Aguarda muito mais tempo ou informa ao usuário
        if (errorMessage.includes('Muitas requisições')) {
          setStatus('error')
          setMessage('Muitas requisições. Aguarde 30-60 segundos antes de tentar novamente. Por favor, não clique várias vezes.')
          toast({
            title: 'Rate Limiting',
            description: 'O bot WhatsApp está temporariamente bloqueado por muitas requisições. Aguarde 30-60 segundos e tente novamente.',
            variant: 'destructive',
          })
          return
        }
        
        setStatus('error')
        setMessage(errorMessage)
        
        // Erro de limite de dispositivos: mensagem orientando o lojista
        if (errorMessage.includes('Não é possível conectar') || errorMessage.includes('dispositivos no momento')) {
          toast({
            title: 'Limite de dispositivos atingido',
            description: 'Você tem muitas sessões pendentes. Aguarde alguns minutos ou desconecte aparelhos em Configurações → Aparelhos conectados no WhatsApp.',
            variant: 'destructive',
          })
        } else {
          toast({
            title: 'Erro ao criar sessão',
            description: errorMessage,
            variant: 'destructive',
          })
        }
        return
      }
      
      const result = await response.json()
      console.log('[QR Code] 📋 Resultado:', JSON.stringify(result, null, 2))
      
      // Se receber erro de rate limiting, não tenta novamente automaticamente
      if (!result.success && result.error?.includes('Muitas requisições')) {
        setStatus('error')
        setMessage('Muitas requisições. Aguarde 30-60 segundos antes de tentar novamente.')
        toast({
          title: 'Rate Limiting',
          description: 'O bot WhatsApp está temporariamente bloqueado. Aguarde 30-60 segundos e tente novamente.',
          variant: 'destructive',
        })
        return
      }

      // Se receber erro mas não tem success explícito, trata como erro
      if (result.error && !result.success) {
        console.error('[QR Code] ❌ Erro na resposta:', result.error)
        setStatus('error')
        setMessage(result.error || 'Erro ao criar sessão')
        
        // Toast específico para erro de limite de dispositivos
        if (result.error.includes('Não é possível conectar') || result.error.includes('dispositivos no momento')) {
          toast({
            title: 'Limite de dispositivos atingido',
            description: 'Você tem muitas sessões pendentes. Aguarde alguns minutos ou desconecte aparelhos em Configurações → Aparelhos conectados no WhatsApp.',
            variant: 'destructive',
          })
        } else {
          toast({
            title: 'Erro ao criar sessão',
            description: result.error,
            variant: 'destructive',
          })
        }
        return
      }

      // Se recebeu sucesso ou tem data (mesmo sem success explícito)
      if (result.success && result.data && result.data.sessionId) {
        const sessionId = result.data.sessionId
        setSessionId(sessionId)
        console.log('[QR Code] ✅ Sessão criada com sucesso. sessionId:', sessionId.substring(0, 8) + '...')
        
        // Verifica se o status é READY/AUTHENTICATED (já conectado)
        if (result.data.status === 'READY' || result.data.status === 'AUTHENTICATED') {
          setStatus('ready')
          setMessage(result.data.message || 'WhatsApp conectado com sucesso!')
          setQrCode(null)
          toast({
            title: '✅ WhatsApp Conectado!',
            description: 'Sua sessão WhatsApp está ativa e funcionando.',
          })
          return
        }
        
        // Se já tem QR Code, mostra imediatamente
        if (result.data.qrCode) {
          markQrDisplayed(result.data.qrCode)
          console.log('[QR Code] ✅ QR Code recebido na resposta inicial')
          return
        }

        console.log('[QR Code] ⏳ Sessão criada mas QR Code não disponível ainda. Status:', result.data.status)
        setStatus('qr_pending')
        setMessage('Aguardando QR Code...')

        setTimeout(() => {
          if (sessionId) fetchQRCode(sessionId)
        }, 1500)
        
        // O polling será iniciado pelo useEffect que monitora o status
        // Não precisa fazer polling aqui, o useEffect já faz isso
      } else if (result.error || !result.success) {
        // Se recebeu erro explícito
        setStatus('error')
        const errorMessage = result.error || 'Erro ao criar sessão'
        setMessage(errorMessage)
        console.error('[QR Code] ❌ Erro ao criar sessão:', result)
        
        // Toast específico para diferentes tipos de erro
        if (errorMessage.includes('libatk') || errorMessage.includes('shared libraries')) {
          toast({
            title: 'Erro do Sistema',
            description: 'O bot precisa de bibliotecas do sistema instaladas. Entre em contato com o suporte técnico.',
            variant: 'destructive',
          })
        } else if (errorMessage.includes('Não é possível conectar') || errorMessage.includes('dispositivos no momento')) {
          toast({
            title: 'Limite de dispositivos atingido',
            description: 'Você tem muitas sessões pendentes. Aguarde alguns minutos ou desconecte aparelhos em Configurações → Aparelhos conectados no WhatsApp.',
            variant: 'destructive',
          })
        } else {
          toast({
            title: 'Erro ao criar sessão',
            description: errorMessage,
            variant: 'destructive',
          })
        }
      } else {
        // Resposta inesperada ou sem sessionId
        console.error('[QR Code] ❌ Resposta inesperada ou sem sessionId:', result)
        setStatus('error')
        setMessage('Erro desconhecido ao criar sessão ou sessão criada sem sessionId')
        toast({
          title: 'Erro',
          description: 'Resposta inesperada do servidor ou sessão criada sem sessionId. Tente novamente.',
          variant: 'destructive',
        })
      }
    } catch (error: any) {
      console.error('[QR Code] ❌ Erro ao criar sessão:', error)
      setStatus('error')
      
      // Detecta timeout ou abort
      let errorMessage = error.message || 'Erro ao criar sessão WhatsApp'
      if (error.name === 'AbortError' || error.message?.includes('aborted')) {
        errorMessage = 'Timeout ao criar sessão. O bot WhatsApp está demorando muito para responder. Aguarde 1-2 minutos e tente novamente.'
      } else if (error.message?.includes('fetch')) {
        errorMessage = 'Erro de conexão com o servidor. Verifique sua internet e tente novamente.'
      }
      
      setMessage(errorMessage)
      
      // Mensagens de erro mais específicas
      let userMessage = errorMessage
      if (error.message?.includes('fetch')) {
        userMessage = 'Erro de conexão com o servidor. Verifique se o bot WhatsApp está rodando e acessível.'
      } else if (error.message?.includes('timeout')) {
        userMessage = 'Timeout ao conectar com o bot. Tente novamente em alguns segundos.'
      } else if (error.message?.includes('Failed to fetch')) {
        userMessage = 'Não foi possível conectar com o bot WhatsApp. Verifique a configuração da URL do webhook.'
      }
      
      toast({
        title: 'Erro ao criar sessão',
        description: userMessage,
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  const fetchQRCode = async (sid: string) => {
    try {
      const response = await fetch(`/api/whatsapp/session?sessionId=${sid}&_=${Date.now()}`, {
        cache: 'no-store',
      })
      const result = await response.json()

      if (result.success && result.data) {
        const currentStatus = result.data.status
        
        // PRIORIDADE 1: Se está READY, atualiza imediatamente (mais importante!)
        if (currentStatus === 'READY' || currentStatus === 'AUTHENTICATED') {
          const wasReady = status === 'ready'
          setStatus('ready')
          setMessage('WhatsApp conectado com sucesso!')
          setQrCode(null) // Remove QR Code quando conectado
          if (!wasReady && onConnected) {
            onConnected()
            toast({
              title: 'Sucesso!',
              description: 'WhatsApp conectado com sucesso!',
            })
          }
          return
        }
        
        // PRIORIDADE 2: Se tem QR Code, mostra imediatamente
        if (result.data.qrCode) {
          console.log('[QR Code] QR Code encontrado!', result.data.qrCode.substring(0, 50) + '...')
          markQrDisplayed(result.data.qrCode)
          return
        }

        console.log('[QR Code] QR Code não encontrado na resposta. Status:', currentStatus)

        // PRIORIDADE 3: Atualiza status baseado na resposta
        if (currentStatus === 'CONNECTING' || currentStatus === 'QR_CODE_PENDING') {
          if (isQrDisplayLocked()) {
            setStatus('qr_pending')
            setMessage('Escaneie o QR Code com seu WhatsApp')
          } else {
            setStatus('connecting')
            setMessage('Aguardando QR Code...')
          }
        } else if (currentStatus === 'FAILED' || currentStatus === 'DISCONNECTED') {
          setStatus('error')
          setMessage('Falha ao conectar. Tente recriar a sessão.')
          toast({
            title: 'Erro',
            description: 'A sessão falhou. Tente recriar.',
            variant: 'destructive',
          })
        } else {
          // Status desconhecido, mas continua tentando
          console.log('[QR Code] Status desconhecido:', currentStatus)
          setStatus('connecting')
          setMessage('Aguardando resposta do bot...')
        }
      }
    } catch (error) {
      console.error('Erro ao buscar QR Code:', error)
    }
  }

  const checkStatus = async () => {
    if (!sessionId) return

    try {
      // Tenta primeiro com sessionId específico, depois com checkStatus=true como fallback
      let response = await fetch(`/api/whatsapp/session?sessionId=${sessionId}&_=${Date.now()}`, {
        cache: 'no-store',
      })
      let result = await response.json()

      // Se não encontrou com sessionId, tenta buscar sessão ativa
      if (!result.success && (!result.data || result.data.status === 'NOT_FOUND')) {
        response = await fetch(`/api/whatsapp/session?checkStatus=true&fresh=1&_=${Date.now()}`, {
          cache: 'no-store',
        })
        result = await response.json()
      }

      if (result.success && result.data) {
        const currentStatus = result.data.status
        const foundSessionId = result.data.sessionId

        // Atualiza sessionId se encontrou uma sessão diferente
        if (foundSessionId && foundSessionId !== sessionId) {
          setSessionId(foundSessionId)
        }

        // Se já está READY/AUTHENTICATED, atualiza status e PARA polling
        if (currentStatus === 'READY' || currentStatus === 'AUTHENTICATED') {
          const wasReady = statusRef.current === 'ready'
          if (!wasReady) {
            console.log(`[QR Code] 🎉 SESSÃO CONECTADA! Status: ${currentStatus}`)
            setStatus('ready')
            setMessage('WhatsApp conectado com sucesso!')
            setQrCode(null) // Remove QR Code quando conectado
            // Atualiza o ref também para parar polling imediatamente
            statusRef.current = 'ready'
            if (onConnected) {
              onConnected()
            }
            toast({
              title: 'Sucesso!',
              description: 'WhatsApp conectado com sucesso!',
            })
          }
          return // Para aqui quando conecta
        } else if (currentStatus === 'CONNECTING' || currentStatus === 'QR_CODE_PENDING') {
          if (result.data.qrCode) {
            if (!qrCode) {
              markQrDisplayed(result.data.qrCode)
            } else if (statusRef.current !== 'qr_pending') {
              setStatus('qr_pending')
              setMessage('Escaneie o QR Code com seu WhatsApp')
            }
          } else if (qrCode && isQrDisplayLocked()) {
            if (statusRef.current !== 'qr_pending') {
              setStatus('qr_pending')
              setMessage('Escaneie o QR Code com seu WhatsApp')
            }
          } else if (!qrCode && status !== 'connecting') {
            setStatus('connecting')
            setMessage('Aguardando QR Code...')
          }
        } else if (currentStatus === 'FAILED' || currentStatus === 'DISCONNECTED') {
          if (statusRef.current === 'ready' || status === 'ready') {
            setStatus('error')
            statusRef.current = 'error'
            setMessage(
              'O WhatsApp foi desconectado no celular ou a sessão foi encerrada. Gere um novo QR Code abaixo.'
            )
            toast({
              title: 'Conexão encerrada',
              description: 'A sessão não está mais ativa.',
              variant: 'destructive',
            })
          } else {
            setStatus('error')
            setMessage('Falha ao conectar. Tente recriar a sessão.')
            toast({
              title: 'Erro',
              description: 'A sessão falhou. Tente recriar.',
              variant: 'destructive',
            })
          }
        }
      } else if (!result.success && result.data?.status === 'NOT_FOUND') {
        if (statusRef.current === 'ready' || status === 'ready') {
          setStatus('error')
          statusRef.current = 'error'
          setMessage(
            'Não encontramos mais uma sessão ativa — o WhatsApp pode ter sido desconectado no aparelho. Reconecte pelo QR ou use o botão abaixo.'
          )
          toast({
            title: 'Sessão não encontrada',
            description: 'Reconecte o WhatsApp.',
            variant: 'destructive',
          })
        }
      }
    } catch (error) {
      // Não loga erro em cada tentativa para não encher o console
      // Só loga se for erro crítico
      if (error instanceof Error && !error.message.includes('abort')) {
        console.error('[QR Code] Erro ao verificar status:', error)
      }
    }
  }

  // Renova QR após TTL sem conexão (apaga sessão antiga e gera nova)
  useEffect(() => {
    if (status !== 'qr_pending' || !qrCode || !sessionId) return

    const shownAt = qrShownAtRef.current ?? Date.now()
    const remaining = QR_VISIBLE_TTL_MS - (Date.now() - shownAt)
    const delay = Math.max(remaining, 500)

    const timer = setTimeout(() => {
      if (statusRef.current === 'ready') return
      void renewExpiredQr()
    }, delay)

    return () => clearTimeout(timer)
  }, [status, qrCode, sessionId])

  // Polling para verificar status quando estiver aguardando QR ou conectando
  // PARA IMEDIATAMENTE quando já está conectado (status === 'ready')
  useEffect(() => {
    if (status === 'ready' || status === 'idle' || status === 'checking') {
      return
    }
    
    // Só faz polling se está aguardando QR Code ou conectando E tem sessionId
    if ((status === 'qr_pending' || status === 'connecting' || status === 'loading') && sessionId) {
      let isPollingActive = true
      
      // Timeout de 90 segundos para evitar ficar travado
      const timeout = setTimeout(() => {
        if (!isPollingActive) return
        
        setStatus((currentStatus) => {
          if (currentStatus === 'connecting' || currentStatus === 'qr_pending') {
            console.warn('[QR Code] ⚠️ Timeout ao aguardar resposta do bot após 90s')
            toast({
              title: 'Timeout',
              description: 'A conexão está demorando muito. Tente recriar a sessão.',
              variant: 'destructive',
            })
            return 'error'
          }
          return currentStatus
        })
        
        setMessage((currentMessage) => {
          if (currentMessage.includes('Aguardando') || currentMessage.includes('Conectando')) {
            return 'Timeout ao aguardar resposta do bot. Tente recriar a sessão.'
          }
          return currentMessage
        })
      }, 90000)

      // Busca QR Code e verifica status a cada 5 segundos (não muito frequente para evitar rate limiting)
      const interval = setInterval(() => {
        // Verifica status atual usando ref (evita closure stale - sempre pega valor atual)
        const currentStatus = statusRef.current
        
        // Para polling IMEDIATAMENTE se já está ready ou não está mais ativo
        if (currentStatus === 'ready') {
          isPollingActive = false
          clearInterval(interval)
          clearTimeout(timeout)
          console.log('[QR Code] ✅ Status mudou para READY, polling parado')
          return
        }
        
        if (!isPollingActive || currentStatus === 'error') {
          clearInterval(interval)
          clearTimeout(timeout)
          return
        }
        
        if (sessionId) {
          // Verifica status (sem logs excessivos - checkStatus já verifica se está ready internamente)
          // O checkStatus atualiza o statusRef quando muda para ready
          checkStatus().catch(() => {
            // Ignora erros não críticos durante polling (não loga para não encher console)
          })
          
          // Se não tem QR Code ainda, tenta buscar (mas menos frequentemente - a cada 15s)
          // (já retornamos acima se currentStatus === 'ready')
          if (!qrCode) {
            const now = Date.now()
            // Busca QR Code a cada 15 segundos (não muito frequente)
            if (now % 15000 < 5000) {
              fetchQRCode(sessionId).catch(() => {
                // Ignora erros durante polling (não loga para não encher console)
              })
            }
          }
        }
      }, 5000) // 5s - menos frequente para evitar rate limiting

      return () => {
        isPollingActive = false
        clearInterval(interval)
        clearTimeout(timeout)
      }
    }
  }, [status, sessionId, qrCode, checkStatus, fetchQRCode, toast])

  // Função wrapper para onClick (sem parâmetros)
  const handleCreateSession = () => {
    createSession(0)
  }

  const headerBlock = embedded ? (
    <div className="space-y-1">
      <h3 className="text-base font-semibold tracking-tight text-slate-900 dark:text-white">Aparelho da loja</h3>
      <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
        O QR Code só é gerado quando você solicitar — evita sessões desnecessárias no servidor do bot.
      </p>
    </div>
  ) : (
    <div className="flex items-start gap-4">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/20">
        <QrCode className="h-6 w-6" />
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">Conectar WhatsApp</h3>
        <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          O QR Code só é gerado quando você solicitar. Assim evitamos sessões desnecessárias no servidor do bot.
        </p>
      </div>
    </div>
  )

  const inner = (
    <div className="space-y-6">
      {headerBlock}
      {status === 'idle' && (
        <div className="flex flex-col items-center gap-6 py-2 text-center">
          <div className="rounded-2xl bg-slate-100/90 dark:bg-slate-800/80 p-6 ring-1 ring-slate-200/60 dark:ring-slate-700/60">
            <QrCode className="mx-auto h-12 w-12 text-slate-500 dark:text-slate-400" />
          </div>
          <p className="max-w-md text-sm text-slate-600 dark:text-slate-400">
            No celular: <span className="font-medium text-slate-800 dark:text-slate-200">WhatsApp</span> → Configurações → Aparelhos conectados → Conectar um aparelho. Depois toque em{' '}
            <span className="font-medium text-slate-800 dark:text-slate-200">Gerar QR Code</span> aqui e escaneie.
          </p>
          <div className="flex w-full max-w-md flex-col gap-3 sm:flex-row sm:justify-center">
            <Button
              type="button"
              onClick={handleCreateSession}
              disabled={loading}
              className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Preparando…
                </>
              ) : (
                'Gerar QR Code'
              )}
            </Button>
            <Button type="button" variant="outline" onClick={probeExistingSession} disabled={loading} className="border-slate-300 dark:border-slate-600">
              Já conectei — verificar agora
            </Button>
          </div>
        </div>
      )}

      {status === 'checking' && (
        <div className="flex flex-col items-center justify-center py-12">
          <Loader2 className="mb-4 h-10 w-10 animate-spin text-emerald-600" />
          <p className="text-sm text-slate-600 dark:text-slate-400">Consultando o status no bot…</p>
        </div>
      )}

      {status === 'loading' && (
        <div className="flex flex-col items-center justify-center py-10">
          <Loader2 className="mb-4 h-12 w-12 animate-spin text-emerald-600" />
          <p className="text-slate-600 dark:text-slate-400">Preparando sessão e QR Code…</p>
        </div>
      )}

      {status === 'qr_pending' && qrCode && (
        <div className="flex flex-col items-center justify-center py-4">
          <div className="mb-4 flex items-center justify-center rounded-lg border-2 border-slate-200 bg-white p-4 dark:border-slate-600 dark:bg-slate-900">
            {qrCode && typeof qrCode === 'string' && qrCode.length > 100 && !qrCode.includes('@') ? (
              (() => {
                // Normalizar o QR Code - garantir formato correto
                let normalizedQR = qrCode.trim()
                
                // Se não começa com data:image, adicionar o prefixo
                if (!normalizedQR.startsWith('data:image')) {
                  if (normalizedQR.includes('@')) {
                    normalizedQR = ''
                  } else if (normalizedQR.length > 100) {
                    normalizedQR = `data:image/png;base64,${normalizedQR}`
                  } else {
                    // Se tem caracteres inválidos, tentar extrair apenas a parte base64
                    const parts = normalizedQR.split(',')
                    if (parts.length > 1) {
                      // Pegar a última parte (geralmente é o base64)
                      const base64Part = parts[parts.length - 1]
                      if (base64Part && base64Part.length > 50) {
                        normalizedQR = `data:image/png;base64,${base64Part}`
                      }
                    }
                  }
                }
                
                return (
                  <img
                    key={normalizedQR.substring(0, 50)} // Force re-render if QR changes
                    src={normalizedQR}
                    alt="QR Code WhatsApp"
                    className="w-64 h-64"
                    onError={(e) => {
                      console.error('[QR Code] Erro ao carregar imagem:', e)
                      console.error('[QR Code] QR Code que falhou (primeiros 200 chars):', normalizedQR.substring(0, 200))
                      setStatus('error')
                      setMessage('Erro ao carregar QR Code. Tente recriar a sessão.')
                    }}
                    onLoad={() => {
                      console.log('[QR Code] ✅ Imagem carregada com sucesso!')
                    }}
                  />
                )
              })()
            ) : (
              <div className="w-64 h-64 flex items-center justify-center bg-gray-100 rounded">
                <p className="text-gray-500 text-sm text-center p-4">
                  QR Code inválido ou não disponível
                </p>
              </div>
            )}
          </div>
          <p className="mb-4 max-w-md text-center text-sm text-slate-600 dark:text-slate-400">
            {message || 'Abra o WhatsApp no seu celular, vá em Configurações > Aparelhos conectados > Conectar um aparelho e escaneie este QR Code'}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={checkStatus} variant="outline" size="sm" className="mb-2 border-slate-300 dark:border-slate-600">
              <RefreshCw className="mr-2 h-4 w-4" />
              Verificar conexão
            </Button>
          </div>
        </div>
      )}

      {status === 'connecting' && (
        <div className="flex flex-col items-center justify-center py-8">
          <Loader2 className="w-12 h-12 text-green-600 animate-spin mb-4" />
          <p className="text-gray-600">{message || 'Conectando... Aguarde'}</p>
          <p className="text-xs text-gray-400 mt-2">Aguardando QR Code...</p>
        </div>
      )}

      {status === 'qr_pending' && !qrCode && (
        <div className="flex flex-col items-center justify-center py-8">
          <Loader2 className="w-12 h-12 text-green-600 animate-spin mb-4" />
          <p className="text-gray-600">Aguardando QR Code...</p>
          <p className="text-xs text-gray-400 mt-2">O QR Code será exibido em breve</p>
        </div>
      )}

      {status === 'ready' && (
        <div className="flex flex-col items-center justify-center py-8">
          <CheckCircle2 className="w-16 h-16 text-green-600 mb-4" />
          <p className="text-lg font-semibold text-green-700 mb-2">
            WhatsApp Conectado!
          </p>
          <p className="text-sm text-gray-600 text-center mb-4">
            {message || 'Seu WhatsApp está conectado e pronto para enviar mensagens'}
          </p>
          <div className="flex gap-2">
            <Button
              onClick={async () => {
                if (!sessionId) return
                setLoading(true)
                try {
                  // Deleta a sessão atual
                  const response = await fetch(`/api/whatsapp/session?sessionId=${sessionId}`, {
                    method: 'DELETE',
                    cache: 'no-store',
                  })
                  const result = await response.json()
                  
                  if (result.success) {
                    toast({
                      title: 'Desconectado',
                      description: 'Para usar o bot de novo, clique em “Gerar QR Code”.',
                    })
                    setSessionId(null)
                    setStatus('idle')
                    setQrCode(null)
                    setMessage('')
                  } else {
                    toast({
                      title: 'Erro ao desconectar',
                      description: result.error || 'Não foi possível desconectar a sessão',
                      variant: 'destructive',
                    })
                  }
                } catch (error: any) {
                  console.error('[QR Code] Erro ao desconectar:', error)
                  toast({
                    title: 'Erro ao desconectar',
                    description: error.message || 'Erro ao desconectar a sessão',
                    variant: 'destructive',
                  })
                } finally {
                  setLoading(false)
                }
              }}
              variant="outline"
              size="sm"
              disabled={loading || !sessionId}
            >
              <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Desconectando…' : 'Desconectar'}
            </Button>
            <Button onClick={probeExistingSession} variant="outline" size="sm" className="border-slate-300 dark:border-slate-600">
              <RefreshCw className="mr-2 h-4 w-4" />
              Verificar de novo
            </Button>
          </div>
        </div>
      )}

      {status === 'error' && (
        <div className="flex flex-col items-center justify-center py-8">
          <XCircle className="w-16 h-16 text-red-600 mb-4" />
          <p className="text-lg font-semibold text-red-700 mb-2">
            Erro ao Conectar
          </p>
          <p className="mb-4 text-center text-sm text-slate-600 dark:text-slate-400">
            {message || 'Não foi possível criar a sessão WhatsApp'}
          </p>
          <Button
            onClick={handleCreateSession}
            variant="outline"
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Tentar Novamente
          </Button>
        </div>
      )}

      {status !== 'idle' && status !== 'checking' && status !== 'loading' && status !== 'ready' && (
        <div className="border-t border-slate-200 pt-4 dark:border-slate-700">
          <Button
            onClick={handleCreateSession}
            variant="outline"
            size="sm"
            disabled={loading}
            className="w-full border-slate-300 dark:border-slate-600"
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Nova tentativa / novo QR
          </Button>
        </div>
      )}
    </div>
  )

  if (embedded) {
    return (
      <div className="mt-2 border-t border-slate-200 pt-6 dark:border-slate-700">
        {inner}
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-gradient-to-br from-white via-white to-slate-50/90 p-6 shadow-xl dark:border-slate-700/90 dark:from-slate-900 dark:via-slate-900 dark:to-slate-950 sm:p-8">
      {inner}
    </div>
  )
}
