import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { resolveEvolutionBaseUrl } from '@/lib/whatsapp/evolution-config'
import { resolveTenantWhatsAppBotCredentials } from '@/lib/whatsapp/resolve-tenant-bot-credentials'

/**
 * Endpoint de debug para verificar configuração do WhatsApp
 */
export async function GET(request: NextRequest) {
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
        phone: true,
        whatsappEnabled: true,
        whatsappBotActive: true,
        whatsappClientId: true,
        whatsappWebhookUrl: true,
        whatsappBotToken: true,
      },
    })

    if (!tenant) {
      return NextResponse.json({ error: 'Tenant não encontrado' }, { status: 404 })
    }

    // Teste leve: usa apenas uma chamada ao bot para reduzir chance de rate-limit
    let botStatus = 'não testado'
    let botDetails = null
    let sessionStatus: any = { status: 'não disponível' }

    const botEnabled = tenant.whatsappEnabled && tenant.whatsappBotActive !== false
    const hasCredentials = !!tenant.whatsappClientId && !!tenant.whatsappWebhookUrl && !!tenant.whatsappBotToken

    if (!botEnabled) {
      botStatus = '⏸️ Bot pausado'
      sessionStatus = { status: 'BOT_DISABLED', details: 'Bot pausado pelo lojista' }
    } else if (!hasCredentials) {
      botStatus = '⚠️ Não configurado'
      sessionStatus = { status: 'NOT_CONFIGURED', details: 'Faltam credenciais do bot' }
    } else {
      try {
        const resolved = resolveTenantWhatsAppBotCredentials(
          tenant.whatsappClientId,
          tenant.whatsappBotToken
        )
        if (!resolved?.clientId || !resolved.apiKey) {
          botStatus = '⚠️ Credenciais inválidas'
          sessionStatus = { status: 'NOT_CONFIGURED', details: 'Client ID / API key não puderam ser interpretados' }
        } else {
        const botBaseUrl = resolveEvolutionBaseUrl(tenant.whatsappWebhookUrl)

        const { clientId, apiKey } = resolved
        const { fetchBotSessionListResponse } = await import('@/lib/whatsapp/bot-session')
        const sessionRes = await fetchBotSessionListResponse(botBaseUrl, clientId, apiKey, AbortSignal.timeout(5000))

        if (sessionRes.status === 429) {
          botStatus = '❌ Erro 429'
          botDetails = { error: 'Muitas requisições deste IP, tente novamente mais tarde.' }
          sessionStatus = { status: '❌ Erro 429', details: 'Muitas requisições deste IP, tente novamente mais tarde.' }
        } else if (sessionRes.ok) {
          const data = await sessionRes.json().catch(() => null)
          botStatus = '✅ Online'
          botDetails = data
          sessionStatus = data ?? { status: 'sem dados' }
        } else {
          const errorText = await sessionRes.text().catch(() => '')
          botStatus = `❌ Erro ${sessionRes.status}`
          botDetails = { error: errorText }
          sessionStatus = { status: `❌ Erro ${sessionRes.status}`, details: errorText }
        }
        }
      } catch (e) {
        botStatus = `❌ ${e instanceof Error ? e.message : 'Erro ao conectar'}`
        sessionStatus = { status: botStatus }
      }
    }

    const webhookUrl = `${process.env.NEXTAUTH_URL || 'http://localhost:3003'}/api/whatsapp/webhook`

    return NextResponse.json({
      timestamp: new Date().toISOString(),
      tenant: {
        id: tenant.id,
        name: tenant.name,
        phone: tenant.phone,
        whatsappEnabled: tenant.whatsappEnabled,
        whatsappBotActive: tenant.whatsappBotActive,
        whatsappClientId: tenant.whatsappClientId,
        whatsappWebhookUrl: tenant.whatsappWebhookUrl,
        hasToken: !!tenant.whatsappBotToken,
        tokenPrefix: tenant.whatsappBotToken?.substring(0, 10) + '...',
      },
      bot: {
        status: botStatus,
        details: botDetails,
      },
      session: sessionStatus,
      webhook: {
        url: webhookUrl,
        expectedPayload: {
          clientId: tenant.whatsappClientId || 'SEU_CLIENT_ID',
          from: '5587999999999',
          message: 'teste',
          type: 'text'
        },
        curlExample: `curl -X POST ${webhookUrl} -H "Content-Type: application/json" -d '${JSON.stringify({
          clientId: tenant.whatsappClientId || 'SEU_CLIENT_ID',
          from: '5587999999999',
          message: 'oi',
          type: 'text'
        })}'`
      },
      checks: {
        hasClientId: !!tenant.whatsappClientId,
        hasWebhookUrl: !!tenant.whatsappWebhookUrl,
        hasToken: !!tenant.whatsappBotToken,
        isEnabled: tenant.whatsappEnabled,
        isActive: tenant.whatsappBotActive !== false,
        allGood: !!(
          tenant.whatsappClientId && 
          tenant.whatsappWebhookUrl && 
          tenant.whatsappBotToken && 
          tenant.whatsappEnabled && 
          tenant.whatsappBotActive !== false
        )
      }
    })
  } catch (error) {
    console.error('Error in WhatsApp debug:', error)
    return NextResponse.json({ 
      error: 'Internal error',
      details: error instanceof Error ? error.message : String(error)
    }, { status: 500 })
  }
}
