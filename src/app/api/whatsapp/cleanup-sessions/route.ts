import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { listSessions, deleteSession, getSessionStatus } from '@/lib/whatsapp/bot-session'
import { resolveTenantWhatsAppBotCredentials } from '@/lib/whatsapp/resolve-tenant-bot-credentials'
import { getWhatsAppBotInternalBaseUrl, resolveBotApiUrlForServerCalls } from '@/lib/whatsapp/bot-api-base-url'

/**
 * Limpa sessões desconectadas do WhatsApp
 * Pode ser chamado manualmente ou periodicamente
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
        whatsappClientId: true,
        whatsappBotToken: true,
        whatsappWebhookUrl: true,
      },
    })

    const resolved = resolveTenantWhatsAppBotCredentials(
      tenant?.whatsappClientId,
      tenant?.whatsappBotToken
    )
    if (!tenant || !resolved?.clientId || !resolved.apiKey) {
      return NextResponse.json(
        { error: 'WhatsApp não está configurado' },
        { status: 400 }
      )
    }

    const { clientId, apiKey } = resolved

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

    console.log('[Cleanup Sessions] 🧹 Iniciando limpeza de sessões desconectadas...')

    // Lista todas as sessões
    const listResult = await listSessions(botApiUrl, clientId, apiKey)
    
    if (!listResult.success || !listResult.sessions) {
      return NextResponse.json({
        success: false,
        error: listResult.error || 'Erro ao listar sessões',
        deleted: 0,
      })
    }

    if (!Array.isArray(listResult.sessions) || listResult.sessions.length === 0) {
      return NextResponse.json({
        success: true,
        deleted: 0,
        message: 'Nenhuma sessão encontrada',
      })
    }

    let deleted = 0
    const sessionsToDelete: any[] = []

    // Verifica o status de cada sessão e marca para deletar as desconectadas/pendentes
    // LIMPEZA AGRESSIVA: Deleta TODAS as sessões que não estão READY/AUTHENTICATED
    // Isso resolve o problema "Não é possível conectar novos dispositivos"
    for (const session of listResult.sessions) {
      // Mantém apenas READY ou AUTHENTICATED - marca TODAS as outras para deletar
      if (session.status !== 'READY' && session.status !== 'AUTHENTICATED') {
        // Para sessões DISCONNECTED ou FAILED, deleta imediatamente sem verificar
        if (session.status === 'DISCONNECTED' || session.status === 'FAILED') {
          sessionsToDelete.push(session)
          console.log(`[Cleanup Sessions] 🗑️ Sessão ${session.sessionId} (${session.status}) marcada para deletar`)
        } else {
          // Para outras sessões (QR_CODE_PENDING, CONNECTING, etc), verifica status real antes de deletar
          if (session.sessionId) {
            try {
              const statusResult = await getSessionStatus(botApiUrl, clientId, session.sessionId, apiKey)
              if (statusResult.success && statusResult.status) {
                const currentStatus = statusResult.status.status
                // Se não está READY/AUTHENTICATED, deleta
                if (currentStatus !== 'READY' && currentStatus !== 'AUTHENTICATED') {
                  sessionsToDelete.push(session)
                  console.log(`[Cleanup Sessions] 🗑️ Sessão ${session.sessionId} (status real: ${currentStatus}) marcada para deletar`)
                } else {
                  console.log(`[Cleanup Sessions] ✅ Sessão ${session.sessionId} está ${currentStatus}. Mantendo.`)
                }
              } else {
                // Se não conseguiu verificar, mas o status na lista indica que não está READY, deleta
                sessionsToDelete.push(session)
                console.log(`[Cleanup Sessions] 🗑️ Sessão ${session.sessionId} (status não verificado, mas na lista está ${session.status}) marcada para deletar`)
              }
            } catch (error: any) {
              // Se erro ao verificar (incluindo rate limiting), deleta se não está READY na lista
              console.warn(`[Cleanup Sessions] ⚠️ Erro ao verificar status da sessão ${session.sessionId}:`, error.message)
              sessionsToDelete.push(session)
            }
          }
        }
      } else {
        console.log(`[Cleanup Sessions] ✅ Mantendo sessão READY/AUTHENTICATED: ${session.sessionId}`)
      }
    }

    console.log(`[Cleanup Sessions] 🗑️ Encontradas ${sessionsToDelete.length} sessões para deletar`)

    // Deleta as sessões
    for (const session of sessionsToDelete) {
      try {
        const deleteResult = await deleteSession(botApiUrl, clientId, session.sessionId, apiKey)
        if (deleteResult.success) {
          deleted++
          console.log(`[Cleanup Sessions] ✅ Sessão ${session.sessionId} deletada`)
        } else {
          console.warn(`[Cleanup Sessions] ⚠️ Falha ao deletar sessão ${session.sessionId}:`, deleteResult.error)
        }
        // Pequeno delay entre deleções
        await new Promise(resolve => setTimeout(resolve, 300))
      } catch (error: any) {
        console.error(`[Cleanup Sessions] ❌ Erro ao deletar sessão ${session.sessionId}:`, error.message)
      }
    }

    return NextResponse.json({
      success: true,
      deleted,
      total: listResult.sessions.length,
      message: `${deleted} sessão(ões) desconectada(s) foram removidas`,
    })
  } catch (error: any) {
    console.error('[Cleanup Sessions] ❌ Erro:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao limpar sessões' },
      { status: 500 }
    )
  }
}
