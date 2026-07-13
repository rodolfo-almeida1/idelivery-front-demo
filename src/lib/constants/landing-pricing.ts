import type { SubscriptionTier } from '@prisma/client'
import { TIER_LABELS } from '@/lib/subscriptions/plan-capabilities'
import {
  cycleChargeLabel,
  normalizePublicBillingCycle,
  normalizeSubscriptionTier,
  PUBLIC_BILLING_CYCLE_LABELS,
  tierChargeBrl,
  tierPriceDisplay,
  type PublicBillingCycle,
} from '@/lib/constants/subscription-pricing'

export type { PublicBillingCycle }

export type PlanOfferId = `${SubscriptionTier}_${PublicBillingCycle}`

export type TierCatalogItem = {
  tier: SubscriptionTier
  name: string
  description: string
  badge?: string
  highlighted?: boolean
  trialNote: string
  features: string[]
}

export const TIER_CATALOG: TierCatalogItem[] = [
  {
    tier: 'STARTER',
    name: TIER_LABELS.STARTER,
    description: 'Entrada: pedidos, cardápio e WhatsApp só com avisos de status.',
    trialNote: '7 dias grátis no Crescimento para experimentar IA.',
    features: [
      'PDV e gestor de pedidos',
      'Cardápio digital e cozinha',
      'WhatsApp: status do pedido',
      'Cupons e clientes',
      'Pagamentos Pix/cartão da loja',
    ],
  },
  {
    tier: 'GROWTH',
    name: TIER_LABELS.GROWTH,
    description: 'IA no WhatsApp, marketing e integrações de marketplace.',
    badge: 'Mais vendido',
    highlighted: true,
    trialNote: 'Trial de 7 dias inclui este pacote.',
    features: [
      'Tudo do Básico',
      'Agente IA no WhatsApp',
      'Disparos, cashback e fidelidade',
      'iFood, Quero Delivery e integrações',
      'Recuperador e pesquisa pós-entrega',
    ],
  },
  {
    tier: 'MASTER',
    name: TIER_LABELS.MASTER,
    description: 'Salão completo, app garçom e Studio AI.',
    badge: 'Operação completa',
    trialNote: 'Ideal para restaurantes com mesas e comandas.',
    features: [
      'Tudo do Crescimento',
      'Modo presencial (mesas e comandas)',
      'Caixa e app garçom',
      'Studio AI para artes e conteúdo',
    ],
  },
]

export function buildPlanOfferId(tier: SubscriptionTier, cycle: PublicBillingCycle): PlanOfferId {
  return `${tier}_${cycle}`
}

export function parsePlanOfferId(id: string): { tier: SubscriptionTier; cycle: PublicBillingCycle } | null {
  const match = id.match(/^(STARTER|GROWTH|MASTER)_(monthly|quarterly|annual)$/)
  if (!match) return null
  return { tier: match[1] as SubscriptionTier, cycle: match[2] as PublicBillingCycle }
}

export type ResolvedPlanOffer = {
  id: PlanOfferId
  tier: SubscriptionTier
  cycle: PublicBillingCycle
  name: string
  tierLabel: string
  description: string
  badge?: string
  highlighted?: boolean
  trialNote: string
  features: string[]
  priceBrl: number
  priceMain: string
  priceSub: string | null
  /** Compat — rótulo compacto de uma linha. */
  priceLabel: string
  cycleLabel: string
  cta: string
}

export function resolvePlanOffer(tier: SubscriptionTier, cycle: PublicBillingCycle): ResolvedPlanOffer {
  const catalog = TIER_CATALOG.find((t) => t.tier === tier)!
  const priceBrl = tierChargeBrl(tier, cycle)
  const price = tierPriceDisplay(tier, cycle)
  return {
    id: buildPlanOfferId(tier, cycle),
    tier,
    cycle,
    name: `${catalog.name} — ${PUBLIC_BILLING_CYCLE_LABELS[cycle]}`,
    tierLabel: catalog.name,
    description: catalog.description,
    badge: catalog.badge,
    highlighted: catalog.highlighted,
    trialNote: catalog.trialNote,
    features: catalog.features,
    priceBrl,
    priceMain: price.main,
    priceSub: price.sub,
    priceLabel: cycleChargeLabel(tier, cycle),
    cycleLabel: PUBLIC_BILLING_CYCLE_LABELS[cycle],
    cta:
      cycle === 'monthly'
        ? `Assinar ${catalog.name}`
        : `Assinar ${catalog.name} ${PUBLIC_BILLING_CYCLE_LABELS[cycle].toLowerCase()}`,
  }
}

export function getPlanOfferById(id?: string | null): ResolvedPlanOffer | null {
  if (!id) return null
  const parsed = parsePlanOfferId(id)
  if (!parsed) return null
  return resolvePlanOffer(parsed.tier, parsed.cycle)
}

export function listPlanOffersForCycle(cycle: PublicBillingCycle): ResolvedPlanOffer[] {
  return TIER_CATALOG.map((item) => resolvePlanOffer(item.tier, cycle))
}

/** Compat: aceita id novo ou legado mapeado para Crescimento mensal. */
export function getLandingOfferById(id?: string | null): ResolvedPlanOffer | null {
  const direct = getPlanOfferById(id)
  if (direct) return direct
  const legacyMap: Record<string, { tier: SubscriptionTier; cycle: PublicBillingCycle }> = {
    TRIAL_MONTHLY: { tier: 'GROWTH', cycle: 'monthly' },
    TRIAL_QUARTERLY: { tier: 'GROWTH', cycle: 'quarterly' },
    TRIAL_YEARLY: { tier: 'GROWTH', cycle: 'annual' },
  }
  const mapped = id ? legacyMap[id] : null
  if (!mapped) return null
  return resolvePlanOffer(mapped.tier, mapped.cycle)
}

export type LandingOfferId = PlanOfferId

/** @deprecated Use listPlanOffersForCycle */
export const LANDING_OFFERS = listPlanOffersForCycle('monthly')

export { PUBLIC_BILLING_CYCLE_LABELS, normalizePublicBillingCycle, normalizeSubscriptionTier }
