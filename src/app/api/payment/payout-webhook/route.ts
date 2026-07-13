import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'

function extractExternalReference(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null
  const o = body as Record<string, unknown>
  const direct = o.external_reference
  if (typeof direct === 'string' && direct.startsWith('iDelivery_wd_')) return direct
  const data = o.data
  if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>
    const r = d.external_reference
    if (typeof r === 'string' && r.startsWith('iDelivery_wd_')) return r
  }
  return null
}

/**
 * Webhook para notificações de Money Out (transaction intents), se configurado no Mercado Pago.
 * Confirme no painel MP o formato de `x-signature` antes de restringir por assinatura.
 */
export async function POST(request: NextRequest) {
  const raw = await request.text()
  let body: unknown
  try {
    body = raw ? JSON.parse(raw) : null
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 })
  }

  const ref = extractExternalReference(body)
  if (ref) {
    const withdrawalId = ref.replace(/^iDelivery_wd_/, '')
    const line = `[MP_PAYOUT_WEBHOOK] ${new Date().toISOString()} ${raw.slice(0, 800)}`
    try {
      const w = await prisma.withdrawal.findUnique({
        where: { id: withdrawalId },
        select: { notes: true },
      })
      if (w) {
        const notes = w.notes?.trim() ? `${w.notes.trim()}\n${line}` : line
        await prisma.withdrawal.update({
          where: { id: withdrawalId },
          data: { notes },
        })
      }
    } catch (e) {
      console.error('[payout-webhook] falha ao anexar nota:', e)
    }
  } else {
    console.info('[payout-webhook] evento sem external_reference iDelivery_wd_*')
  }

  return NextResponse.json({ ok: true })
}

export async function GET() {
  return NextResponse.json({ ok: true, service: 'payout-webhook' })
}
