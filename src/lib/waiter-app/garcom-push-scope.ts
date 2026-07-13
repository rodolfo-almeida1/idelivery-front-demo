import { prisma } from '@/lib/prisma/client'

export type GarcomPushScope = 'all' | 'mesa_assigned'

export function normalizeGarcomPushScope(value: unknown): GarcomPushScope {
  return value === 'mesa_assigned' ? 'mesa_assigned' : 'all'
}

/** Tokens Expo Push dos garçons que devem receber o aviso, conforme configuração da loja. */
export async function resolveGarcomPushTokens(input: {
  tenantId: string
  comandaId?: string
}): Promise<string[]> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: input.tenantId },
    select: { presencialGarcomPushScope: true },
  })
  const scope = normalizeGarcomPushScope(tenant?.presencialGarcomPushScope)

  if (scope === 'all' || !input.comandaId) {
    return listAllActiveWaiterTokens(input.tenantId)
  }

  const comanda = await prisma.comanda.findFirst({
    where: { id: input.comandaId, tenantId: input.tenantId },
    select: {
      mesa: { select: { assignedWaiterId: true } },
      items: {
        where: { addedByWaiterId: { not: null } },
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { addedByWaiterId: true },
      },
    },
  })

  const waiterIds: string[] = []
  const mesaWaiterId = comanda?.mesa?.assignedWaiterId
  if (mesaWaiterId) waiterIds.push(mesaWaiterId)
  const lastItemWaiterId = comanda?.items[0]?.addedByWaiterId
  if (lastItemWaiterId && !waiterIds.includes(lastItemWaiterId)) {
    waiterIds.push(lastItemWaiterId)
  }

  if (waiterIds.length === 0) {
    console.warn(
      `[waiter push] mesa_assigned sem garçom vinculado (tenant ${input.tenantId}, comanda ${input.comandaId}) — aviso para todos`
    )
    return listAllActiveWaiterTokens(input.tenantId)
  }

  const waiters = await prisma.presencialWaiter.findMany({
    where: {
      tenantId: input.tenantId,
      isActive: true,
      id: { in: waiterIds },
      pushToken: { not: null },
    },
    select: { pushToken: true },
  })

  const tokens = waiters
    .map((w) => w.pushToken)
    .filter((t): t is string => typeof t === 'string' && t.length > 10)

  if (tokens.length === 0) {
    return listAllActiveWaiterTokens(input.tenantId)
  }

  return tokens
}

async function listAllActiveWaiterTokens(tenantId: string): Promise<string[]> {
  const waiters = await prisma.presencialWaiter.findMany({
    where: {
      tenantId,
      isActive: true,
      pushToken: { not: null },
    },
    select: { pushToken: true },
  })
  return waiters
    .map((w) => w.pushToken)
    .filter((t): t is string => typeof t === 'string' && t.length > 10)
}
