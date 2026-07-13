import { prisma } from '@/lib/prisma/client'
import { formatCurrency } from '@/lib/utils/format'

export type LoyaltyCardRewardType = 'MONEY' | 'PRODUCT'

export type LoyaltyRewardConfig = {
  type: LoyaltyCardRewardType | null
  amount: number
  productId: string | null
  productName: string | null
  legacyLabel: string
}

export type OrderLineForLoyalty = {
  productId: string
  unitPrice: number
  quantity: number
}

export function normalizeLoyaltyRewardType(value: unknown): LoyaltyCardRewardType | null {
  const v = String(value || '').trim().toUpperCase()
  if (v === 'MONEY') return 'MONEY'
  if (v === 'PRODUCT') return 'PRODUCT'
  return null
}

export function sanitizeLoyaltyRewardAmount(value: unknown): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.round(n * 100) / 100)
}

export function buildLoyaltyRewardLabel(config: {
  type: LoyaltyCardRewardType | null
  amount?: number
  productName?: string | null
  legacyLabel?: string
}): string {
  if (config.type === 'MONEY' && (config.amount ?? 0) > 0) {
    return `${formatCurrency(config.amount!)} de desconto`
  }
  if (config.type === 'PRODUCT' && config.productName) {
    return `${config.productName} grátis`
  }
  return String(config.legacyLabel || '').trim()
}

export function loyaltyRewardConfigFromTenant(tenant: {
  loyaltyCardRewardType?: string | null
  loyaltyCardRewardAmount?: number | null
  loyaltyCardRewardProductId?: string | null
  loyaltyCardReward?: string | null
  loyaltyCardRewardProduct?: { id: string; name: string } | null
}): LoyaltyRewardConfig {
  const type = normalizeLoyaltyRewardType(tenant.loyaltyCardRewardType)
  const product = tenant.loyaltyCardRewardProduct
  return {
    type,
    amount: sanitizeLoyaltyRewardAmount(tenant.loyaltyCardRewardAmount),
    productId: type === 'PRODUCT' ? tenant.loyaltyCardRewardProductId || product?.id || null : null,
    productName: type === 'PRODUCT' ? product?.name || null : null,
    legacyLabel: tenant.loyaltyCardReward || '',
  }
}

export function calculateLoyaltyRewardDiscount(input: {
  config: LoyaltyRewardConfig
  hasRewardAvailable: boolean
  orderLines: OrderLineForLoyalty[]
  maxDiscountBase: number
}):
  | { ok: true; discount: number; label: string }
  | { ok: false; error: string } {
  if (!input.hasRewardAvailable) {
    return { ok: false, error: 'Recompensa de fidelidade não disponível.' }
  }

  const label = buildLoyaltyRewardLabel({
    type: input.config.type,
    amount: input.config.amount,
    productName: input.config.productName,
    legacyLabel: input.config.legacyLabel,
  })

  if (!input.config.type) {
    return { ok: true, discount: 0, label: label || 'Recompensa fidelidade' }
  }

  const base = Math.max(0, input.maxDiscountBase)

  if (input.config.type === 'MONEY') {
    if (input.config.amount <= 0) {
      return { ok: false, error: 'Valor da recompensa em dinheiro não configurado.' }
    }
    const discount = Math.min(input.config.amount, base)
    if (discount <= 0) {
      return { ok: false, error: 'O pedido precisa ter valor positivo para aplicar o desconto.' }
    }
    return { ok: true, discount, label }
  }

  const productId = input.config.productId
  if (!productId) {
    return { ok: false, error: 'Produto da recompensa não configurado.' }
  }

  const line = input.orderLines.find((l) => l.productId === productId)
  if (!line) {
    const name = input.config.productName || 'o produto da recompensa'
    return { ok: false, error: `Adicione "${name}" ao carrinho para resgatar a recompensa.` }
  }

  const discount = Math.min(Math.max(0, line.unitPrice), base)
  if (discount <= 0) {
    return { ok: false, error: 'Não foi possível aplicar desconto no produto da recompensa.' }
  }

  return { ok: true, discount, label }
}

const tenantRewardSelect = {
  loyaltyCardRewardType: true,
  loyaltyCardRewardAmount: true,
  loyaltyCardRewardProductId: true,
  loyaltyCardReward: true,
  loyaltyCardRewardProduct: { select: { id: true, name: true, isActive: true } },
} as const

export async function getLoyaltyRewardConfigForTenant(tenantId: string): Promise<LoyaltyRewardConfig | null> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: tenantRewardSelect,
  })
  if (!tenant) return null
  return loyaltyRewardConfigFromTenant(tenant)
}

export { tenantRewardSelect }
