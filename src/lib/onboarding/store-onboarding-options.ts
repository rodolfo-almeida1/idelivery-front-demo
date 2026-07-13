export const ONBOARDING_BUSINESS_SEGMENTS = [
  { value: 'HAMBURGUERIA', label: 'Hamburgueria' },
  { value: 'PIZZARIA', label: 'Pizzaria' },
  { value: 'LANCHONETE', label: 'Lanchonete' },
  { value: 'RESTAURANTE', label: 'Restaurante' },
  { value: 'JAPONESA_SUSHI', label: 'Comida japonesa / Sushi' },
  { value: 'ACAITERIA_SORVETERIA', label: 'Açaiteria / Sorveteria' },
  { value: 'CHURRASCARIA', label: 'Churrascaria / espetinho' },
  { value: 'PADARIA', label: 'Padaria / confeitaria' },
  { value: 'SALGATERIA', label: 'Salgateria' },
  { value: 'CAFETERIA', label: 'Cafeteria / doceria' },
  { value: 'ACADEMIA_ALIMENTOS', label: 'Marmita / alimentação saudável' },
  { value: 'DISTRIBUIDORA_BEBIDAS', label: 'Distribuidora de bebidas' },
  { value: 'OUTROS', label: 'Outro segmento' },
] as const

export const ONBOARDING_MONTHLY_REVENUE_OPTIONS = [
  { value: 'UP_TO_5K', label: 'Até R$ 5 mil' },
  { value: '5K_TO_15K', label: 'R$ 5 mil a R$ 15 mil' },
  { value: '15K_TO_40K', label: 'R$ 15 mil a R$ 40 mil' },
  { value: '40K_TO_100K', label: 'R$ 40 mil a R$ 100 mil' },
  { value: 'OVER_100K', label: 'Acima de R$ 100 mil' },
  { value: 'PREFER_NOT_SAY', label: 'Prefiro não informar' },
] as const

export const ONBOARDING_TEAM_SIZE_OPTIONS = [
  { value: 'SOLO', label: 'Só eu' },
  { value: '2_TO_5', label: '2 a 5 pessoas' },
  { value: '6_TO_15', label: '6 a 15 pessoas' },
  { value: 'OVER_15', label: 'Mais de 15 pessoas' },
] as const

export const ONBOARDING_HOW_HEARD_OPTIONS = [
  { value: 'INSTAGRAM', label: 'Instagram' },
  { value: 'FACEBOOK', label: 'Facebook' },
  { value: 'GOOGLE', label: 'Google / pesquisa' },
  { value: 'TIKTOK', label: 'TikTok' },
  { value: 'YOUTUBE', label: 'YouTube' },
  { value: 'FRIEND_REFERRAL', label: 'Indicação de amigo' },
  { value: 'IFOOD_OR_MARKETPLACE', label: 'iFood ou outro marketplace' },
  { value: 'SALES_CONTACT', label: 'Contato do time comercial' },
  { value: 'OTHER', label: 'Outro' },
] as const

export type OnboardingBusinessSegment = (typeof ONBOARDING_BUSINESS_SEGMENTS)[number]['value']
export type OnboardingMonthlyRevenue = (typeof ONBOARDING_MONTHLY_REVENUE_OPTIONS)[number]['value']
export type OnboardingTeamSize = (typeof ONBOARDING_TEAM_SIZE_OPTIONS)[number]['value']
export type OnboardingHowHeard = (typeof ONBOARDING_HOW_HEARD_OPTIONS)[number]['value']

const SEGMENT_VALUES = new Set(ONBOARDING_BUSINESS_SEGMENTS.map((o) => o.value))
const REVENUE_VALUES = new Set(ONBOARDING_MONTHLY_REVENUE_OPTIONS.map((o) => o.value))
const TEAM_VALUES = new Set(ONBOARDING_TEAM_SIZE_OPTIONS.map((o) => o.value))
const HEARD_VALUES = new Set(ONBOARDING_HOW_HEARD_OPTIONS.map((o) => o.value))

export function isValidOnboardingSegment(value: unknown): value is OnboardingBusinessSegment {
  return typeof value === 'string' && SEGMENT_VALUES.has(value as OnboardingBusinessSegment)
}

export function isValidOnboardingRevenue(value: unknown): value is OnboardingMonthlyRevenue {
  return typeof value === 'string' && REVENUE_VALUES.has(value as OnboardingMonthlyRevenue)
}

export function isValidOnboardingTeamSize(value: unknown): value is OnboardingTeamSize {
  return typeof value === 'string' && TEAM_VALUES.has(value as OnboardingTeamSize)
}

export function isValidOnboardingHowHeard(value: unknown): value is OnboardingHowHeard {
  return typeof value === 'string' && HEARD_VALUES.has(value as OnboardingHowHeard)
}

function labelFromOptions(
  options: readonly { value: string; label: string }[],
  value: string | null | undefined,
  fallback = '—'
): string {
  if (!value?.trim()) return fallback
  return options.find((o) => o.value === value)?.label ?? value
}

export function onboardingSegmentLabel(value: string | null | undefined): string {
  return labelFromOptions(ONBOARDING_BUSINESS_SEGMENTS, value, 'Não informado')
}

export function onboardingRevenueLabel(value: string | null | undefined): string {
  return labelFromOptions(ONBOARDING_MONTHLY_REVENUE_OPTIONS, value, 'Não informado')
}

export function onboardingTeamSizeLabel(value: string | null | undefined): string {
  return labelFromOptions(ONBOARDING_TEAM_SIZE_OPTIONS, value, 'Não informado')
}

export function onboardingHowHeardLabel(value: string | null | undefined): string {
  return labelFromOptions(ONBOARDING_HOW_HEARD_OPTIONS, value, 'Não informado')
}
