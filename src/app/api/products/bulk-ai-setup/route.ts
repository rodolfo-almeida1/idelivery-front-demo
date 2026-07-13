import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import {
  applyBulkAiProductPatches,
  generateBulkAiProductPatches,
} from '@/lib/menu/bulk-ai-product-setup'

export const maxDuration = 180

function parseIds(input: unknown): string[] {
  if (!Array.isArray(input)) return []
  return Array.from(new Set(input.map((id) => String(id || '').trim()).filter(Boolean)))
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const ids = parseIds(body?.ids)
    const instruction = String(body?.instruction || '').trim()
    const previewOnly = Boolean(body?.previewOnly)
    const confirmPatches = body?.patches

    if (ids.length === 0) {
      return NextResponse.json({ error: 'Selecione ao menos um produto.' }, { status: 400 })
    }
    if (ids.length > 35) {
      return NextResponse.json({ error: 'Máximo de 35 produtos por vez.' }, { status: 400 })
    }

    if (previewOnly) {
      const draft = await generateBulkAiProductPatches({ tenantId, productIds: ids, instruction })
      return NextResponse.json({
        success: true,
        preview: true,
        summary: draft.summary,
        patches: draft.patches,
        productCount: draft.patches.length,
      })
    }

    if (Array.isArray(confirmPatches) && confirmPatches.length > 0) {
      const result = await applyBulkAiProductPatches({ tenantId, patches: confirmPatches })
      return NextResponse.json({
        success: true,
        message: 'Configuração aplicada nos produtos selecionados.',
        ...result,
      })
    }

    const draft = await generateBulkAiProductPatches({ tenantId, productIds: ids, instruction })
    const result = await applyBulkAiProductPatches({ tenantId, patches: draft.patches })
    return NextResponse.json({
      success: true,
      summary: draft.summary,
      ...result,
    })
  } catch (error: unknown) {
    console.error('[bulk-ai-setup]', error)
    const message = error instanceof Error ? error.message : 'Erro ao configurar produtos com IA.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
