import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import {
  normalizeComplementInternalSubtitle,
  normalizeComplementLibraryItemPayload,
  parseMenuComplementLibrary,
  resolveComplementChoiceLimits,
  type MenuComplementLibraryGroup,
} from '@/lib/menu/menu-complement-library'
import {
  normalizeComplementPricingMode,
  parseComplementPriceTiers,
} from '@/lib/menu/complement-pricing'
import { resyncProductsUsingComplementGroup } from '@/lib/menu/sync-complement-library-to-product'
import type { TemplateSelectionType } from '@/lib/menu/menu-templates'

async function loadLibrary(tenantId: string) {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { menuComplementLibrary: true },
  })
  return parseMenuComplementLibrary(tenant?.menuComplementLibrary)
}

async function saveLibrary(tenantId: string, groups: MenuComplementLibraryGroup[]) {
  await prisma.tenant.update({
    where: { id: tenantId },
    data: { menuComplementLibrary: groups },
  })
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { groupId: string } }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const name = String(body.name || '').trim()
    if (name.length < 2) {
      return NextResponse.json({ error: 'Nome da variação é obrigatório' }, { status: 400 })
    }

    const groups = await loadLibrary(tenantId)
    const idx = groups.findIndex((g) => g.id === params.groupId)
    if (idx < 0) {
      return NextResponse.json({ error: 'Complemento não encontrado' }, { status: 404 })
    }

    const selectionType: TemplateSelectionType =
      body.selectionType === 'RADIO' || body.selectionType === 'QUANTITY'
        ? body.selectionType
        : 'CHECKBOX'

    /** Mantém chave técnica estável; o nome exibido pode repetir entre grupos. */
    const key = groups[idx].key

    const itemsRaw = Array.isArray(body.items) ? body.items : []
    const items = itemsRaw
      .map((it: Record<string, unknown>, i: number) =>
        normalizeComplementLibraryItemPayload(it, i)
      )
      .filter(Boolean) as MenuComplementLibraryGroup['items']

    const status =
      body.status === 'INACTIVE' || body.status === 'OUT_OF_STOCK' ? body.status : 'ACTIVE'

    const rules = resolveComplementChoiceLimits(selectionType, {
      mandatory: selectionType === 'RADIO' ? true : Boolean(body.mandatory),
      minRequired:
        typeof body.minRequired === 'number' ? body.minRequired : undefined,
      maxAllowed:
        body.maxAllowed === null
          ? null
          : typeof body.maxAllowed === 'number'
            ? body.maxAllowed
            : undefined,
    })

    const updated: MenuComplementLibraryGroup = {
      ...groups[idx],
      key,
      name,
      internalSubtitle:
        body.internalSubtitle === undefined
          ? groups[idx].internalSubtitle
          : normalizeComplementInternalSubtitle(body.internalSubtitle),
      selectionType,
      mandatory: rules.mandatory,
      status,
      minRequired: rules.minRequired,
      maxAllowed: rules.maxAllowed,
      includedCount:
        typeof body.includedCount === 'number' ? body.includedCount : groups[idx].includedCount,
      allowExtra: Boolean(body.allowExtra),
      maxExtraCount:
        typeof body.maxExtraCount === 'number' ? body.maxExtraCount : groups[idx].maxExtraCount,
      extraUnitPrice:
        typeof body.extraUnitPrice === 'number' ? body.extraUnitPrice : groups[idx].extraUnitPrice,
      autoAdvance: rules.autoAdvance,
      showPriceOnlyAfterIncluded: Boolean(body.showPriceOnlyAfterIncluded),
      pricingMode: normalizeComplementPricingMode(body.pricingMode),
      priceTiers: parseComplementPriceTiers(body.priceTiers),
      items,
    }

    const next = [...groups]
    next[idx] = updated
    await saveLibrary(tenantId, next)
    await resyncProductsUsingComplementGroup(prisma, tenantId, updated.id, next)
    return NextResponse.json({ group: updated })
  } catch (error) {
    console.error('[menu-editor/complements PUT]', error)
    return NextResponse.json({ error: 'Erro ao salvar complemento' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { groupId: string } }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const groups = await loadLibrary(tenantId)
    const next = groups.filter((g) => g.id !== params.groupId)
    if (next.length === groups.length) {
      return NextResponse.json({ error: 'Complemento não encontrado' }, { status: 404 })
    }
    await saveLibrary(tenantId, next)
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[menu-editor/complements DELETE]', error)
    return NextResponse.json({ error: 'Erro ao excluir complemento' }, { status: 500 })
  }
}
