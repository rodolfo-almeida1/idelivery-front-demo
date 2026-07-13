/**
 * Perfil conversacional do lead comercial (memória estruturada nas internalNotes).
 */
import { normalizeInboundText } from '@/lib/marketing/sales-agent-policy'
import { splitSalesContactInternalNotes, mergeSalesContactInternalNotes } from '@/lib/marketing/sales-contact-internal-notes'
import {
  looksLikeDeliveryPerKmQuestion,
  looksLikeLogisticsMisconception,
  looksLikePreLaunchOrNewBusiness,
} from '@/lib/marketing/sales-agent-copy'

export type SalesBusinessStage = 'operating' | 'pre_launch' | 'researching' | 'unknown'

export type SalesLeadProfile = {
  businessType?: string
  businessStage?: SalesBusinessStage
  city?: string
  ordersPerDay?: string
  mainPain?: string
  misconceptions?: string[]
  objections?: string[]
  topicsExplained?: string[]
  lastAgentQuestion?: string
  nameUsedInConversation?: boolean
  updatedAt?: string
}

const MAX_LIST = 12

function capList(items: string[] | undefined): string[] {
  return Array.from(new Set((items || []).map((s) => s.trim()).filter(Boolean))).slice(-MAX_LIST)
}

export function emptySalesLeadProfile(): SalesLeadProfile {
  return { businessStage: 'unknown', misconceptions: [], objections: [], topicsExplained: [] }
}

export function readSalesLeadProfile(internalNotes: string | null | undefined): SalesLeadProfile {
  const { structured } = splitSalesContactInternalNotes(internalNotes)
  const raw = structured.leadProfile
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptySalesLeadProfile()
  const o = raw as Record<string, unknown>
  const stage = o.businessStage
  const validStage =
    stage === 'operating' || stage === 'pre_launch' || stage === 'researching' ? stage : 'unknown'
  return {
    businessType: typeof o.businessType === 'string' ? o.businessType.slice(0, 80) : undefined,
    businessStage: validStage,
    city: typeof o.city === 'string' ? o.city.slice(0, 120) : undefined,
    ordersPerDay: typeof o.ordersPerDay === 'string' ? o.ordersPerDay.slice(0, 80) : undefined,
    mainPain: typeof o.mainPain === 'string' ? o.mainPain.slice(0, 160) : undefined,
    misconceptions: capList(Array.isArray(o.misconceptions) ? (o.misconceptions as string[]) : []),
    objections: capList(Array.isArray(o.objections) ? (o.objections as string[]) : []),
    topicsExplained: capList(Array.isArray(o.topicsExplained) ? (o.topicsExplained as string[]) : []),
    lastAgentQuestion: typeof o.lastAgentQuestion === 'string' ? o.lastAgentQuestion.slice(0, 200) : undefined,
    nameUsedInConversation: o.nameUsedInConversation === true,
    updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt : undefined,
  }
}

export function writeSalesLeadProfile(
  internalNotes: string | null | undefined,
  profile: SalesLeadProfile | null
): string | null {
  const { structured, freeformTail } = splitSalesContactInternalNotes(internalNotes)
  const next = { ...structured }
  if (profile && Object.keys(profile).length > 0) {
    next.leadProfile = { ...profile, updatedAt: new Date().toISOString() }
  } else {
    delete next.leadProfile
  }
  return mergeSalesContactInternalNotes(next, freeformTail)
}

export function mergeSalesLeadProfile(base: SalesLeadProfile, patch: Partial<SalesLeadProfile>): SalesLeadProfile {
  return {
    ...base,
    ...patch,
    misconceptions: capList([...(base.misconceptions || []), ...(patch.misconceptions || [])]),
    objections: capList([...(base.objections || []), ...(patch.objections || [])]),
    topicsExplained: capList([...(base.topicsExplained || []), ...(patch.topicsExplained || [])]),
    updatedAt: new Date().toISOString(),
  }
}

export function profileQualificationGaps(profile: SalesLeadProfile): {
  needsOrders: boolean
  needsCity: boolean
  needsPain: boolean
  needsConsent: boolean
} {
  const stage = profile.businessStage || 'unknown'
  const preLaunch = stage === 'pre_launch'
  return {
    needsConsent: false,
    needsOrders: !profile.ordersPerDay && !preLaunch,
    needsCity: !profile.city,
    needsPain: !profile.mainPain,
  }
}

export function formatProfileForPrompt(profile: SalesLeadProfile, storeName: string): string {
  const lines: string[] = [`Loja: ${storeName}`]
  if (profile.businessType) lines.push(`Tipo: ${profile.businessType}`)
  if (profile.businessStage && profile.businessStage !== 'unknown') {
    lines.push(`Estágio: ${profile.businessStage}`)
  }
  if (profile.ordersPerDay) lines.push(`Pedidos/dia: ${profile.ordersPerDay}`)
  if (profile.city) lines.push(`Cidade/área: ${profile.city}`)
  if (profile.mainPain) lines.push(`Dor principal: ${profile.mainPain}`)
  if (profile.misconceptions?.length) lines.push(`Confusões já esclarecidas: ${profile.misconceptions.join('; ')}`)
  if (profile.objections?.length) lines.push(`Objeções: ${profile.objections.join('; ')}`)
  if (profile.topicsExplained?.length) lines.push(`Já explicamos: ${profile.topicsExplained.join(', ')}`)
  if (profile.lastAgentQuestion) lines.push(`Última pergunta do agente: ${profile.lastAgentQuestion}`)
  return lines.join('\n')
}

/** Extrai fatos da mensagem inbound (regras — rápido e determinístico). */
export function extractProfileFromInbound(input: {
  message: string
  profile: SalesLeadProfile
  lastAgentQuestion?: string
}): Partial<SalesLeadProfile> {
  const text = normalizeInboundText(input.message)
  if (!text) return {}
  const patch: Partial<SalesLeadProfile> = {}

  if (looksLikeLogisticsMisconception(text)) {
    patch.misconceptions = ['logistics_not_motoboy']
  }
  if (looksLikeDeliveryPerKmQuestion(text)) {
    patch.misconceptions = ['no_per_km_platform_fee']
  }
  if (looksLikePreLaunchOrNewBusiness(text)) {
    patch.businessStage = 'pre_launch'
    if (/\b(distribuidora|adega|bebidas?)\b/i.test(text)) patch.businessType = 'distribuidora/adega'
    patch.ordersPerDay = patch.ordersPerDay || 'pré-abertura'
  }

  if (/\b(pizzaria|pizza)\b/i.test(text)) patch.businessType = 'pizzaria'
  else if (/\b(hamburguer|burger|lanche)\b/i.test(text)) patch.businessType = 'hamburgueria/lanches'
  else if (/\b(restaurante|comida|marmita)\b/i.test(text)) patch.businessType = patch.businessType || 'restaurante'
  else if (/\b(distribuidora|adega|bebidas?)\b/i.test(text)) patch.businessType = 'distribuidora/adega'

  if (/\b(caro|mensalidade|preço|preco|valor)\b/i.test(text)) patch.objections = ['price']
  if (/\b(sem tempo|depois|ocupad)\b/i.test(text)) patch.objections = ['time']

  const painMatch = text.match(/\b(pedidos?|operac|cozinha|balc[aã]o|pagamento|pix|entrega)\b/i)
  if (painMatch && text.length < 80) {
    patch.mainPain = painMatch[0].toLowerCase()
  } else if (/\b(pedidos?)\b/i.test(text) && text.length < 40) {
    patch.mainPain = 'pedidos'
  }

  if (/^\d{1,4}$/.test(text)) {
    patch.ordersPerDay = text
    patch.businessStage = patch.businessStage || 'operating'
  } else if (/\b\d{1,4}\b/.test(text) && /\b(pedido|dia)\b/i.test(text)) {
    const n = text.match(/\b\d{1,4}\b/)?.[0]
    if (n) patch.ordersPerDay = n
  }

  const cityFromQuestion =
    input.lastAgentQuestion && /\b(cidade|bairro)\b/i.test(input.lastAgentQuestion)
  if (cityFromQuestion && text.length >= 2 && text.length <= 80 && !/\?/.test(text)) {
    patch.city = text.slice(0, 120)
  }

  if (input.lastAgentQuestion && /\b(pedidos?|média|media)\b/i.test(input.lastAgentQuestion)) {
    if (text.length >= 2 && text.length <= 120) {
      if (/^\d{1,4}$/.test(text)) patch.ordersPerDay = text
      else if (!looksLikeLogisticsMisconception(text)) patch.ordersPerDay = text.slice(0, 80)
    }
  }

  if (input.lastAgentQuestion && /\b(pesa|preocupa|dor|pedidos|operac|pagamento)\b/i.test(input.lastAgentQuestion)) {
    if (text.length >= 2 && text.length <= 160) patch.mainPain = text.slice(0, 160)
  }

  return patch
}

export function syncQualFlowFromProfile(
  profile: SalesLeadProfile,
  existingFlow: { step: string; answers: Record<string, string | undefined>; nameUsed?: boolean } | null
): { step: string; answers: Record<string, string | undefined>; nameUsed?: boolean } {
  const answers = {
    ...(existingFlow?.answers || {}),
    ordersPerDay: profile.ordersPerDay || existingFlow?.answers?.ordersPerDay,
    city: profile.city || existingFlow?.answers?.city,
    mainPain: profile.mainPain || existingFlow?.answers?.mainPain,
  }
  let step = existingFlow?.step || 'await_consent'
  if (profile.mainPain && profile.city && (profile.ordersPerDay || profile.businessStage === 'pre_launch')) {
    step = 'await_trial'
  } else if (profile.city && (profile.ordersPerDay || profile.businessStage === 'pre_launch')) {
    step = 'q_pain'
  } else if (profile.ordersPerDay || profile.businessStage === 'pre_launch') {
    step = 'q_city'
  } else if (profile.nameUsedInConversation || existingFlow?.nameUsed) {
    step = step === 'await_consent' ? 'q_orders' : step
  }
  return {
    step,
    answers,
    nameUsed: profile.nameUsedInConversation || existingFlow?.nameUsed,
  }
}
