import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import {
  complementLibraryGroupKey,
  newComplementGroupId,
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
import type { TemplateSelectionType } from '@/lib/menu/menu-templates'
import { buildComplementLibraryUsageIndex } from '@/lib/menu/complement-library-usage'

async function loadLibrary(tenantId: string): Promise<MenuComplementLibraryGroup[]> {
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

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }
    const [groups, usage] = await Promise.all([
      loadLibrary(tenantId),
      buildComplementLibraryUsageIndex(prisma, tenantId),
    ])
    return NextResponse.json({ groups, usage })
  } catch (error) {
    console.error('[menu-editor/complements GET]', error)
    return NextResponse.json({ error: 'Erro ao carregar complementos' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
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

    const selectionType: TemplateSelectionType =
      body.selectionType === 'RADIO' || body.selectionType === 'QUANTITY'
        ? body.selectionType
        : 'CHECKBOX'

    const groups = await loadLibrary(tenantId)
    const id = newComplementGroupId()
    const key = complementLibraryGroupKey(id)

    const itemsRaw = Array.isArray(body.items) ? body.items : []
    const items = itemsRaw
      .map((it: Record<string, unknown>, i: number) => normalizeComplementLibraryItemPayload(it, i))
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

    const created: MenuComplementLibraryGroup = {
      id,
      key,
      name,
      internalSubtitle: normalizeComplementInternalSubtitle(body.internalSubtitle),
      selectionType,
      mandatory: rules.mandatory,
      status,
      minRequired: rules.minRequired,
      maxAllowed: rules.maxAllowed,
      includedCount: typeof body.includedCount === 'number' ? body.includedCount : 0,
      allowExtra: Boolean(body.allowExtra),
      maxExtraCount: typeof body.maxExtraCount === 'number' ? body.maxExtraCount : null,
      extraUnitPrice: typeof body.extraUnitPrice === 'number' ? body.extraUnitPrice : null,
      autoAdvance: rules.autoAdvance,
      showPriceOnlyAfterIncluded: Boolean(body.showPriceOnlyAfterIncluded),
      pricingMode: normalizeComplementPricingMode(body.pricingMode),
      priceTiers: parseComplementPriceTiers(body.priceTiers),
      items,
      order: groups.length,
    }

    const next = [...groups, created]
    await saveLibrary(tenantId, next)
    return NextResponse.json({ group: created })
  } catch (error) {
    console.error('[menu-editor/complements POST]', error)
    return NextResponse.json({ error: 'Erro ao criar complemento' }, { status: 500 })
  }
}
