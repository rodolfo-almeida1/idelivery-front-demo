import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { Prisma } from '@prisma/client'

/** Busca o user_id da conta MP usando o Access Token fornecido. Retorna null em caso de falha. */
async function fetchMercadoPagoUserId(accessToken: string): Promise<string | null> {
  try {
    const res = await fetch('https://api.mercadopago.com/users/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    })
    if (!res.ok) return null
    const data = await res.json()
    return data?.id ? String(data.id) : null
  } catch {
    return null
  }
}

// Retorna configs sem expor valores sensíveis completos
export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const configs = await prisma.paymentGatewayConfig.findMany({
      where: { tenantId },
      orderBy: { gateway: 'asc' },
    })

    // Mascara credenciais - só mostra últimos caracteres
    const safe = configs.map((c) => ({
      id: c.id,
      gateway: c.gateway,
      isActive: c.isActive,
      config: c.config ?? {},
      hasApiKey: !!c.apiKey,
      hasApiSecret: !!c.apiSecret,
      hasPublicKey: !!c.publicKey,
      hasWebhookSecret: !!c.webhookSecret,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    }))

    return NextResponse.json({ configs: safe })
  } catch (error) {
    console.error('Error fetching payment gateway configs:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar configurações' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const { gateway, isActive, apiKey, apiSecret, publicKey, webhookSecret, config: gatewayExtraConfig } = body

    if (!gateway || !['STRIPE', 'MERCADO_PAGO', 'PAGSEGURO', 'ASAAS'].includes(gateway)) {
      return NextResponse.json(
        { error: 'Gateway inválido. Use: STRIPE, MERCADO_PAGO, PAGSEGURO ou ASAAS' },
        { status: 400 }
      )
    }

    const data: {
      isActive?: boolean
      apiKey?: string | null
      apiSecret?: string | null
      publicKey?: string | null
      webhookSecret?: string | null
      config?: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput
    } = {}
    if (typeof isActive === 'boolean') data.isActive = isActive
    if (apiKey !== undefined) data.apiKey = apiKey || null
    if (apiSecret !== undefined) data.apiSecret = apiSecret || null
    if (publicKey !== undefined) data.publicKey = publicKey || null
    if (webhookSecret !== undefined) data.webhookSecret = webhookSecret || null

    // Para MP com credenciais próprias: busca o user_id do MP automaticamente e persiste no config
    let mpUserIdFromApi: string | null = null
    if (gateway === 'MERCADO_PAGO' && apiKey) {
      mpUserIdFromApi = await fetchMercadoPagoUserId(apiKey)
    }

    if (gatewayExtraConfig !== undefined || mpUserIdFromApi) {
      // Carrega config existente para mesclar (não perder campos já salvos)
      const existing = await prisma.paymentGatewayConfig.findUnique({
        where: { tenantId_gateway: { tenantId, gateway } },
        select: { config: true },
      })
      const existingConfig =
        existing?.config && typeof existing.config === 'object' && !Array.isArray(existing.config)
          ? (existing.config as Record<string, unknown>)
          : {}

      const incomingConfig =
        gatewayExtraConfig && typeof gatewayExtraConfig === 'object' && !Array.isArray(gatewayExtraConfig)
          ? (gatewayExtraConfig as Record<string, unknown>)
          : {}

      const mergedConfig: Record<string, unknown> = {
        ...existingConfig,
        ...incomingConfig,
      }

      if (mpUserIdFromApi) mergedConfig.mpUserId = mpUserIdFromApi

      data.config = mergedConfig as Prisma.InputJsonValue
    }

    const savedConfig = await prisma.paymentGatewayConfig.upsert({
      where: {
        tenantId_gateway: {
          tenantId,
          gateway,
        },
      },
      create: {
        tenantId,
        gateway,
        isActive: data.isActive ?? false,
        apiKey: data.apiKey ?? null,
        apiSecret: data.apiSecret ?? null,
        publicKey: data.publicKey ?? null,
        webhookSecret: data.webhookSecret ?? null,
      },
      update: data,
    })

    return NextResponse.json({
      config: {
        id: savedConfig.id,
        gateway: savedConfig.gateway,
        isActive: savedConfig.isActive,
        hasApiKey: !!savedConfig.apiKey,
        hasApiSecret: !!savedConfig.apiSecret,
        hasPublicKey: !!savedConfig.publicKey,
        hasWebhookSecret: !!savedConfig.webhookSecret,
        config: savedConfig.config ?? {},
      },
    })
  } catch (error) {
    console.error('Error saving payment gateway config:', error)
    return NextResponse.json(
      { error: 'Erro ao salvar configuração' },
      { status: 500 }
    )
  }
}
