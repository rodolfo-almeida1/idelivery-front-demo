import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { prisma } from '@/lib/prisma/client'
import {
  contactIdFromPhoneDigits,
  isWhatsAppAgentBlocked,
  setWhatsAppAgentBlocked,
} from '@/lib/whatsapp/agent-block'
import { normalizeDigits } from '@/lib/utils/brazil-phone'

export async function GET(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'whatsappFullAgent')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const rows = await prisma.whatsAppCustomerMemory.findMany({
      where: { tenantId },
      select: {
        contactId: true,
        phone: true,
        pushName: true,
        preferences: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: 'desc' },
      take: 500,
    })

    const seen = new Set<string>()
    const items = rows
      .filter((r) => isWhatsAppAgentBlocked(r.preferences))
      .map((r) => {
        const phone = r.phone || normalizeDigits(r.contactId)
        return {
          contactId: r.contactId,
          phone,
          name: r.pushName,
          blockedAt:
            typeof (r.preferences as Record<string, unknown>)?.blockedAt === 'string'
              ? (r.preferences as Record<string, unknown>).blockedAt
              : r.updatedAt.toISOString(),
        }
      })
      .filter((item) => {
        const key = item.phone || item.contactId
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })

    return NextResponse.json({ items })
  } catch (e) {
    console.error('[whatsapp-block-list GET]', e)
    return NextResponse.json({ error: 'Erro ao listar bloqueios' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'whatsappFullAgent')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const body = await request.json()
    const digits = normalizeDigits(String(body.phone || body.contactId || ''))
    if (digits.length < 10) {
      return NextResponse.json({ error: 'Informe um telefone válido.' }, { status: 400 })
    }

    const contactId = contactIdFromPhoneDigits(digits)
    await prisma.whatsAppCustomerMemory.upsert({
      where: { tenantId_contactId: { tenantId, contactId } },
      create: { tenantId, contactId, phone: digits, preferences: { whatsappAgentBlocked: true } },
      update: { phone: digits },
    })
    await setWhatsAppAgentBlocked(tenantId, contactId, true)

    return NextResponse.json({ success: true, contactId, phone: digits })
  } catch (e) {
    console.error('[whatsapp-block-list POST]', e)
    return NextResponse.json({ error: 'Erro ao bloquear contato' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'whatsappFullAgent')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const body = await request.json().catch(() => ({}))
    const raw = String(body.contactId || body.phone || '')
    const contactId = raw.includes('@') ? raw : contactIdFromPhoneDigits(normalizeDigits(raw))
    if (!contactId) {
      return NextResponse.json({ error: 'Contato inválido.' }, { status: 400 })
    }

    await setWhatsAppAgentBlocked(tenantId, contactId, false)
    return NextResponse.json({ success: true })
  } catch (e) {
    console.error('[whatsapp-block-list DELETE]', e)
    return NextResponse.json({ error: 'Erro ao desbloquear' }, { status: 500 })
  }
}
