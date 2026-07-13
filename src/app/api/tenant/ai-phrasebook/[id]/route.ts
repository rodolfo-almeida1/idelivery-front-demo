/**
 * PATCH /api/tenant/ai-phrasebook/[id] — atualiza entrada
 * DELETE /api/tenant/ai-phrasebook/[id] — remove entrada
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

function sanitizeSynonyms(raw: unknown): string[] | null {
  if (raw === undefined) return null
  if (!Array.isArray(raw)) return []
  return raw
    .map((s) => String(s || '').trim())
    .filter((s) => s.length > 0 && s.length <= 120)
    .slice(0, 40)
}

type Params = { params: { id: string } }

export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const auth = await requireTenantPlanCapability(request, 'whatsappFullAgent')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const { id } = params

    const existing = await prisma.tenantAiPhrasebook.findFirst({
      where: { id, tenantId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })
    }

    const body = await request.json()
    const data: {
      label?: string
      intent?: string
      synonyms?: string[]
      sortOrder?: number
    } = {}

    if (body.label !== undefined) {
      const label = String(body.label || '').trim()
      if (!label || label.length > 200) {
        return NextResponse.json({ error: 'label inválido.' }, { status: 400 })
      }
      data.label = label
    }
    if (body.intent !== undefined) {
      let intent = String(body.intent || 'geral').trim().toLowerCase()
      if (!ALLOWED_INTENTS.has(intent)) intent = 'geral'
      data.intent = intent
    }
    const syn = sanitizeSynonyms(body.synonyms)
    if (body.synonyms !== undefined) {
      if (syn && syn.length === 0) {
        return NextResponse.json({ error: 'synonyms não pode ser vazio.' }, { status: 400 })
      }
      if (syn) data.synonyms = syn
    }
    if (body.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))) {
      data.sortOrder = Number(body.sortOrder)
    }

    const updated = await prisma.tenantAiPhrasebook.update({
      where: { id },
      data,
    })
    return NextResponse.json(updated)
  } catch (e) {
    console.error('[ai-phrasebook PATCH]', e)
    return NextResponse.json({ error: 'Erro ao atualizar' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: Params) {
  try {
    const auth = await requireTenantPlanCapability(request, 'whatsappFullAgent')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const { id } = params

    const existing = await prisma.tenantAiPhrasebook.findFirst({
      where: { id, tenantId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })
    }

    await prisma.tenantAiPhrasebook.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[ai-phrasebook DELETE]', e)
    return NextResponse.json({ error: 'Erro ao remover' }, { status: 500 })
  }
}
