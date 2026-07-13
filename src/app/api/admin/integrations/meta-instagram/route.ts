import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import { prisma } from '@/lib/prisma/client'
import {
  getPlatformInstagramIntegration,
  maskSecret,
  testInstagramIntegration,
} from '@/lib/integrations/meta/instagram-client'

function envConfigured(name: string) {
  return Boolean(process.env[name]?.trim())
}

async function ensureSuperAdmin() {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'SUPER_ADMIN') return null
  return session
}

function webhookUrlFromRequest(request: NextRequest) {
  return `${request.nextUrl.origin}/api/integrations/meta/instagram/webhook`
}

export async function GET(request: NextRequest) {
  const session = await ensureSuperAdmin()
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const config = await getPlatformInstagramIntegration()
  const recentLeads = await (prisma as any).instagramLead.findMany({
    orderBy: { updatedAt: 'desc' },
    take: 12,
    select: {
      id: true,
      instagramUserId: true,
      username: true,
      displayName: true,
      storeName: true,
      phone: true,
      status: true,
      leadTier: true,
      score: true,
      summary: true,
      lastContactAt: true,
      updatedAt: true,
      conversations: {
        orderBy: { lastMessageAt: 'desc' },
        take: 1,
        select: { status: true, lastMessageText: true, lastMessageAt: true },
      },
    },
  })
  return NextResponse.json({
    enabled: Boolean(config?.enabled),
    appId: config?.appId || '',
    appSecretMasked: maskSecret(config?.appSecret),
    verifyTokenMasked: maskSecret(config?.verifyToken),
    accessTokenMasked: maskSecret(config?.accessToken),
    pageId: config?.pageId || '',
    instagramBusinessAccountId: config?.instagramBusinessAccountId || '',
    webhookUrl: config?.webhookUrl || webhookUrlFromRequest(request),
    status: config?.status || 'DISCONNECTED',
    hasAppSecret: Boolean(config?.appSecret),
    hasVerifyToken: Boolean(config?.verifyToken),
    hasAccessToken: Boolean(config?.accessToken),
    envOverrides: {
      appId: envConfigured('META_APP_ID'),
      appSecret: envConfigured('META_APP_SECRET'),
      verifyToken: envConfigured('META_VERIFY_TOKEN'),
      accessToken: envConfigured('META_INSTAGRAM_ACCESS_TOKEN'),
      pageId: envConfigured('META_PAGE_ID'),
      instagramBusinessAccountId: envConfigured('META_INSTAGRAM_BUSINESS_ACCOUNT_ID'),
      webhookUrl: envConfigured('META_INSTAGRAM_WEBHOOK_URL'),
    },
    recentLeads,
  })
}

export async function PATCH(request: NextRequest) {
  const session = await ensureSuperAdmin()
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const existing = await (prisma as any).instagramIntegration.findFirst({
    where: { scope: 'PLATFORM' },
    orderBy: { createdAt: 'asc' },
  })

  const data = {
    scope: 'PLATFORM',
    enabled: Boolean(body.enabled),
    appId: typeof body.appId === 'string' ? body.appId.trim() || null : existing?.appId || null,
    pageId: typeof body.pageId === 'string' ? body.pageId.trim() || null : existing?.pageId || null,
    instagramBusinessAccountId:
      typeof body.instagramBusinessAccountId === 'string'
        ? body.instagramBusinessAccountId.trim() || null
        : existing?.instagramBusinessAccountId || null,
    webhookUrl:
      typeof body.webhookUrl === 'string'
        ? body.webhookUrl.trim() || webhookUrlFromRequest(request)
        : existing?.webhookUrl || webhookUrlFromRequest(request),
    status: Boolean(body.enabled) ? 'CONFIGURED' : 'DISABLED',
    ...(typeof body.appSecret === 'string' && body.appSecret.trim()
      ? { appSecret: body.appSecret.trim() }
      : {}),
    ...(typeof body.verifyToken === 'string' && body.verifyToken.trim()
      ? { verifyToken: body.verifyToken.trim() }
      : {}),
    ...(typeof body.accessToken === 'string' && body.accessToken.trim()
      ? { accessToken: body.accessToken.trim() }
      : {}),
  }

  const saved = existing
    ? await (prisma as any).instagramIntegration.update({ where: { id: existing.id }, data })
    : await (prisma as any).instagramIntegration.create({ data })

  return NextResponse.json({ success: true, id: saved.id })
}

export async function POST() {
  const session = await ensureSuperAdmin()
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const config = await getPlatformInstagramIntegration()
  if (!config) return NextResponse.json({ ok: false, error: 'Integração não configurada' }, { status: 400 })

  const result = await testInstagramIntegration(config)
  await (prisma as any).instagramIntegration.update({
    where: { id: config.id },
    data: {
      status: result.ok ? 'CONNECTED' : 'FAILED',
      lastError: result.ok ? null : result.error,
      lastVerifiedAt: result.ok ? new Date() : null,
      metadata: result.ok ? { testProfile: result.profile } : { testError: result.raw || result.error },
    },
  })

  return NextResponse.json(result)
}
