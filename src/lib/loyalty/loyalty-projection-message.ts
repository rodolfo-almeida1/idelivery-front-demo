import type { LoyaltyEarningsProjection } from '@/lib/menu/projected-loyalty-earnings'
import { formatCurrency } from '@/lib/utils/format'

export function formatLoyaltyBenefitsBlock(lp: LoyaltyEarningsProjection | null | undefined): string {
  if (!lp) return ''
  if (!lp.cashbackEligible && !lp.projectedStamp && !lp.hasRewardAvailableNow) return ''

  let block = `🎁 *Seus benefícios:*\n`
  if (lp.hasRewardAvailableNow) {
    block += `• Você já tem uma recompensa disponível: *${lp.loyaltyReward}*\n`
    block += `  Resgate em *Promos* no cardápio ou no próximo pedido.\n`
  }
  if (lp.cashbackEligible && lp.projectedCashback > 0) {
    block += `• Ao receber o pedido, você ganha ~${formatCurrency(lp.projectedCashback)} de cashback.\n`
  }
  if (lp.projectedStamp) {
    if (lp.willUnlockReward) {
      block += `• +1 carimbo — você completa o cartão e ganha: *${lp.loyaltyReward}* 🎉\n`
    } else {
      block += `• +1 carimbo (${lp.loyaltyProgressAfter}/${lp.loyaltyRequired}) — faltam ${lp.loyaltyRemainingAfter} para: ${lp.loyaltyReward}\n`
    }
  }
  return `${block}\n`
}
