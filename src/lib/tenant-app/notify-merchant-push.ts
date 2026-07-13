import { prisma } from '@/lib/prisma/client'
import { UserRole } from '@prisma/client'
import { sendExpoPushToTokens } from '@/lib/tenant-app/expo-push-send'

function formatBrl(n: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n)
}

/** Avisa donos/funcionários da loja (app nativo com Expo Push) que entrou um pedido novo. */
export async function notifyTenantStaffNewOrder(input: {
  tenantId: string
  orderId: string
  orderNumber: string
  total: number
}): Promise<void> {
  const users = await prisma.user.findMany({
    where: {
      tenantId: input.tenantId,
      isActive: true,
      role: { in: [UserRole.TENANT_OWNER, UserRole.TENANT_STAFF] },
      expoPushToken: { not: null },
    },
    select: { expoPushToken: true },
  })
  const tokens = [...new Set(users.map((u) => u.expoPushToken).filter(Boolean))] as string[]
  if (!tokens.length) return

  await sendExpoPushToTokens(
    tokens,
    'Novo pedido',
    `#${input.orderNumber} — ${formatBrl(input.total)}`,
    {
      type: 'NEW_ORDER',
      orderId: input.orderId,
      tenantId: input.tenantId,
      orderNumber: String(input.orderNumber),
    }
  )
}
