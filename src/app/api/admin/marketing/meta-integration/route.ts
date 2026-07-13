import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import { prisma } from '@/lib/prisma/client'

type MetaAdsIntegration = {
  enabled?: boolean
  appId?: string | null
  adAccountId?: string | null
  pixelId?: string | null
  accessToken?: string | null
  lastUpdatedAt?: string | null
}

function maskToken(token: string | null | undefined) {
  if (!token) return ''
  if (token.length <= 8) return '********'
  return `${token.slice(0, 4)}********${token.slice(-4)}`
}

function readMetaFromIntegrations(integrations: unknown): MetaAdsIntegration {
  if (!integrations || typeof integrations !== 'object') return {}
  const root = integrations as Record<string, unknown>
  const meta = root.metaAds
  if (!meta || typeof meta !== 'object') return {}
  return meta as MetaAdsIntegration
}

async function ensureSuperAdmin() {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'SUPER_ADMIN') return null
  return session
}

export async function GET() {
  const session = await ensureSuperAdmin()
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const settings = await prisma.globalSettings.findUnique({
    where: { key: 'global' },
    select: { integrations: true },
  })
  const meta = readMetaFromIntegrations(settings?.integrations)
  return NextResponse.json({
    enabled: Boolean(meta.enabled),
    appId: meta.appId || '',
    adAccountId: meta.adAccountId || '',
    pixelId: meta.pixelId || '',
    accessTokenMasked: maskToken(meta.accessToken || ''),
    hasAccessToken: Boolean(meta.accessToken),
    lastUpdatedAt: meta.lastUpdatedAt || null,
  })
}

export async function PATCH(request: NextRequest) {
  const session = await ensureSuperAdmin()
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const body = await request.json().catch(() => ({}))

  const enabled = Boolean(body.enabled)
  const appId = typeof body.appId === 'string' ? body.appId.trim() : ''
  const adAccountId = typeof body.adAccountId === 'string' ? body.adAccountId.trim() : ''
  const pixelId = typeof body.pixelId === 'string' ? body.pixelId.trim() : ''
  const accessToken = typeof body.accessToken === 'string' ? body.accessToken.trim() : ''

  const before = await prisma.globalSettings.findUnique({
    where: { key: 'global' },
    select: { integrations: true, defaultCommission: true, defaultWithdrawalFee: true },
  })

  const root =
    before?.integrations && typeof before.integrations === 'object'
      ? (before.integrations as Record<string, unknown>)
      : {}
  const prevMeta = readMetaFromIntegrations(root)

  const nextMeta: MetaAdsIntegration = {
    ...prevMeta,
    enabled,
    appId: appId || null,
    adAccountId: adAccountId || null,
    pixelId: pixelId || null,
    accessToken: accessToken || prevMeta.accessToken || null,
    lastUpdatedAt: new Date().toISOString(),
  }

  const mergedIntegrations = {
    ...root,
    metaAds: nextMeta,
  }

  await prisma.globalSettings.upsert({
    where: { key: 'global' },
    create: {
      key: 'global',
      defaultCommission: before?.defaultCommission ?? 5,
      defaultWithdrawalFee: before?.defaultWithdrawalFee ?? 0,
      integrations: mergedIntegrations as any,
    },
    update: {
      integrations: mergedIntegrations as any,
    },
  })

  return NextResponse.json({ success: true })
}
