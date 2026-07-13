import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'

function cleanParam(value: unknown, max = 255): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  return trimmed.slice(0, max)
}

function onlyDigits(value: string | null) {
  if (!value) return null
  const digits = value.replace(/\D+/g, '')
  return digits || null
}

function detectPaidTraffic(input: {
  source?: string | null
  medium?: string | null
  fbclid?: string | null
  gclid?: string | null
}) {
  if (input.fbclid || input.gclid) return true
  const source = (input.source || '').toLowerCase()
  const medium = (input.medium || '').toLowerCase()
  const paidMediumHints = ['cpc', 'ppc', 'paid', 'paid_social', 'social_paid', 'performance_max']
  const paidSourceHints = ['facebook', 'instagram', 'meta', 'google', 'google_ads', 'tiktok']
  if (paidMediumHints.some((hint) => medium.includes(hint))) return true
  if (paidSourceHints.some((hint) => source.includes(hint))) return true
  return false
}

function calcLeadScore(input: {
  isPaidTraffic: boolean
  hasPhone: boolean
  hasStoreName: boolean
  hasEmail: boolean
}) {
  let score = 30
  if (input.isPaidTraffic) score += 20
  if (input.hasPhone) score += 20
  if (input.hasStoreName) score += 15
  if (input.hasEmail) score += 10
  const clamped = Math.max(0, Math.min(100, Math.round(score)))
  const leadTier = clamped >= 75 ? 'HOT' : clamped >= 50 ? 'WARM' : 'COLD'
  return { score: clamped, leadTier }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))

    const name = cleanParam(body?.name, 180)
    const storeName = cleanParam(body?.storeName, 180)
    const email = cleanParam(body?.email, 190)?.toLowerCase() || null
    const phoneRaw = cleanParam(body?.phone, 40)
    const phone = onlyDigits(phoneRaw)

    if (!email && !phone) {
      return NextResponse.json({ error: 'Informe e-mail ou WhatsApp.' }, { status: 400 })
    }

    const source = cleanParam(body?.acquisition?.source, 120)
    const medium = cleanParam(body?.acquisition?.medium, 120)
    const campaign = cleanParam(body?.acquisition?.campaign, 150)
    const term = cleanParam(body?.acquisition?.term, 150)
    const content = cleanParam(body?.acquisition?.content, 150)
    const fbclid = cleanParam(body?.acquisition?.fbclid, 200)
    const gclid = cleanParam(body?.acquisition?.gclid, 200)
    const clickId = cleanParam(body?.acquisition?.clickId, 200)
    const landingPage = cleanParam(body?.acquisition?.landingPage, 500)
    const referrerUrl = cleanParam(body?.acquisition?.referrerUrl, 500)
    const isPaidTraffic = detectPaidTraffic({ source, medium, fbclid, gclid })

    const { score, leadTier } = calcLeadScore({
      isPaidTraffic,
      hasPhone: Boolean(phone),
      hasStoreName: Boolean(storeName),
      hasEmail: Boolean(email),
    })

    const existing = await (prisma as any).marketingLead.findFirst({
      where: {
        OR: [
          ...(email ? [{ email }] : []),
          ...(phone ? [{ phone }] : []),
        ],
      },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, status: true },
    })

    const payload = {
      name,
      storeName,
      email,
      phone,
      source,
      medium,
      campaign,
      term,
      content,
      landingPage,
      referrerUrl,
      isPaidTraffic,
      rawParams:
        {
          ...(body?.acquisition?.rawParams && typeof body.acquisition.rawParams === 'object'
            ? body.acquisition.rawParams
            : {}),
          fbclid,
          gclid,
          clickId,
        } as any,
      score,
      leadTier,
      status: existing?.status && existing.status !== 'LOST' ? existing.status : 'NEW',
    }

    const lead = existing
      ? await (prisma as any).marketingLead.update({
          where: { id: existing.id },
          data: payload,
          select: { id: true, status: true, score: true, leadTier: true, updatedAt: true },
        })
      : await (prisma as any).marketingLead.create({
          data: payload,
          select: { id: true, status: true, score: true, leadTier: true, createdAt: true },
        })

    return NextResponse.json({ success: true, lead })
  } catch (error) {
    console.error('[marketing/leads] erro ao capturar lead:', error)
    return NextResponse.json({ error: 'Erro ao registrar lead.' }, { status: 500 })
  }
}
