import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import {
  assertWaiterStillValid,
  resolvePresencialAccess,
  type PresencialAccess,
} from '@/lib/presencial/presencial-access'

type OkAccess = { ok: true; access: PresencialAccess }
type Err = { ok: false; response: NextResponse }

export async function requirePresencialEnabled(request: NextRequest): Promise<OkAccess | Err> {
  const access = await resolvePresencialAccess(request)
  if (!access) return { ok: false, response: NextResponse.json({ error: 'Não autorizado' }, { status: 401 }) }
  if (access.kind === 'waiter' && !(await assertWaiterStillValid(access))) {
    return { ok: false, response: NextResponse.json({ error: 'Sessão do garçom inválida' }, { status: 401 }) }
  }
  const tenant = await prisma.tenant.findUnique({
    where: { id: access.tenantId },
    select: { presencialEnabled: true },
  })
  if (!tenant?.presencialEnabled) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Presencial não está ativado para esta loja' },
        { status: 403 }
      ),
    }
  }
  return { ok: true, access }
}

export async function requirePresencialGarcomEnabled(request: NextRequest): Promise<OkAccess | Err> {
  const step = await requirePresencialEnabled(request)
  if (!step.ok) return step
  const tenant = await prisma.tenant.findUnique({
    where: { id: step.access.tenantId },
    select: { presencialGarcomEnabled: true },
  })
  if (!tenant?.presencialGarcomEnabled) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Painel do garçom desativado' }, { status: 403 }),
    }
  }
  return { ok: true, access: step.access }
}

export function forbidUnlessTenant(access: PresencialAccess): NextResponse | null {
  if (access.kind !== 'tenant') {
    return NextResponse.json({ error: 'Apenas o painel da loja pode fazer esta ação' }, { status: 403 })
  }
  return null
}

/** Comandas/itens: lojista com presencial; garçom (cookie) só se módulo garçom estiver ligado. */
export async function requirePresencialComandasApi(request: NextRequest): Promise<OkAccess | Err> {
  const gate = await requirePresencialEnabled(request)
  if (!gate.ok) return gate
  if (gate.access.kind === 'waiter') {
    const tenant = await prisma.tenant.findUnique({
      where: { id: gate.access.tenantId },
      select: { presencialGarcomEnabled: true },
    })
    if (!tenant?.presencialGarcomEnabled) {
      return {
        ok: false,
        response: NextResponse.json({ error: 'Painel do garçom desativado' }, { status: 403 }),
      }
    }
  }
  return gate
}
