import { CustomerLoyaltyCardEventType, OrderStatus, Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { normalizeDigits } from '@/lib/utils/brazil-phone'
import {
  buildLoyaltyRewardLabel,
  loyaltyRewardConfigFromTenant,
  tenantRewardSelect,
} from '@/lib/loyalty/loyalty-reward-config'

const DEFAULT_REQUIRED_ORDERS = 10
const MAX_REQUIRED_ORDERS = 100

export function normalizeLoyaltyPhone(phone: string | null | undefined): string {
  return normalizeDigits(String(phone || ''))
}

export function sanitizeRequiredOrders(value: unknown): number {
  const n = Math.floor(Number(value))
  if (!Number.isFinite(n)) return DEFAULT_REQUIRED_ORDERS
  return Math.max(2, Math.min(MAX_REQUIRED_ORDERS, n))
}

export function sanitizeLoyaltyMinOrderValue(value: unknown): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.round(n * 100) / 100)
}

export function sanitizeLoyaltyReward(value: unknown): string {
  return String(value || '').trim().slice(0, 140)
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

export async function getLoyaltyCardStatusByPhone(tenantId: string, phone: string) {
  const normalized = normalizeLoyaltyPhone(phone)
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      loyaltyCardEnabled: true,
      loyaltyCardRequiredOrders: true,
      loyaltyCardMinOrderValue: true,
      ...tenantRewardSelect,
    },
  })
  if (!tenant) return null

  const rewardConfig = loyaltyRewardConfigFromTenant(tenant)
  const rewardLabel = buildLoyaltyRewardLabel({
    type: rewardConfig.type,
    amount: rewardConfig.amount,
    productName: rewardConfig.productName,
    legacyLabel: rewardConfig.legacyLabel,
  })

  const requiredOrders = sanitizeRequiredOrders(tenant.loyaltyCardRequiredOrders)
  if (!tenant.loyaltyCardEnabled || normalized.length < 8) {
    return {
      enabled: tenant.loyaltyCardEnabled,
      phone: normalized,
      requiredOrders,
      reward: rewardLabel,
      rewardType: rewardConfig.type,
      rewardAmount: rewardConfig.amount,
      rewardProductId: rewardConfig.productId,
      rewardProductName: rewardConfig.productName,
      minOrderValue: tenant.loyaltyCardMinOrderValue || 0,
      stamps: 0,
      completedRewards: 0,
      progressInCurrentCycle: 0,
      remainingOrders: requiredOrders,
      hasRewardAvailable: false,
    }
  }

  const agg = await prisma.customerLoyaltyCardEvent.aggregate({
    where: { tenantId, phone: normalized },
    _sum: { stamps: true },
  })
  const stamps = Math.max(0, agg._sum.stamps || 0)
  const completedRewards = Math.floor(stamps / requiredOrders)
  const progressInCurrentCycle = stamps % requiredOrders
  const hasRewardAvailable = completedRewards > 0

  return {
    enabled: tenant.loyaltyCardEnabled,
    phone: normalized,
    requiredOrders,
    reward: rewardLabel,
    rewardType: rewardConfig.type,
    rewardAmount: rewardConfig.amount,
    rewardProductId: rewardConfig.productId,
    rewardProductName: rewardConfig.productName,
    minOrderValue: tenant.loyaltyCardMinOrderValue || 0,
    stamps,
    completedRewards,
    progressInCurrentCycle,
    remainingOrders: hasRewardAvailable ? 0 : requiredOrders - progressInCurrentCycle,
    hasRewardAvailable,
  }
}

export async function creditLoyaltyStampForDeliveredOrder(orderId: string): Promise<{
  credited: boolean
  reason?: string
}> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      tenantId: true,
      subtotal: true,
      discount: true,
      customerPhone: true,
      tenant: {
        select: {
          loyaltyCardEnabled: true,
          loyaltyCardMinOrderValue: true,
        },
      },
    },
  })

  if (!order) return { credited: false, reason: 'order_not_found' }
  if (order.status !== OrderStatus.DELIVERED) return { credited: false, reason: 'not_delivered' }
  if (!order.tenant.loyaltyCardEnabled) return { credited: false, reason: 'disabled' }

  const phone = normalizeLoyaltyPhone(order.customerPhone)
  if (phone.length < 10) return { credited: false, reason: 'invalid_phone' }

  const eligibleAmount = roundMoney(Math.max(0, Number(order.subtotal || 0) - Number(order.discount || 0)))
  const minOrderValue = sanitizeLoyaltyMinOrderValue(order.tenant.loyaltyCardMinOrderValue)
  if (eligibleAmount < minOrderValue) return { credited: false, reason: 'below_min_order_value' }

  try {
    await prisma.customerLoyaltyCardEvent.create({
      data: {
        tenantId: order.tenantId,
        phone,
        stamps: 1,
        type: CustomerLoyaltyCardEventType.STAMP_EARNED,
        description: `Carimbo do pedido #${order.orderNumber}`,
        orderId: order.id,
      },
    })
    return { credited: true }
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return { credited: false, reason: 'already_credited' }
    }
    throw e
  }
}

/** Estorna carimbo ganho na entrega e/ou recompensa resgatada neste pedido. */
export async function reverseLoyaltyStampForCancelledOrder(orderId: string): Promise<{
  reversed: boolean
  stampsAdjusted?: number
}> {
  const existingAdjustment = await prisma.customerLoyaltyCardEvent.findFirst({
    where: { orderId, type: CustomerLoyaltyCardEventType.ADJUSTED },
    select: { id: true },
  })
  if (existingAdjustment) return { reversed: false }

  const events = await prisma.customerLoyaltyCardEvent.findMany({
    where: {
      orderId,
      type: {
        in: [
          CustomerLoyaltyCardEventType.STAMP_EARNED,
          CustomerLoyaltyCardEventType.REWARD_REDEEMED,
        ],
      },
    },
    select: { tenantId: true, phone: true, stamps: true },
  })
  if (!events.length) return { reversed: false }

  const netStamps = events.reduce((sum, row) => sum + row.stamps, 0)
  if (netStamps === 0) return { reversed: false }

  const first = events[0]!
  try {
    await prisma.customerLoyaltyCardEvent.create({
      data: {
        tenantId: first.tenantId,
        phone: first.phone,
        stamps: -netStamps,
        type: CustomerLoyaltyCardEventType.ADJUSTED,
        description: 'Ajuste de fidelidade por cancelamento do pedido',
        orderId,
      },
    })
    return { reversed: true, stampsAdjusted: -netStamps }
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return { reversed: false }
    }
    throw e
  }
}
