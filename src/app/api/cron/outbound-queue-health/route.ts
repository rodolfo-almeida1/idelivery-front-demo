import { NextRequest, NextResponse } from 'next/server'
import { getOutboundQueueHealthSnapshot } from '@/lib/outbound/outbound-queue-health'
import { errorTracker } from '@/lib/monitoring/error-tracker'

export const dynamic = 'force-dynamic'

const CRON_SECRET = process.env.CRON_SECRET || process.env.WHATSAPP_REMINDER_SECRET

/**
 * Cron (ex.: a cada 15 min na VPS): métricas da fila outbound + alertas Sentry.
 * Autenticação: mesmo padrão de /api/whatsapp/send-reminders (Bearer ou ?secret=).
 * Em produção exige CRON_SECRET configurado.
 */
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization')
    const token =
      authHeader?.replace(/^Bearer\s+/i, '') || request.nextUrl.searchParams.get('secret')
    const isProd = process.env.NODE_ENV === 'production'

    if (isProd && !CRON_SECRET) {
      return NextResponse.json(
        { ok: false, error: 'CRON_SECRET obrigatório em produção para esta rota' },
        { status: 503 }
      )
    }
    if (CRON_SECRET && token !== CRON_SECRET) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const snapshot = await getOutboundQueueHealthSnapshot()

    for (const a of snapshot.alerts) {
      void errorTracker.captureMessage(`[outbound-queue] ${a.message}`, a.level)
    }

    return NextResponse.json({
      ok: true,
      checkedAt: new Date().toISOString(),
      ...snapshot,
    })
  } catch (e) {
    console.error('[outbound-queue-health]', e)
    void errorTracker.captureException(
      e instanceof Error ? e : new Error(String(e)),
      { route: 'outbound-queue-health' }
    )
    return NextResponse.json({ ok: false, error: 'Erro ao verificar fila' }, { status: 500 })
  }
}
