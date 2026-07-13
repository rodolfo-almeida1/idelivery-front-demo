import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import {
  parseMenuComplementLibrary,
  type MenuComplementLibraryGroup,
} from '@/lib/menu/menu-complement-library'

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

/** Ordem de exibição da lista no editor (campo `order` em cada grupo). */
export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const orderedIds = body?.orderedIds
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      return NextResponse.json({ error: 'Lista de ids inválida' }, { status: 400 })
    }
    if (!orderedIds.every((id: unknown) => typeof id === 'string' && id.length > 0)) {
      return NextResponse.json({ error: 'Todos os ids devem ser strings' }, { status: 400 })
    }

    const groups = await loadLibrary(tenantId)
    const allowed = new Set(groups.map((g) => g.id))
    if (orderedIds.length !== allowed.size) {
      return NextResponse.json(
        { error: 'A lista deve incluir todos os complementos da loja, na nova ordem.' },
        { status: 400 }
      )
    }
    if (new Set(orderedIds).size !== orderedIds.length) {
      return NextResponse.json({ error: 'Ids duplicados na lista' }, { status: 400 })
    }
    for (const id of orderedIds) {
      if (!allowed.has(id)) {
        return NextResponse.json({ error: 'Id de complemento inválido' }, { status: 400 })
      }
    }

    const byId = new Map(groups.map((g) => [g.id, g]))
    const next = orderedIds.map((id, index) => ({
      ...byId.get(id)!,
      order: index,
    }))
    await saveLibrary(tenantId, next)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[menu-editor/complements/reorder POST]', error)
    return NextResponse.json({ error: 'Erro ao salvar ordem' }, { status: 500 })
  }
}
