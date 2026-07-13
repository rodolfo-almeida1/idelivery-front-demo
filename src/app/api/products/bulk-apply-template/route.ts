import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { getMenuTemplate, type MenuTemplateKey } from '@/lib/menu/menu-templates'
import {
  applyCustomMenuSetupToProducts,
  applyMenuTemplateToProducts,
} from '@/server/actions/menu-template'

const VALID_KEYS = new Set([
  'simple',
  'addons',
  'burger',
  'pizza_single',
  'pizza_multi_2',
  'pizza_multi_3',
])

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
    const templateKey = String(body?.templateKey || '').trim() as MenuTemplateKey

    if (!VALID_KEYS.has(templateKey)) {
      return NextResponse.json({ error: 'Modelo de cardápio inválido.' }, { status: 400 })
    }
    if (ids.length === 0) {
      return NextResponse.json({ error: 'Selecione ao menos um produto.' }, { status: 400 })
    }
    if (ids.length > 80) {
      return NextResponse.json({ error: 'Máximo de 80 produtos por vez.' }, { status: 400 })
    }

    const template = getMenuTemplate(templateKey)
    if (!template) {
      return NextResponse.json({ error: 'Modelo não encontrado.' }, { status: 400 })
    }

    const customSetup = body?.customSetup
    const hasCustom =
      customSetup &&
      Array.isArray(customSetup.groups) &&
      customSetup.groups.length > 0

    const result = hasCustom
      ? await applyCustomMenuSetupToProducts(ids, templateKey, customSetup, {
          replaceExistingGroups: body?.replaceExistingGroups !== false,
          syncCategoryWhenUniform: body?.syncCategoryWhenUniform !== false,
        })
      : await applyMenuTemplateToProducts(ids, templateKey, {
          addPlaceholderItems: body?.addPlaceholderItems !== false,
          replaceExistingGroups: Boolean(body?.replaceExistingGroups),
          syncCategoryWhenUniform: body?.syncCategoryWhenUniform !== false,
        })

    if (!result.success) {
      return NextResponse.json({ error: result.error || 'Erro ao aplicar modelo.' }, { status: 400 })
    }

    return NextResponse.json({
      success: true,
      templateLabel: template.label,
      updated: result.updated,
      extrasCreated: result.extrasCreated,
      extrasUpdated: result.extrasUpdated ?? 0,
      variantsCreated: result.variantsCreated,
      categorySynced: result.categorySynced,
      message:
        result.updated > 0
          ? `Modelo "${template.shortLabel}" aplicado em ${result.updated} produto(s).`
          : 'Nenhuma alteração necessária (etapas já existiam).',
    })
  } catch (error: unknown) {
    console.error('[bulk-apply-template]', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro ao aplicar modelo.' },
      { status: 500 }
    )
  }
}
