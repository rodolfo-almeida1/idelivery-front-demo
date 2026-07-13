import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import {
  cloneComplementLibraryGroup,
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

export async function POST(
  request: NextRequest,
  { params }: { params: { groupId: string } }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const groups = await loadLibrary(tenantId)
    const source = groups.find((g) => g.id === params.groupId)
    if (!source) {
      return NextResponse.json({ error: 'Complemento não encontrado' }, { status: 404 })
    }

    const created = cloneComplementLibraryGroup(source, groups.length)
    const next = [...groups, created]
    await saveLibrary(tenantId, next)
    return NextResponse.json({ group: created })
  } catch (error) {
    console.error('[menu-editor/complements duplicate POST]', error)
    return NextResponse.json({ error: 'Erro ao duplicar complemento' }, { status: 500 })
  }
}
