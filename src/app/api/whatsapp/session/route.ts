import { NextRequest, NextResponse } from 'next/server'
import { TenantStatus } from '@prisma/client'
import { isSubscriptionAccountBlocked } from '@/lib/tenant/blocking'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import {
  createWhatsAppSession,
  getQRCode,
  getSessionStatus,
  cleanupOldSessions,
  listSessions,
  fetchBotSessionListResponse,
  deleteSession,
} from '@/lib/whatsapp/bot-session'
import { createBotClient } from '@/lib/whatsapp/bot-client'
import { resolveTenantWhatsAppBotCredentials } from '@/lib/whatsapp/resolve-tenant-bot-credentials'
import {
  getWhatsAppBotInternalBaseUrl,
  resolveBotApiUrlForServerCalls,
} from '@/lib/whatsapp/bot-api-base-url'
import { isLegacyWhatsAppBotBaseUrl } from '@/lib/whatsapp/resolve-evolution-server-url'
import { buildBotIntegrationFetchHeaders } from '@/lib/whatsapp/bot-session'
import { whatsappBotCircuitBreaker } from '@/lib/resilience/circuit-breaker'

// Lock para evitar múltiplas requisições simultâneas para o mesmo tenant
const pendingRequests = new Map<string, Promise<any>>()
const checkStatusCache = new Map<string, { at: number; payload: any }>()
const CHECK_STATUS_TTL_MS = 25000
const sessionPollCache = new Map<string, { at: number; payload: any }>()
const SESSION_POLL_TTL_MS = 12000
const pendingSessionPolls = new Map<string, Promise<NextResponse>>()
const botCooldownUntil = new Map<string, number>()
const BOT_COOLDOWN_MS = 30000

/**
 * Cria uma sessão WhatsApp para o tenant
 */
export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        name: true,
        status: true,
        isBlocked: true,
        blockedReason: true,
        whatsappEnabled: true,
        whatsappWebhookUrl: true,
        whatsappClientId: true,
        whatsappBotToken: true,
      },
    })

    if (!tenant) {
      return NextResponse.json({ error: 'Tenant não encontrado' }, { status: 404 })
    }
    if (isSubscriptionAccountBlocked(tenant)) {
      return NextResponse.json(
        { error: 'Conta com assinatura bloqueada. Regularize o plano para usar o bot WhatsApp.' },
        { status: 403 }
      )
    }

    let clientId = tenant.whatsappClientId?.trim() || null
    let apiKey = tenant.whatsappBotToken?.trim() || null

    // Se o tenant não tem Client ID ou Token (tenants antigos), cria agora no bot
    if (!clientId || !apiKey) {
      console.log(`[Session API POST] 🔄 Tenant antigo detectado (${tenant.id}). Criando cliente no bot...`)
      try {
        const created = await createBotClient(getWhatsAppBotInternalBaseUrl(), tenant.name, tenant.id)
        if (created.success && created.data) {
          clientId = created.data.id
          apiKey = created.data.apiKey

          await prisma.tenant.update({
            where: { id: tenant.id },
            data: {
              whatsappClientId: clientId,
              whatsappBotToken: apiKey,
              whatsappEnabled: true,
              whatsappWebhookUrl: getWhatsAppBotInternalBaseUrl(),
            },
          })
          console.log(`[Session API POST] ✅ Cliente criado e tenant atualizado: ${clientId}`)
        } else {
          throw new Error('Resposta inválida do bot ao criar cliente')
        }
      } catch (error: any) {
        console.error('[Session API POST] ❌ Erro ao criar cliente para tenant antigo:', error)
        return NextResponse.json(
          { error: `Não foi possível configurar o WhatsApp para sua loja: ${error.message}` },
          { status: 500 }
        )
      }
    }

    const resolvedPost = resolveTenantWhatsAppBotCredentials(clientId, apiKey)
    if (!resolvedPost?.clientId || !resolvedPost.apiKey) {
      return NextResponse.json(
        {
          error:
            'Credenciais do WhatsApp inválidas ou incompletas (client ID / API key). Limpe a sessão na página de integrações e clique em Conectar de novo.',
        },
        { status: 400 }
      )
    }
    const finalClientId = resolvedPost.clientId
    const finalApiKey = resolvedPost.apiKey

    let botApiUrl = tenant.whatsappWebhookUrl
      ?.replace(/\/api\/v1\/integration.*$/, '')
      .replace(/\/webhook.*$/, '')
      .replace(/\/send.*$/, '')
      .replace(/\/$/, '') || getWhatsAppBotInternalBaseUrl()
    
    // Se for localhost na VPS, substitui pelo IP correto
    if (botApiUrl.includes('localhost') && process.env.NODE_ENV === 'production') {
      botApiUrl = getWhatsAppBotInternalBaseUrl()
    }
    
    // Garante que não sobrou nenhum fragmento de rota na URL base
    botApiUrl = botApiUrl.replace(/\/api\/v1.*$/, '').replace(/\/$/, '')
    botApiUrl = resolveBotApiUrlForServerCalls(botApiUrl)

    if (isLegacyWhatsAppBotBaseUrl(tenant.whatsappWebhookUrl)) {
      await prisma.tenant
        .update({
          where: { id: tenant.id },
          data: { whatsappWebhookUrl: botApiUrl },
        })
        .catch(() => null)
    }

    console.log('[Session API POST] Bot API URL:', botApiUrl)

    // Lock: verifica se já há uma requisição em andamento para este tenant
    const requestKey = `${finalClientId}`
    if (pendingRequests.has(requestKey)) {
      console.log('[Session API POST] ⚠️ Já há uma requisição em andamento para este tenant. Aguardando resultado...')
      try {
        const existingRequest = pendingRequests.get(requestKey)!
        const result = await existingRequest
        return result
      } catch (error) {
        // Se a requisição anterior falhou, continua para criar nova
        pendingRequests.delete(requestKey)
      }
    }

    // Cria promise para a requisição atual
    const requestPromise = (async () => {
      // PRIMEIRO: Verifica sessões existentes e limpa desconectadas
      console.log('[Session API POST] Verificando sessões existentes e limpando desconectadas...')
      
      let readySessionFound: any = null
      let hasRateLimitInCheck = false
      
      let checkStatusResponse: Response | undefined
      const LIST_MAX_ATTEMPTS = 4
      for (let listAttempt = 1; listAttempt <= LIST_MAX_ATTEMPTS; listAttempt++) {
        if (listAttempt > 1) {
          await new Promise((resolve) => setTimeout(resolve, 800 * listAttempt))
        }
        try {
          const res = await fetchBotSessionListResponse(botApiUrl, finalClientId, finalApiKey, AbortSignal.timeout(12000))
          if (res.status === 429) {
            console.warn(`[Session API POST] ⚠️ 429 na listagem de sessões (${listAttempt}/${LIST_MAX_ATTEMPTS})`)
            if (listAttempt < LIST_MAX_ATTEMPTS) continue
            return NextResponse.json(
              {
                error:
                  'Muitas requisições ao bot WhatsApp. O sistema está temporariamente bloqueado. Aguarde 60-120 segundos e tente novamente. Por favor, não clique várias vezes no botão.',
              },
              { status: 429 }
            )
          }
          checkStatusResponse = res
          break
        } catch (fetchErr: any) {
          console.warn('[Session API POST] Erro ao buscar lista de sessões:', fetchErr?.name, fetchErr?.message)
          if (fetchErr?.name === 'AbortError' && listAttempt < LIST_MAX_ATTEMPTS) {
            continue
          }
          checkStatusResponse = undefined
          break
        }
      }

      try {
        if (checkStatusResponse?.ok) {
          const sessionsData = await checkStatusResponse.json()
          if (sessionsData.success && sessionsData.data && Array.isArray(sessionsData.data)) {
            console.log(`[Session API POST] Encontradas ${sessionsData.data.length} sessões existentes`)
            
            // PRIORIDADE 1: Limpar TODAS as sessões DISCONNECTED/FAILED imediatamente
            // Isso é crítico quando usuário desconecta pelo celular
            const disconnectedSessions = sessionsData.data.filter((s: any) => 
              s.status === 'DISCONNECTED' || s.status === 'FAILED'
            )
            
            if (disconnectedSessions.length > 0) {
              console.log(`[Session API POST] 🧹 Encontradas ${disconnectedSessions.length} sessões desconectadas. Limpando...`)
              
              // Deleta todas as sessões desconectadas em paralelo (com limite para evitar rate limiting)
              for (const session of disconnectedSessions) {
                try {
                  const deleteResult = await deleteSession(botApiUrl, finalClientId, session.sessionId, finalApiKey)
                  if (deleteResult.success) {
                    console.log(`[Session API POST] ✅ Sessão desconectada ${session.sessionId} removida`)
                  } else {
                    console.warn(`[Session API POST] ⚠️ Falha ao remover sessão desconectada ${session.sessionId}:`, deleteResult.error)
                  }
                  // Pequeno delay entre deleções para evitar rate limiting
                  await new Promise(resolve => setTimeout(resolve, 300))
                } catch (error: any) {
                  console.warn(`[Session API POST] ⚠️ Erro ao deletar sessão desconectada ${session.sessionId}:`, error.message)
                }
              }
              
              console.log(`[Session API POST] ✅ ${disconnectedSessions.length} sessões desconectadas limpas`)
              // Aguarda um pouco após limpar para o bot processar
              await new Promise(resolve => setTimeout(resolve, 1000))
            }
            
            // PRIORIDADE 2: Procura por sessão READY/AUTHENTICATED e verifica status REAL
            // É importante verificar o status real porque pode ter sido desconectada pelo celular
            // mas ainda não atualizado na lista
            const readySession = sessionsData.data.find((s: any) => 
              s.status === 'READY' || s.status === 'AUTHENTICATED'
            )
            
            // Se encontrou sessão READY na lista, verifica status REAL (crítico após desconexão pelo celular)
            if (readySession) {
              console.log(`[Session API POST] Sessão READY encontrada na lista: ${readySession.sessionId}. Verificando status real...`)
              try {
                const statusResult = await getSessionStatus(botApiUrl, finalClientId, readySession.sessionId, finalApiKey)
                if (statusResult.success && statusResult.status) {
                  const realStatus = statusResult.status.status
                  if (realStatus === 'READY' || realStatus === 'AUTHENTICATED') {
                    console.log(`[Session API POST] ✅ Sessão READY confirmada (status real): ${readySession.sessionId}`)
                    readySessionFound = { ...readySession, realStatus }
                  } else if (realStatus === 'DISCONNECTED' || realStatus === 'FAILED') {
                    // Sessão estava marcada como READY mas na verdade foi desconectada pelo celular!
                    console.log(`[Session API POST] ⚠️ Sessão estava marcada como READY mas status real é ${realStatus} (desconectada pelo celular). Limpando...`)
                    try {
                      await deleteSession(botApiUrl, finalClientId, readySession.sessionId, finalApiKey)
                      console.log(`[Session API POST] ✅ Sessão desconectada ${readySession.sessionId} removida`)
                      await new Promise(resolve => setTimeout(resolve, 1000))
                    } catch (error: any) {
                      console.warn(`[Session API POST] ⚠️ Erro ao deletar sessão desconectada:`, error.message)
                    }
                    // Não marca como found, vai criar nova sessão
                  } else {
                    console.log(`[Session API POST] ⚠️ Sessão na lista estava READY mas status real é ${realStatus}`)
                    // Não é READY, não usa esta sessão
                  }
                }
              } catch (error: any) {
                // Se erro ao verificar (incluindo rate limiting), retorna erro
                if (error?.status === 429 || error?.message?.includes('429')) {
                  console.warn(`[Session API POST] ⚠️ Rate limiting ao verificar status da sessão READY. Retornando erro.`)
                  hasRateLimitInCheck = true
                } else {
                  console.warn(`[Session API POST] ⚠️ Erro ao verificar status da sessão READY:`, error.message)
                  // Em caso de erro, não usa esta sessão (mais seguro criar nova)
                }
              }
            }
            
            // PRIORIDADE 3: Se não encontrou READY válida, procura por sessão pendente
            // Mas só usa se não encontrou READY válida (evita usar sessão órfã)
            if (!readySessionFound && !hasRateLimitInCheck) {
              const pendingSession = sessionsData.data.find((s: any) => 
                (s.status === 'QR_CODE_PENDING' || s.status === 'CONNECTING') &&
                // Garante que não é uma sessão desconectada que está na lista com status errado
                s.status !== 'DISCONNECTED' && s.status !== 'FAILED'
              )
              
              if (pendingSession) {
                console.log(`[Session API POST] Sessão pendente encontrada na lista: ${pendingSession.sessionId}`)
                readySessionFound = pendingSession
              }
            }
          }
        }
      } catch (checkError: any) {
        const errMsg = String(checkError?.message || '')
        if (checkError?.status === 429 || errMsg.includes('429')) {
          hasRateLimitInCheck = true
          console.warn('[Session API POST] ⚠️ Rate limiting ao processar resposta da lista de sessões.')
        } else {
          console.warn('[Session API POST] Erro ao verificar sessões existentes (não crítico):', checkError)
        }
      }
      
      // Se detectou rate limiting na verificação, retorna erro imediatamente
      if (hasRateLimitInCheck) {
        console.log('[Session API POST] ❌ Rate limiting detectado. Retornando erro imediatamente.')
        return NextResponse.json(
          { 
            error: 'Muitas requisições ao bot WhatsApp. O sistema está temporariamente bloqueado. Aguarde 60-120 segundos e tente novamente. Por favor, não clique várias vezes no botão.'
          },
          { status: 429 }
        )
      }
      
      // Se encontrou sessão READY ou pendente, retorna ela
      if (readySessionFound) {
        let sessionStatus = readySessionFound.realStatus || readySessionFound.status
        
        // Se está READY ou AUTHENTICATED, retorna sem QR Code
        if (sessionStatus === 'READY' || sessionStatus === 'AUTHENTICATED') {
          console.log('[Session API POST] ✅ Retornando sessão READY existente')
          return NextResponse.json({
            success: true,
            data: {
              sessionId: readySessionFound.sessionId,
              status: sessionStatus,
              message: 'Sessão já existe e está pronta',
              qrCode: null,
            },
          })
        }
        
        // Se está aguardando QR Code (QR_CODE_PENDING ou CONNECTING), tenta obter QR Code
        if (sessionStatus === 'QR_CODE_PENDING' || sessionStatus === 'CONNECTING') {
          console.log('[Session API POST] ⏳ Sessão pendente encontrada, tentando obter QR Code...')
          
          // Aguarda um pouco antes de buscar o QR Code
          await new Promise(resolve => setTimeout(resolve, 1000))
          
          // Tenta obter o QR Code desta sessão existente (sem verificar status novamente para evitar rate limiting)
          const qrResult = await getQRCode(botApiUrl, finalClientId, readySessionFound.sessionId, finalApiKey)
          
          if (qrResult.success && qrResult.qrCode) {
            console.log('[Session API POST] ✅ QR Code obtido para sessão existente')
            return NextResponse.json({
              success: true,
              data: {
                sessionId: readySessionFound.sessionId,
                status: sessionStatus,
                qrCode: qrResult.qrCode,
                message: 'Escaneie o QR Code com seu WhatsApp',
              },
            })
          } else {
            console.log('[Session API POST] ⚠️ QR Code não disponível ainda, mas sessão existe. Status:', sessionStatus)
            // Retorna a sessão mesmo sem QR Code (o frontend vai buscar novamente via polling)
            return NextResponse.json({
              success: true,
              data: {
                sessionId: readySessionFound.sessionId,
                status: sessionStatus,
                qrCode: null,
                message: 'Aguardando QR Code...',
              },
            })
          }
        }
      }

      // Verifica se circuit breaker está aberto e tenta resetar se necessário
      if (whatsappBotCircuitBreaker.getState() === 'OPEN') {
        console.log('[Session API POST] ⚠️ Circuit breaker está aberto. Tentando resetar...')
        whatsappBotCircuitBreaker.reset()
        // Aguarda mais tempo quando circuit breaker estava aberto (bot estava sobrecarregado)
        await new Promise(resolve => setTimeout(resolve, 10000)) // 10 segundos
      }

      // Limpeza automática já foi feita acima antes de criar nova sessão
      // Isso garante que sessões desconectadas pelo celular sejam removidas
      console.log('[Session API POST] Limpeza automática de sessões desconectadas já realizada. Criando nova sessão...')
      
      console.log('[Session API POST] Criando nova sessão...')
      
      // Cria a sessão (apenas 1 tentativa - retorna erro imediato para rate limiting)
      let sessionResult = await createWhatsAppSession(botApiUrl, finalClientId, finalApiKey, 1)
      
      // Se receber erro de limite de dispositivos, faz limpeza agressiva e tenta novamente
      if (!sessionResult.success && (sessionResult.error?.includes('Não é possível conectar') || sessionResult.error?.includes('dispositivos no momento'))) {
        console.log('[Session API POST] ⚠️ Erro de limite de dispositivos detectado. Fazendo limpeza agressiva de sessões...')
        
        // Limpa TODAS as sessões que não estão READY/AUTHENTICATED
        try {
          const listResult = await listSessions(botApiUrl, finalClientId, finalApiKey)
          if (listResult.success && listResult.sessions && Array.isArray(listResult.sessions)) {
            console.log(`[Session API POST] 🧹 Encontradas ${listResult.sessions.length} sessões. Limpando todas exceto READY/AUTHENTICATED...`)
            
            let deletedCount = 0
            for (const session of listResult.sessions) {
              // Mantém apenas READY ou AUTHENTICATED - deleta TODAS as outras
              if (session.status !== 'READY' && session.status !== 'AUTHENTICATED') {
                try {
                  console.log(`[Session API POST] 🗑️ Deletando sessão ${session.sessionId} (status: ${session.status})`)
                  const deleteResult = await deleteSession(botApiUrl, finalClientId, session.sessionId, finalApiKey)
                  if (deleteResult.success) {
                    deletedCount++
                    console.log(`[Session API POST] ✅ Sessão ${session.sessionId} deletada`)
                  }
                  await new Promise(resolve => setTimeout(resolve, 500)) // Delay entre deleções
                } catch (error: any) {
                  console.warn(`[Session API POST] ⚠️ Erro ao deletar sessão ${session.sessionId}:`, error.message)
                }
              } else {
                console.log(`[Session API POST] ✅ Mantendo sessão READY/AUTHENTICATED: ${session.sessionId}`)
              }
            }
            
            console.log(`[Session API POST] ✅ ${deletedCount} sessões deletadas. Aguardando 10 segundos antes de tentar novamente...`)
            await new Promise(resolve => setTimeout(resolve, 10000)) // Aguarda 10s após limpar
            
            // Tenta criar sessão novamente após limpar
            console.log('[Session API POST] Tentando criar sessão novamente após limpeza...')
            sessionResult = await createWhatsAppSession(botApiUrl, finalClientId, finalApiKey, 1)
            
            // Se ainda der erro de limite após limpar, retorna erro
            if (!sessionResult.success && (sessionResult.error?.includes('Não é possível conectar') || sessionResult.error?.includes('dispositivos no momento'))) {
              return NextResponse.json(
                { 
                  error: 'Não é possível conectar novos dispositivos no momento. O WhatsApp está bloqueando novas conexões. Se você já tem uma sessão READY ativa, use ela. Caso contrário, aguarde 5-10 minutos e tente novamente, ou desconecte manualmente todas as sessões do WhatsApp Web no seu celular primeiro.'
                },
                { status: 429 }
              )
            }
          }
        } catch (cleanupError: any) {
          console.error('[Session API POST] Erro ao fazer limpeza agressiva:', cleanupError)
          // Se erro na limpeza, retorna o erro original
          return NextResponse.json(
            { 
              error: sessionResult.error || 'Não é possível conectar novos dispositivos no momento. Tente limpar as sessões manualmente.'
            },
            { status: 429 }
          )
        }
      }
      
      // Se receber erro de rate limiting, retorna erro imediatamente (não aguarda)
      if (!sessionResult.success && sessionResult.error?.includes('Muitas requisições')) {
        console.log('[Session API POST] ❌ Rate limiting detectado. Retornando erro imediatamente.')
        return NextResponse.json(
          { 
            error: 'Muitas requisições ao bot WhatsApp. O sistema está temporariamente bloqueado. Aguarde 60-120 segundos e tente novamente. Por favor, não clique várias vezes no botão.'
          },
          { status: 429 }
        )
      }

      if (!sessionResult.success) {
        // Log do erro completo para debug
        console.error('[Session API POST] ❌ Erro ao criar sessão:', {
          success: sessionResult.success,
          error: sessionResult.error,
          data: sessionResult.data,
        })
        
        // Se o erro mencionar biblioteca do sistema, retorna mensagem mais clara
        const errorMessage = sessionResult.error || 'Erro ao criar sessão'
        const isSystemError = errorMessage.includes('libatk') || errorMessage.includes('shared libraries')
        const isRateLimit = errorMessage.includes('Muitas requisições') || errorMessage.includes('429')
        const isDeviceLimit = errorMessage.includes('Não é possível conectar') || errorMessage.includes('dispositivos no momento')
        const isQRNotAvailable = errorMessage.includes('QR Code não disponível') || errorMessage.includes('sessão não encontrada')
        
        // Se a sessão foi criada mas não tem QR Code, retorna a sessão mesmo assim (frontend vai buscar via polling)
        if (sessionResult.data?.sessionId && isQRNotAvailable) {
          console.log('[Session API POST] ⚠️ Sessão criada mas QR Code não disponível ainda. Retornando sessão para polling...')
          return NextResponse.json({
            success: true,
            data: {
              sessionId: sessionResult.data.sessionId,
              status: sessionResult.data.status || 'QR_CODE_PENDING',
              qrCode: null,
              message: 'Sessão criada. Aguardando QR Code...',
            },
          })
        }
        
        return NextResponse.json(
          { 
            success: false,
            error: isSystemError 
              ? 'O bot precisa de bibliotecas do sistema instaladas. Entre em contato com o suporte técnico.'
              : isRateLimit
              ? 'Muitas requisições ao bot WhatsApp. Aguarde 60-120 segundos e tente novamente. Por favor, não clique várias vezes no botão.'
              : isDeviceLimit
              ? 'Não é possível conectar novos dispositivos no momento. O WhatsApp está bloqueando novas conexões. Aguarde alguns minutos e tente novamente, ou desconecte manualmente todas as sessões do WhatsApp Web no seu celular primeiro.'
              : errorMessage 
          },
          { status: isRateLimit ? 429 : isDeviceLimit ? 429 : isQRNotAvailable ? 500 : 500 }
        )
      }

      // Se a sessão foi criada, tenta obter o QR Code
      let qrCode: string | undefined = undefined
      if (sessionResult.data?.sessionId) {
        console.log('[Session API POST] ✅ Sessão criada com sucesso. Tentando obter QR Code...', {
          sessionId: sessionResult.data.sessionId,
          status: sessionResult.data.status,
        })
        
        // Aguarda um pouco antes de buscar o QR Code (o bot pode precisar de tempo para gerar)
        // Aumenta o tempo de espera para dar mais tempo ao bot gerar o QR Code
        await new Promise(resolve => setTimeout(resolve, 3000)) // 3 segundos
        
        try {
          const qrResult = await getQRCode(
            botApiUrl,
            finalClientId,
            sessionResult.data.sessionId,
            finalApiKey
          )

          console.log('[Session API POST] Resultado ao buscar QR Code:', {
            success: qrResult.success,
            hasQRCode: !!qrResult.qrCode,
            error: qrResult.error,
            sessionId: sessionResult.data.sessionId,
          })

          if (qrResult.success && qrResult.qrCode) {
            qrCode = qrResult.qrCode
            console.log('[Session API POST] ✅ QR Code obtido com sucesso!')
          } else {
            console.warn('[Session API POST] ⚠️ QR Code não disponível ainda:', qrResult.error)
            // Não é erro fatal - o frontend vai buscar via polling
            // Retorna a sessão mesmo sem QR Code
          }
        } catch (qrError: any) {
          console.error('[Session API POST] ❌ Erro ao buscar QR Code (não crítico):', qrError)
          // Não é erro fatal - o frontend vai buscar via polling
          // Retorna a sessão mesmo sem QR Code
        }
      } else {
        console.error('[Session API POST] ❌ Sessão criada mas sem sessionId:', sessionResult)
        // Se não tem sessionId, lança erro que será capturado pelo catch da promise
        throw new Error('Sessão criada mas sem sessionId. Tente novamente.')
      }

      // Verifica se sessionId existe antes de criar resposta (dupla verificação)
      if (!sessionResult.data?.sessionId) {
        throw new Error('Sessão criada mas sem sessionId. Tente novamente.')
      }
      
      // Retorna resposta mesmo sem QR Code (frontend vai buscar via polling)
      const responseData = {
        success: true,
        data: {
          sessionId: sessionResult.data.sessionId,
          status: sessionResult.data.status || 'QR_CODE_PENDING',
          qrCode: qrCode || null,
          message: qrCode 
            ? 'Escaneie o QR Code com seu WhatsApp' 
            : (sessionResult.data?.message || 'Sessão criada. Aguardando QR Code...'),
        },
      }
      
      console.log('[Session API POST] ✅ Retornando resposta:', {
        success: responseData.success,
        hasSessionId: !!responseData.data.sessionId,
        hasQRCode: !!responseData.data.qrCode,
        status: responseData.data.status,
      })

      // Retorna resposta com status 200 (sucesso)
      return NextResponse.json(responseData, { status: 200 })
    })().catch((error: any) => {
      // Captura qualquer erro não tratado dentro da promise assíncrona
      console.error('[Session API POST] ❌ Erro não tratado dentro da promise:', error)
      
      // Retorna resposta de erro apropriada
      return NextResponse.json(
        { 
          success: false,
          error: error?.message || 'Erro ao criar sessão' 
        },
        { status: 500 }
      )
    })

    // Adiciona promise ao map e aguarda resultado
    pendingRequests.set(requestKey, requestPromise)
    
    try {
      const result = await requestPromise
      // Garante que a promise é removida do map após concluir (sucesso ou erro)
      pendingRequests.delete(requestKey)
      return result
    } catch (error: any) {
      // Remove promise do map em caso de erro
      pendingRequests.delete(requestKey)
      
      // Se o erro já é uma NextResponse (retornada pela promise), propaga ela
      if (error && typeof error === 'object' && 'status' in error && 'json' in error) {
        console.error('[Session API POST] ❌ Erro capturado (já é NextResponse):', error.status)
        return error
      }
      
      // Se não é NextResponse, loga e retorna erro 500
      console.error('[Session API POST] ❌ Erro não tratado na promise:', error)
      return NextResponse.json(
        { 
          success: false,
          error: error?.message || 'Erro ao criar sessão' 
        },
        { status: 500 }
      )
    }
  } catch (error: any) {
    console.error('[Session API POST] ❌ Erro no try-catch externo:', error)
    
    // Tenta limpar a promise do map (pode não ter sido criada)
    // Como não temos acesso ao tenant aqui, tentamos limpar todas as promises pendentes deste tipo
    // Na prática, isso não é crítico pois as promises expiram naturalmente
    
    return NextResponse.json(
      { 
        success: false,
        error: error?.message || 'Erro ao criar sessão' 
      },
      { status: 500 }
    )
  }
}

/**
 * Obtém o status da sessão atual ou QR Code de uma sessão específica
 */
export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const sessionId = searchParams.get('sessionId')
    const checkStatus = searchParams.get('checkStatus') === 'true'
    const checkStatusFresh = searchParams.get('fresh') === 'true' || searchParams.get('fresh') === '1'

    // Se checkStatus=true, verifica se existe sessão ativa sem precisar de sessionId
    if (checkStatus && !sessionId) {
      if (!checkStatusFresh) {
        const cached = checkStatusCache.get(tenantId)
        if (cached && Date.now() - cached.at < CHECK_STATUS_TTL_MS) {
          return NextResponse.json(cached.payload)
        }
      }

      const tenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
          id: true,
          name: true,
          status: true,
          isBlocked: true,
          blockedReason: true,
          whatsappEnabled: true,
          whatsappBotActive: true,
          whatsappClientId: true,
          whatsappBotToken: true,
          whatsappWebhookUrl: true,
        },
      })

      if (!tenant) {
        return NextResponse.json({ error: 'Tenant não encontrado' }, { status: 404 })
      }
      if (isSubscriptionAccountBlocked(tenant)) {
        const payload = {
          success: false,
          data: {
            status: 'SUBSCRIPTION_BLOCKED',
            message: 'Assinatura vencida. Regularize o plano para usar o bot.',
          },
        }
        checkStatusCache.set(tenantId, { at: Date.now(), payload })
        return NextResponse.json(payload, { status: 403 })
      }

      if (!tenant.whatsappEnabled || tenant.whatsappBotActive === false) {
        const payload = {
          success: false,
          data: {
            status: 'BOT_DISABLED',
            message: 'Bot pausado ou WhatsApp desativado',
          },
        }
        checkStatusCache.set(tenantId, { at: Date.now(), payload })
        return NextResponse.json(payload)
      }

      let clientId = tenant.whatsappClientId?.trim() || null
      let apiKey = tenant.whatsappBotToken?.trim() || null

      // Se não tem credenciais, tenta criar agora (mesma lógica do POST)
      if (!clientId || !apiKey) {
        console.log(`[Session API GET] 🔄 Tenant antigo detectado (${tenant.id}) em checkStatus. Criando cliente no bot...`)
        try {
          const created = await createBotClient(getWhatsAppBotInternalBaseUrl(), tenant.name, tenant.id)
          if (created.success && created.data) {
            clientId = created.data.id
            apiKey = created.data.apiKey
            await prisma.tenant.update({
              where: { id: tenant.id },
              data: {
                whatsappClientId: clientId,
                whatsappBotToken: apiKey,
                whatsappEnabled: true,
                whatsappWebhookUrl: getWhatsAppBotInternalBaseUrl(),
              },
            })
          }
        } catch (e) {
          console.error('[Session API GET] Erro ao criar cliente automático:', e)
        }
      }

      if (!clientId || !apiKey) {
        const payload = {
          success: false,
          data: {
            status: 'NOT_CONFIGURED',
            message: 'WhatsApp não configurado',
          },
        }
        checkStatusCache.set(tenantId, { at: Date.now(), payload })
        return NextResponse.json(payload)
      }

      const resolvedGet = resolveTenantWhatsAppBotCredentials(clientId, apiKey)
      if (!resolvedGet?.clientId || !resolvedGet.apiKey) {
        const payload = {
          success: false,
          data: {
            status: 'NOT_CONFIGURED',
            message: 'Credenciais do WhatsApp inválidas. Reconfigure a integração.',
          },
        }
        checkStatusCache.set(tenantId, { at: Date.now(), payload })
        return NextResponse.json(payload)
      }
      const finalApiKey = resolvedGet.apiKey
      const finalClientId = resolvedGet.clientId

      let botApiUrl = tenant.whatsappWebhookUrl
        ?.replace(/\/api\/v1\/integration.*$/, '')
        .replace(/\/webhook.*$/, '')
        .replace(/\/send.*$/, '')
        .replace(/\/$/, '') || getWhatsAppBotInternalBaseUrl()
      
      if (botApiUrl.includes('localhost') && process.env.NODE_ENV === 'production') {
        botApiUrl = getWhatsAppBotInternalBaseUrl()
      }

      // Garante que não sobrou nenhum fragmento de rota na URL base
      botApiUrl = botApiUrl.replace(/\/api\/v1.*$/, '').replace(/\/$/, '')
      botApiUrl = resolveBotApiUrlForServerCalls(botApiUrl)

      const maybeStaleCheckCache = !checkStatusFresh ? checkStatusCache.get(tenantId) : undefined

      // Busca sessões do cliente (retries para 429/timeout — vários tenants compartilham o mesmo IP até o bot)
      try {
        let listResponse: Response | undefined
        const LIST_GET_ATTEMPTS = 4
        for (let a = 1; a <= LIST_GET_ATTEMPTS; a++) {
          if (a > 1) {
            await new Promise((r) => setTimeout(r, 700 * a))
          }
          try {
            const res = await fetchBotSessionListResponse(botApiUrl, finalClientId, finalApiKey, AbortSignal.timeout(10000))
            if (res.status === 429) {
              console.warn(`[Session API GET] 429 na listagem checkStatus (${a}/${LIST_GET_ATTEMPTS})`)
              if (a < LIST_GET_ATTEMPTS) continue
              if (
                maybeStaleCheckCache &&
                Date.now() - maybeStaleCheckCache.at < CHECK_STATUS_TTL_MS
              ) {
                return NextResponse.json(maybeStaleCheckCache.payload)
              }
              return NextResponse.json({
                success: false,
                data: {
                  status: 'RATE_LIMIT',
                  message: 'Muitas requisições no bot. Aguarde alguns segundos.',
                },
              })
            }
            listResponse = res
            break
          } catch (listErr: any) {
            console.warn('[Session API GET] Erro ao listar sessões (checkStatus):', listErr?.name)
            if (listErr?.name === 'AbortError' && a < LIST_GET_ATTEMPTS) continue
            listResponse = undefined
            break
          }
        }

        if (listResponse?.ok) {
          const sessionsData = await listResponse.json()
          if (sessionsData.success && sessionsData.data && Array.isArray(sessionsData.data)) {
            const byPriority = [...sessionsData.data].sort((a: any, b: any) => {
              const score = (s: string) =>
                s === 'READY' || s === 'AUTHENTICATED' ? 3 :
                s === 'QR_CODE_PENDING' || s === 'CONNECTING' ? 2 : 1
              return score(String(b?.status || '')) - score(String(a?.status || ''))
            })

            for (const candidate of byPriority) {
              const listStatus = String(candidate?.status || '')
              if (!['READY', 'AUTHENTICATED', 'QR_CODE_PENDING', 'CONNECTING'].includes(listStatus)) {
                continue
              }

              if (listStatus === 'READY' || listStatus === 'AUTHENTICATED') {
                const statusResult = await getSessionStatus(
                  botApiUrl,
                  finalClientId,
                  candidate.sessionId,
                  finalApiKey,
                  2
                )
                if (!statusResult.success || !statusResult.status?.status) {
                  continue
                }
                const live = String(statusResult.status.status)
                if (live === 'READY' || live === 'AUTHENTICATED') {
                  const payload = {
                    success: true,
                    data: {
                      sessionId: candidate.sessionId,
                      status: live,
                      qrCode: null,
                      message: 'Sessão ativa e confirmada no bot',
                    },
                  }
                  checkStatusCache.set(tenantId, { at: Date.now(), payload })
                  return NextResponse.json(payload)
                }
                if (live === 'DISCONNECTED' || live === 'FAILED') {
                  await deleteSession(botApiUrl, finalClientId, candidate.sessionId, finalApiKey).catch(() => {})
                }
                continue
              }

              let qrCode: string | null = null
              if (listStatus === 'QR_CODE_PENDING' || listStatus === 'CONNECTING') {
                const qrResult = await getQRCode(botApiUrl, finalClientId, candidate.sessionId, finalApiKey)
                if (qrResult.success && qrResult.qrCode) {
                  qrCode = qrResult.qrCode
                }
              }

              const payload = {
                success: true,
                data: {
                  sessionId: candidate.sessionId,
                  status: listStatus,
                  qrCode,
                  message: qrCode ? 'Escaneie o QR Code com seu WhatsApp' : 'Sessão encontrada',
                },
              }
              checkStatusCache.set(tenantId, { at: Date.now(), payload })
              return NextResponse.json(payload)
            }
          }
        }
      } catch (error) {
        console.warn('[Session API GET] Erro ao verificar sessões:', error)
      }

      const payload = {
        success: false,
        data: {
          status: 'NOT_FOUND',
          message: 'Nenhuma sessão ativa encontrada',
        },
      }
      checkStatusCache.set(tenantId, { at: Date.now(), payload })
      return NextResponse.json(payload)
    }

    if (!sessionId) {
      return NextResponse.json(
        { error: 'sessionId é obrigatório ou use checkStatus=true' },
        { status: 400 }
      )
    }

    const pollCacheKey = `${tenantId}:${sessionId}`
    const cachedPoll = sessionPollCache.get(pollCacheKey)
    if (cachedPoll && Date.now() - cachedPoll.at < SESSION_POLL_TTL_MS) {
      return NextResponse.json(cachedPoll.payload)
    }
    const botCooldownAt = botCooldownUntil.get(pollCacheKey)
    if (botCooldownAt && botCooldownAt > Date.now()) {
      if (cachedPoll) {
        return NextResponse.json(cachedPoll.payload)
      }
      return NextResponse.json({
        success: true,
        data: {
          sessionId,
          status: 'QR_CODE_PENDING',
          qrCode: null,
          message: 'Aguardando o bot liberar novas tentativas (30s)...',
        },
      })
    }
    if (pendingSessionPolls.has(pollCacheKey)) {
      return pendingSessionPolls.get(pollCacheKey)!
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        name: true,
        status: true,
        isBlocked: true,
        blockedReason: true,
        whatsappClientId: true,
        whatsappBotToken: true,
        whatsappWebhookUrl: true,
      },
    })

    if (!tenant) {
      return NextResponse.json({ error: 'Tenant não encontrado' }, { status: 404 })
    }
    if (isSubscriptionAccountBlocked(tenant)) {
      return NextResponse.json(
        { error: 'Conta com assinatura bloqueada. Regularize o plano para usar o bot WhatsApp.' },
        { status: 403 }
      )
    }

    let clientId = tenant.whatsappClientId?.trim() || null
    let apiKey = tenant.whatsappBotToken?.trim() || null

    // Se não tem credenciais (tenants antigos), tenta criar agora
    if (!clientId || !apiKey) {
      console.log(`[Session API GET] 🔄 Tenant antigo detectado (${tenant.id}) em GET sessionId. Criando cliente no bot...`)
      try {
        const created = await createBotClient(getWhatsAppBotInternalBaseUrl(), tenant.name, tenant.id)
        if (created.success && created.data) {
          clientId = created.data.id
          apiKey = created.data.apiKey
          await prisma.tenant.update({
            where: { id: tenant.id },
            data: {
              whatsappClientId: clientId,
              whatsappBotToken: apiKey,
              whatsappEnabled: true,
              whatsappWebhookUrl: getWhatsAppBotInternalBaseUrl(),
            },
          })
        }
      } catch (e) {
        console.error('[Session API GET] Erro ao criar cliente automático:', e)
      }
    }

    if (!clientId || !apiKey) {
      return NextResponse.json(
        { error: 'WhatsApp não configurado para este tenant' },
        { status: 400 }
      )
    }

    const resolvedPoll = resolveTenantWhatsAppBotCredentials(clientId, apiKey)
    if (!resolvedPoll?.clientId || !resolvedPoll.apiKey) {
      return NextResponse.json(
        { error: 'Credenciais do WhatsApp inválidas. Reconfigure a integração.' },
        { status: 400 }
      )
    }
    const finalApiKey = resolvedPoll.apiKey
    const finalClientId = resolvedPoll.clientId

    let botApiUrl = tenant.whatsappWebhookUrl
      ?.replace(/\/api\/v1\/integration.*$/, '')
      .replace(/\/webhook.*$/, '')
      .replace(/\/send.*$/, '')
      .replace(/\/$/, '') || getWhatsAppBotInternalBaseUrl()
    
    // Se for localhost na VPS, substitui pelo IP correto
    if (botApiUrl.includes('localhost') && process.env.NODE_ENV === 'production') {
      botApiUrl = getWhatsAppBotInternalBaseUrl()
    }
    
    // Garante que não sobrou nenhum fragmento de rota na URL base
    botApiUrl = botApiUrl.replace(/\/api\/v1.*$/, '').replace(/\/$/, '')
    botApiUrl = resolveBotApiUrlForServerCalls(botApiUrl)
    
    console.log('[Session API GET] Bot API URL:', botApiUrl)

    // PRIORIDADE 1: Verifica status primeiro (mais importante que QR Code)
    const pollPromise = (async () => {
      console.log('[Session API GET] Verificando status:', { botApiUrl, clientId: finalClientId, sessionId })
      
      let status = 'QR_CODE_PENDING'
      let message = 'Aguardando QR Code'
      let qrCode: string | null = null
      
      try {
      const statusResult = await getSessionStatus(botApiUrl, finalClientId, sessionId, finalApiKey)
      console.log('[Session API GET] Resultado do status:', {
        success: statusResult.success,
        status: statusResult.status?.status,
        message: statusResult.status?.message
      })
      
      if (statusResult.success && statusResult.status) {
        status = statusResult.status.status || status
        message = statusResult.status.message || message
        
        // Se está READY, retorna imediatamente sem buscar QR Code
        if (status === 'READY' || status === 'AUTHENTICATED') {
          console.log('[Session API GET] Sessão READY! Retornando imediatamente.')
          const payload = {
            success: true,
            data: {
              sessionId,
              status,
              qrCode: null,
              message: message || 'WhatsApp conectado com sucesso!',
            },
          }
          sessionPollCache.set(pollCacheKey, { at: Date.now(), payload })
          return NextResponse.json(payload)
        }
      } else if (!statusResult.success) {
        console.warn('[Session API GET] Erro ao obter status:', statusResult.error)
        const isRateLimit =
          statusResult.error?.includes('429') ||
          statusResult.error?.toLowerCase().includes('muitas requisições')
        if (isRateLimit) {
          botCooldownUntil.set(pollCacheKey, Date.now() + BOT_COOLDOWN_MS)
          if (cachedPoll) {
            return NextResponse.json(cachedPoll.payload)
          }
          return NextResponse.json(
            {
              success: false,
              data: {
                sessionId,
                status: 'RATE_LIMIT',
                qrCode: null,
                message: 'Muitas requisições no bot. Aguarde 20-30 segundos.',
              },
            },
            { status: 429 }
          )
        }
        // Continua para tentar obter QR Code mesmo com erro no status
      }
      } catch (error: any) {
      console.warn('[Session API GET] Erro ao obter status (não crítico):', error.message)
      // Continua para tentar obter QR Code
      }

      // PRIORIDADE 2: Se não está READY, tenta obter QR Code
      console.log('[Session API GET] Buscando QR Code:', { botApiUrl, clientId: finalClientId, sessionId })
      
      const qrResult = await getQRCode(botApiUrl, finalClientId, sessionId, finalApiKey)

      if (qrResult.success && qrResult.qrCode) {
        qrCode = qrResult.qrCode
        console.log('[Session API GET] QR Code obtido com sucesso!')
      } else if (!qrResult.success && status !== 'READY' && status !== 'AUTHENTICATED') {
      // Se não conseguiu QR Code e não está READY, pode estar em transição
      console.warn('[Session API GET] QR Code não disponível:', qrResult.error)
      const isRateLimit =
        qrResult.error?.includes('429') ||
        qrResult.error?.toLowerCase().includes('muitas requisições')
      if (isRateLimit && cachedPoll) {
        botCooldownUntil.set(pollCacheKey, Date.now() + BOT_COOLDOWN_MS)
        return NextResponse.json(cachedPoll.payload)
      }
      }

      const payload = {
        success: true,
        data: {
          sessionId,
          status,
          qrCode,
          message,
        },
      }
      sessionPollCache.set(pollCacheKey, { at: Date.now(), payload })
      return NextResponse.json(payload)
    })()

    pendingSessionPolls.set(pollCacheKey, pollPromise)
    try {
      const response = await pollPromise
      return response
    } finally {
      pendingSessionPolls.delete(pollCacheKey)
    }
  } catch (error: any) {
    console.error('Error getting QR Code:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao obter QR Code' },
      { status: 500 }
    )
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const sessionId = searchParams.get('sessionId')

    if (!sessionId) {
      return NextResponse.json(
        { error: 'sessionId é obrigatório' },
        { status: 400 }
      )
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        status: true,
        isBlocked: true,
        blockedReason: true,
        whatsappClientId: true,
        whatsappBotToken: true,
        whatsappWebhookUrl: true,
      },
    })

    if (!tenant) {
      return NextResponse.json({ error: 'Tenant não encontrado' }, { status: 404 })
    }
    if (isSubscriptionAccountBlocked(tenant)) {
      return NextResponse.json(
        { error: 'Conta com assinatura bloqueada. Regularize o plano para usar o bot WhatsApp.' },
        { status: 403 }
      )
    }

    const resolvedDel = resolveTenantWhatsAppBotCredentials(
      tenant.whatsappClientId,
      tenant.whatsappBotToken
    )
    if (!resolvedDel?.clientId || !resolvedDel.apiKey) {
      return NextResponse.json(
        { error: 'WhatsApp não configurado para este tenant' },
        { status: 400 }
      )
    }
    const { clientId, apiKey } = resolvedDel

    let botApiUrl = tenant.whatsappWebhookUrl
      ?.replace(/\/api\/v1\/integration.*$/, '')
      .replace(/\/webhook.*$/, '')
      .replace(/\/send.*$/, '')
      .replace(/\/$/, '') || getWhatsAppBotInternalBaseUrl()
    
    // Se for localhost na VPS, substitui pelo IP correto
    if (botApiUrl.includes('localhost') && process.env.NODE_ENV === 'production') {
      botApiUrl = getWhatsAppBotInternalBaseUrl()
    }

    // Garante que não sobrou nenhum fragmento de rota na URL base
    botApiUrl = botApiUrl.replace(/\/api\/v1.*$/, '').replace(/\/$/, '')
    botApiUrl = resolveBotApiUrlForServerCalls(botApiUrl)

    // Deleta a sessão
    const deleteResult = await deleteSession(botApiUrl, clientId, sessionId, apiKey)

    if (!deleteResult.success) {
      return NextResponse.json(
        { error: deleteResult.error || 'Erro ao deletar sessão' },
        { status: 500 }
      )
    }

    checkStatusCache.delete(tenantId)

    return NextResponse.json({
      success: true,
      message: 'Sessão deletada com sucesso',
    })
  } catch (error: any) {
    console.error('Error deleting session:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao deletar sessão' },
      { status: 500 }
    )
  }
}
