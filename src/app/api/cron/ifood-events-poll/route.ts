import { NextRequest, NextResponse } from 'next/server'
import { runIfoodEventsPollingTick } from '@/lib/ifood/ifood-events-polling'

export const dynamic = 'force-dynamic'

const CRON_SECRET = process.env.CRON_SECRET || process.env.WHATSAPP_REMINDER_SECRET

/**
 * Cron opcional (ex.: a cada 1 min na VPS) — um ciclo de polling.
 * O worker dedicado (`ifood-events-polling-worker`) é o caminho recomendado (30s).
 */
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization')
    const token =
      authHeader?.replace(/^Bearer\s+/i, '') || request.nextUrl.searchParams.get('secret')
    const isProd = process.env.NODE_ENV === 'production'

    if (isProd && !CRON_SECRET) {
      return NextResponse.json(
        { ok: false, error: 'CRON_SECRET obrigatório em produção' },
        { status: 503 }
      )
    }
    if (CRON_SECRET && token !== CRON_SECRET) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const stats = await runIfoodEventsPollingTick()
    return NextResponse.json({ ok: true, checkedAt: new Date().toISOString(), ...stats })
  } catch (e) {
    console.error('[cron/ifood-events-poll]', e)
    return NextResponse.json({ ok: false, error: 'Erro no polling iFood' }, { status: 500 })
  }
}
