import { prisma } from '@/lib/prisma/client'
import { getCashbackBalanceByPhone, normalizeCashbackPhone } from '@/lib/cashback/customer-cashback'
import { getLoyaltyCardStatusByPhone } from '@/lib/loyalty/customer-loyalty-card'

export type CustomerLoyaltyWallet = {
  phone: string
  cashback: {
    enabled: boolean
    balance: number
    percent: number
    minOrderValue: number
    expiresInDays: number | null
  }
  loyaltyCard: {
    enabled: boolean
    requiredOrders: number
    reward: string
    minOrderValue: number
    stamps: number
    progressInCurrentCycle: number
    remainingOrders: number
    hasRewardAvailable: boolean
    completedRewards: number
  }
  hasAnyProgram: boolean
}

export async function getCustomerLoyaltyWallet(
  tenantId: string,
  phoneRaw: string
): Promise<CustomerLoyaltyWallet | null> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      cashbackEnabled: true,
      cashbackPercent: true,
      cashbackMinOrderValue: true,
      cashbackExpiresInDays: true,
      loyaltyCardEnabled: true,
    },
  })
  if (!tenant) return null

  const phone = normalizeCashbackPhone(phoneRaw)
  const balance =
    tenant.cashbackEnabled && phone.length >= 8
      ? await getCashbackBalanceByPhone(tenantId, phone)
      : 0
  const loyalty = await getLoyaltyCardStatusByPhone(tenantId, phone)

  const cashbackEnabled = tenant.cashbackEnabled
  const loyaltyEnabled = Boolean(loyalty?.enabled)

  return {
    phone,
    cashback: {
      enabled: cashbackEnabled,
      balance,
      percent: tenant.cashbackPercent,
      minOrderValue: tenant.cashbackMinOrderValue,
      expiresInDays: tenant.cashbackExpiresInDays,
    },
    loyaltyCard: {
      enabled: loyaltyEnabled,
      requiredOrders: loyalty?.requiredOrders ?? 10,
      reward: loyalty?.reward ?? '',
      minOrderValue: loyalty?.minOrderValue ?? 0,
      stamps: loyalty?.stamps ?? 0,
      progressInCurrentCycle: loyalty?.progressInCurrentCycle ?? 0,
      remainingOrders: loyalty?.remainingOrders ?? 0,
      hasRewardAvailable: loyalty?.hasRewardAvailable ?? false,
      completedRewards: loyalty?.completedRewards ?? 0,
    },
    hasAnyProgram: cashbackEnabled || loyaltyEnabled,
  }
}
