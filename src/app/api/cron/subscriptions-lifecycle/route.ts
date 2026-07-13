import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { runSubscriptionLifecycleAutomation } from '@/lib/subscriptions/lifecycle-automation'

export const dynamic = 'force-dynamic'

const CRON_SECRET = process.env.CRON_SECRET || process.env.WHATSAPP_REMINDER_SECRET

function isAutomationEnabled(integrations: unknown): boolean {
  const root = integrations && typeof integrations === 'object' ? (integrations as Record<string, unknown>) : {}
  const raw = root.subscriptionAutomation
  if (!raw || typeof raw !== 'object') return false
  return Boolean((raw as Record<string, unknown>).enabled)
}

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization')
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null
    const isProd = process.env.NODE_ENV === 'production'
    if (isProd && !CRON_SECRET) {
      return NextResponse.json({ ok: false, error: 'CRON_SECRET obrigatório em produção' }, { status: 500 })
    }
    if (CRON_SECRET && token !== CRON_SECRET) {
      return NextResponse.json({ ok: false, error: 'Não autorizado' }, { status: 401 })
    }

    const row = await prisma.globalSettings.findUnique({
      where: { key: 'global' },
      select: { integrations: true },
    })
    const enabled = isAutomationEnabled(row?.integrations)
    if (!enabled) {
      return NextResponse.json({ ok: true, skipped: true, reason: 'subscription_automation_disabled' })
    }

    const result = await runSubscriptionLifecycleAutomation({ dryRun: false, limit: 500 })
    return NextResponse.json({ ok: true, ...result })
  } catch (e: unknown) {
    console.error('[cron/subscriptions-lifecycle]', e)
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'Erro interno' }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  return POST(request)
}
