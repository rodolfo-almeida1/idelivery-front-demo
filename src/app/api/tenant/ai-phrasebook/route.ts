/**
 * Phrasebook por loja: sinônimos e jeitos de falar para o agente WhatsApp.
 *
 * GET  /api/tenant/ai-phrasebook — lista entradas
 * POST /api/tenant/ai-phrasebook — cria entrada
 */
import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { prisma } from '@/lib/prisma/client'

const ALLOWED_INTENTS = new Set([
  'geral',
  'fechar_pedido',
  'adicionar_item',
  'saudacao',
  'negacao',
  'duvida',
])

function sanitizeSynonyms(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((s) => String(s || '').trim())
    .filter((s) => s.length > 0 && s.length <= 120)
    .slice(0, 40)
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'whatsappFullAgent')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const items = await prisma.tenantAiPhrasebook.findMany({
      where: { tenantId },
      orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
    })
    return NextResponse.json({ items })
  } catch (e) {
    console.error('[ai-phrasebook GET]', e)
    return NextResponse.json({ error: 'Erro ao listar phrasebook' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'whatsappFullAgent')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const body = await request.json()
    const label = String(body.label || '').trim()
    const synonyms = sanitizeSynonyms(body.synonyms)
    let intent = String(body.intent || 'geral').trim().toLowerCase()
    if (!ALLOWED_INTENTS.has(intent)) intent = 'geral'
    const sortOrder = Number.isFinite(Number(body.sortOrder)) ? Number(body.sortOrder) : 0

    if (!label || label.length > 200) {
      return NextResponse.json({ error: 'label é obrigatório (máx. 200 caracteres).' }, { status: 400 })
    }
    if (synonyms.length === 0) {
      return NextResponse.json({ error: 'Informe ao menos um sinônimo em synonyms (array de strings).' }, { status: 400 })
    }

    const created = await prisma.tenantAiPhrasebook.create({
      data: {
        tenantId,
        intent,
        label,
        synonyms,
        sortOrder,
      },
    })
    return NextResponse.json(created, { status: 201 })
  } catch (e) {
    console.error('[ai-phrasebook POST]', e)
    return NextResponse.json({ error: 'Erro ao criar entrada' }, { status: 500 })
  }
}
