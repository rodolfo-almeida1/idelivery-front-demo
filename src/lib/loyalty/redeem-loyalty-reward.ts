import { CustomerLoyaltyCardEventType, Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { getLoyaltyCardStatusByPhone, normalizeLoyaltyPhone } from '@/lib/loyalty/customer-loyalty-card'

export async function redeemLoyaltyRewardForOrder(input: {
  tenantId: string
  phone: string
  orderId: string
  orderNumber: string
}): Promise<{ ok: true; reward: string } | { ok: false; error: string }> {
  const phone = normalizeLoyaltyPhone(input.phone)
  if (phone.length < 10) return { ok: false, error: 'Telefone inválido.' }

  const status = await getLoyaltyCardStatusByPhone(input.tenantId, phone)
  if (!status?.enabled) return { ok: false, error: 'Programa fidelidade inativo.' }
  if (!status.hasRewardAvailable) return { ok: false, error: 'Nenhuma recompensa disponível.' }

  try {
    await prisma.customerLoyaltyCardEvent.create({
      data: {
        tenantId: input.tenantId,
        phone,
        stamps: -status.requiredOrders,
        type: CustomerLoyaltyCardEventType.REWARD_REDEEMED,
        description: `Recompensa resgatada no pedido #${input.orderNumber}`,
        orderId: input.orderId,
      },
    })
    return { ok: true, reward: status.reward }
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return { ok: false, error: 'Recompensa já resgatada neste pedido.' }
    }
    throw e
  }
}
