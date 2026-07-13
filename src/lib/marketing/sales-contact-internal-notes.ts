import { formatDateTime } from '@/lib/utils/format'
import {
  onboardingHowHeardLabel,
  onboardingRevenueLabel,
  onboardingSegmentLabel,
  onboardingTeamSizeLabel,
} from '@/lib/onboarding/store-onboarding-options'

/**
 * `salesOnboardingContact.internalNotes` guarda JSON do fluxo de onboarding
 * (ver `api/tenant/onboarding/mode`) e, às vezes, texto extra após um `\n`
 * (ex.: resumo do agente comercial).
 */
export function splitSalesContactInternalNotes(raw: string | null | undefined): {
  structured: Record<string, unknown>
  freeformTail: string
} {
  if (!raw?.trim()) return { structured: {}, freeformTail: '' }
  const trimmed = raw.trim()
  try {
    const parsed = JSON.parse(trimmed)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { structured: parsed as Record<string, unknown>, freeformTail: '' }
    }
  } catch {
    /* continua */
  }
  const firstBrace = trimmed.indexOf('{')
  if (firstBrace === -1) return { structured: {}, freeformTail: trimmed }
  let depth = 0
  let end = -1
  for (let i = firstBrace; i < trimmed.length; i += 1) {
    const c = trimmed[i]
    if (c === '{') depth += 1
    else if (c === '}') {
      depth -= 1
      if (depth === 0) {
        end = i
        break
      }
    }
  }
  if (end === -1) return { structured: {}, freeformTail: trimmed }
  const jsonSlice = trimmed.slice(firstBrace, end + 1)
  const tail = trimmed.slice(end + 1).replace(/^\s*\n+/, '').trim()
  try {
    const structured = JSON.parse(jsonSlice) as Record<string, unknown>
    if (structured && typeof structured === 'object' && !Array.isArray(structured)) {
      return { structured, freeformTail: tail }
    }
  } catch {
    /* ignore */
  }
  return { structured: {}, freeformTail: trimmed }
}

export function mergeSalesContactInternalNotes(
  structured: Record<string, unknown>,
  freeform: string
): string | null {
  const json = Object.keys(structured).length > 0 ? JSON.stringify(structured) : ''
  const tail = freeform.trim()
  if (!json && !tail) return null
  if (!json) return tail
  if (!tail) return json
  return `${json}\n${tail}`
}

/** Linhas em português para o cartão do CRM (evita mostrar JSON cru). */
export function describeStructuredOnboardingNotes(structured: Record<string, unknown>): string[] {
  const lines: string[] = []
  if (typeof structured.simpleOnboardingCompletedAt === 'string' && structured.simpleOnboardingCompletedAt) {
    const d = new Date(structured.simpleOnboardingCompletedAt)
    if (!Number.isNaN(d.getTime())) {
      lines.push(`Onboarding simplificado concluído em: ${formatDateTime(d)}.`)
    }
  }

  if (typeof structured.businessType === 'string' && structured.businessType) {
    lines.push(`Segmento: ${onboardingSegmentLabel(structured.businessType)}.`)
  }
  if (typeof structured.monthlyRevenue === 'string' && structured.monthlyRevenue) {
    lines.push(`Faturamento informado: ${onboardingRevenueLabel(structured.monthlyRevenue)}.`)
  }
  if (typeof structured.teamSize === 'string' && structured.teamSize) {
    lines.push(`Equipe: ${onboardingTeamSizeLabel(structured.teamSize)}.`)
  }
  if (typeof structured.howHeard === 'string' && structured.howHeard) {
    lines.push(`Como conheceu: ${onboardingHowHeardLabel(structured.howHeard)}.`)
  }
  if (typeof structured.referralCodeAtOnboarding === 'string' && structured.referralCodeAtOnboarding.trim()) {
    lines.push(`Código de indicação: ${structured.referralCodeAtOnboarding.trim().toUpperCase()}.`)
  }

  const mode = structured.onboardingMode
  if (mode === 'ASSISTED') {
    lines.push('Modo de onboarding: assistido (com apoio da equipe na montagem).')
  } else if (mode === 'SELF_SERVICE') {
    lines.push('Modo de onboarding: por conta própria (self-service no painel).')
  }

  const updatedAt = structured.onboardingModeUpdatedAt
  if (typeof updatedAt === 'string' && updatedAt) {
    const d = new Date(updatedAt)
    if (!Number.isNaN(d.getTime())) {
      lines.push(`Última atualização desse modo: ${formatDateTime(d)}.`)
    }
  }

  if (typeof structured.assistedSubmittedAt === 'string' && structured.assistedSubmittedAt) {
    const d = new Date(structured.assistedSubmittedAt)
    if (!Number.isNaN(d.getTime())) {
      lines.push(`Pedido de onboarding assistido enviado em: ${formatDateTime(d)}.`)
    }
  }

  if (typeof structured.assistedBrief === 'string' && structured.assistedBrief.trim()) {
    const raw = structured.assistedBrief.trim()
    const brief = raw.slice(0, 160)
    const suffix = raw.length > 160 ? '…' : ''
    lines.push(`Resumo do lojista: ${brief}${suffix}`)
  }

  const total = structured.assistedMenuTotalProducts
  if (typeof total === 'number' && total > 0) {
    const pending = structured.assistedMenuPendingPrices
    const pendingPart =
      typeof pending === 'number' && pending > 0 ? ` · ${pending} preço(s) pendente(s)` : ''
    lines.push(`Rascunho de cardápio gerado: ${total} produto(s)${pendingPart}.`)
  }

  if (typeof structured.assistedMenuDraftError === 'string' && structured.assistedMenuDraftError.trim()) {
    lines.push(`Erro no rascunho automático: ${structured.assistedMenuDraftError.trim().slice(0, 200)}`)
  }

  if (typeof structured.assistedOptInNotifiedAt === 'string' && structured.assistedOptInNotifiedAt) {
    const d = new Date(structured.assistedOptInNotifiedAt)
    if (!Number.isNaN(d.getTime())) {
      lines.push(`WhatsApp de confirmação (assistido) enviado em: ${formatDateTime(d)}.`)
    }
  }

  // Campos do fluxo trial intake (/ativar)
  if (structured.agentPaused === true || structured.humanTakeoverAt) {
    const reason =
      typeof structured.humanTakeoverReason === 'string' ? structured.humanTakeoverReason : 'atendimento humano'
    const at =
      typeof structured.humanTakeoverAt === 'string' ? new Date(structured.humanTakeoverAt) : null
    const when =
      at && !Number.isNaN(at.getTime()) ? formatDateTime(at) : 'recentemente'
    lines.push(`Agente autônomo pausado (${reason}) desde ${when}.`)
  }

  if (typeof structured.trialIntakeSubmittedAt === 'string' && structured.trialIntakeSubmittedAt) {
    const d = new Date(structured.trialIntakeSubmittedAt)
    if (!Number.isNaN(d.getTime())) {
      lines.push(`Trial intake submetido em: ${formatDateTime(d)}.`)
    }
  }

  const menuSourceLabels: Record<string, string> = {
    ANOTA_URL: 'link Anota AI',
    IFOOD_URL: 'link iFood',
    OTHER_URL: 'link externo',
    FILE: 'arquivo',
    ASSISTED: 'assistido (equipe iDelivery)',
    SKIP: 'ignorado pelo lojista',
  }
  if (typeof structured.menuSource === 'string' && structured.menuSource) {
    const label = menuSourceLabels[structured.menuSource] || structured.menuSource
    const urlPart =
      typeof structured.menuSourceUrl === 'string' && structured.menuSourceUrl
        ? ` (${structured.menuSourceUrl.slice(0, 80)})`
        : ''
    lines.push(`Fonte do cardápio: ${label}${urlPart}.`)
  }

  const provStatus = structured.provisioningStatus
  if (typeof provStatus === 'string' && provStatus) {
    const provLabels: Record<string, string> = {
      PENDING: 'aguardando import',
      MENU_IMPORTING: 'importando...',
      MENU_APPLIED: 'cardápio aplicado',
      MENU_FAILED: 'falha no import',
      MENU_SKIPPED: 'cardápio ignorado',
      NEEDS_ADMIN_REVIEW: 'aguardando revisão admin',
    }
    lines.push(`Status do provisionamento: ${provLabels[provStatus] ?? provStatus}.`)
  }

  if (typeof structured.provisioningError === 'string' && structured.provisioningError.trim()) {
    lines.push(`Erro no provisionamento: ${structured.provisioningError.trim().slice(0, 200)}`)
  }

  const importStats = structured.menuImportStats
  if (importStats && typeof importStats === 'object') {
    const s = importStats as Record<string, number>
    lines.push(
      `Import: ${s.categoriesCount ?? 0} cat. · ${s.productsCount ?? 0} prod. · ${s.variantsCount ?? 0} var. · ${s.extrasCount ?? 0} extras.`
    )
  }

  if (typeof structured.deliveryMode === 'string' && structured.deliveryMode) {
    const deliveryLabels: Record<string, string> = {
      WHOLE_CITY_FIXED: 'toda a cidade (taxa fixa)',
      BY_NEIGHBORHOOD: 'por bairro',
      PICKUP_ONLY: 'apenas retirada',
    }
    lines.push(`Modo de entrega: ${deliveryLabels[structured.deliveryMode] ?? structured.deliveryMode}.`)
  }

  const leadProfile = structured.leadProfile
  if (leadProfile && typeof leadProfile === 'object' && !Array.isArray(leadProfile)) {
    const p = leadProfile as Record<string, unknown>
    const bits: string[] = []
    if (typeof p.businessType === 'string') bits.push(p.businessType)
    if (typeof p.city === 'string') bits.push(p.city)
    if (typeof p.mainPain === 'string') bits.push(`dor: ${p.mainPain}`)
    if (typeof p.ordersPerDay === 'string') bits.push(`${p.ordersPerDay} pedidos/dia`)
    if (bits.length) lines.push(`Perfil comercial: ${bits.join(' · ')}.`)
  }

  const convLog = structured.conversationLog
  if (convLog && typeof convLog === 'object' && !Array.isArray(convLog)) {
    const summary = (convLog as Record<string, unknown>).summary
    if (typeof summary === 'string' && summary.trim()) {
      lines.push(`Resumo da conversa: ${summary.trim().slice(0, 220)}${summary.length > 220 ? '…' : ''}`)
    }
  }

  const metrics = structured.salesAgentMetrics
  if (metrics && typeof metrics === 'object' && !Array.isArray(metrics)) {
    const m = metrics as Record<string, unknown>
    const inb = typeof m.inboundCount === 'number' ? m.inboundCount : 0
    const out = typeof m.outboundCount === 'number' ? m.outboundCount : 0
    if (inb > 0 || out > 0) {
      lines.push(`Agente WhatsApp: ${inb} msg recebidas · ${out} respostas automáticas.`)
    }
  }

  if (lines.length === 0 && Object.keys(structured).length > 0) {
    lines.push('Existem registros técnicos automáticos associados a este lead.')
  }

  return lines
}
