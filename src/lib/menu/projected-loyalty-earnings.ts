import { prisma } from '@/lib/prisma/client'
import {
  getCashbackBalanceByPhone,
  normalizeCashbackPhone,
  sanitizeCashbackMoney,
  sanitizeCashbackPercent,
} from '@/lib/cashback/customer-cashback'
import {
  getLoyaltyCardStatusByPhone,
  sanitizeLoyaltyMinOrderValue,
} from '@/lib/loyalty/customer-loyalty-card'
import { tenantRewardSelect } from '@/lib/loyalty/loyalty-reward-config'

export type LoyaltyEarningsProjection = {
  cashbackEnabled: boolean
  projectedCashback: number
  cashbackEligible: boolean
  currentCashbackBalance: number
  loyaltyEnabled: boolean
  projectedStamp: boolean
  loyaltyRequired: number
  loyaltyProgressBefore: number
  loyaltyProgressAfter: number
  loyaltyRemainingAfter: number
  loyaltyReward: string
  willUnlockReward: boolean
  hasRewardAvailableNow: boolean
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

export async function getLoyaltyEarningsProjectionForOrder(orderId: string): Promise<LoyaltyEarningsProjection | null> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      tenantId: true,
      subtotal: true,
      discount: true,
      customerPhone: true,
      tenant: {
        select: {
          cashbackEnabled: true,
          cashbackPercent: true,
          cashbackMinOrderValue: true,
          loyaltyCardEnabled: true,
          loyaltyCardRequiredOrders: true,
          loyaltyCardMinOrderValue: true,
          ...tenantRewardSelect,
        },
      },
    },
  })
  if (!order) return null

  const phone = normalizeCashbackPhone(order.customerPhone)
  const eligibleAmount = roundMoney(Math.max(0, Number(order.subtotal || 0) - Number(order.discount || 0)))

  const percent = sanitizeCashbackPercent(order.tenant.cashbackPercent)
  const cashbackMin = sanitizeCashbackMoney(order.tenant.cashbackMinOrderValue)
  const cashbackEligible =
    order.tenant.cashbackEnabled &&
    percent > 0 &&
    phone.length >= 10 &&
    eligibleAmount > 0 &&
    eligibleAmount >= cashbackMin
  const projectedCashback = cashbackEligible ? roundMoney((eligibleAmount * percent) / 100) : 0

  const loyaltyMin = sanitizeLoyaltyMinOrderValue(order.tenant.loyaltyCardMinOrderValue)
  const projectedStamp =
    order.tenant.loyaltyCardEnabled && phone.length >= 10 && eligibleAmount >= loyaltyMin

  const loyaltyStatus = await getLoyaltyCardStatusByPhone(order.tenantId, phone)
  const required = loyaltyStatus?.requiredOrders ?? order.tenant.loyaltyCardRequiredOrders ?? 10
  const progressBefore = loyaltyStatus?.progressInCurrentCycle ?? 0
  const progressAfter = projectedStamp ? progressBefore + 1 : progressBefore
  const willUnlockReward = projectedStamp && progressAfter >= required
  const remainingAfter = willUnlockReward
    ? 0
    : projectedStamp
      ? Math.max(0, required - progressAfter)
      : loyaltyStatus?.remainingOrders ?? required

  const currentBalance =
    order.tenant.cashbackEnabled && phone.length >= 8
      ? await getCashbackBalanceByPhone(order.tenantId, phone)
      : 0

  return {
    cashbackEnabled: order.tenant.cashbackEnabled,
    projectedCashback,
    cashbackEligible,
    currentCashbackBalance: currentBalance,
    loyaltyEnabled: order.tenant.loyaltyCardEnabled,
    projectedStamp,
    loyaltyRequired: required,
    loyaltyProgressBefore: progressBefore,
    loyaltyProgressAfter: progressAfter,
    loyaltyRemainingAfter: remainingAfter,
    loyaltyReward: loyaltyStatus?.reward || order.tenant.loyaltyCardReward || '',
    willUnlockReward,
    hasRewardAvailableNow: loyaltyStatus?.hasRewardAvailable ?? false,
  }
}
