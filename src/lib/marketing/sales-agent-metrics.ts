/**
 * Métricas leves do agente comercial (armazenadas nas internalNotes / JSON estruturado).
 */
import { splitSalesContactInternalNotes, mergeSalesContactInternalNotes } from '@/lib/marketing/sales-contact-internal-notes'

export type SalesAgentMetrics = {
  inboundCount: number
  outboundCount: number
  commercialAnswers: number
  handoffs: number
  trialLinksSent: number
  validationFallbacks: number
  plannerLlm: number
  plannerRule: number
  irrelevantFlags: number
  startedAt?: string
  lastInboundAt?: string
  lastOutboundAt?: string
}

export function emptySalesAgentMetrics(): SalesAgentMetrics {
  return {
    inboundCount: 0,
    outboundCount: 0,
    commercialAnswers: 0,
    handoffs: 0,
    trialLinksSent: 0,
    validationFallbacks: 0,
    plannerLlm: 0,
    plannerRule: 0,
    irrelevantFlags: 0,
  }
}

export function readSalesAgentMetrics(internalNotes: string | null | undefined): SalesAgentMetrics {
  const { structured } = splitSalesContactInternalNotes(internalNotes)
  const raw = structured.salesAgentMetrics
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptySalesAgentMetrics()
  const o = raw as Record<string, unknown>
  const n = (k: string) => {
    const v = o[k]
    return typeof v === 'number' && v >= 0 ? Math.floor(v) : 0
  }
  return {
    inboundCount: n('inboundCount'),
    outboundCount: n('outboundCount'),
    commercialAnswers: n('commercialAnswers'),
    handoffs: n('handoffs'),
    trialLinksSent: n('trialLinksSent'),
    validationFallbacks: n('validationFallbacks'),
    plannerLlm: n('plannerLlm'),
    plannerRule: n('plannerRule'),
    irrelevantFlags: n('irrelevantFlags'),
    startedAt: typeof o.startedAt === 'string' ? o.startedAt : undefined,
    lastInboundAt: typeof o.lastInboundAt === 'string' ? o.lastInboundAt : undefined,
    lastOutboundAt: typeof o.lastOutboundAt === 'string' ? o.lastOutboundAt : undefined,
  }
}

export type SalesAgentMetricsPatch = Partial<SalesAgentMetrics> & {
  increment?: Partial<Record<keyof SalesAgentMetrics, number>>
}

export function patchSalesAgentMetrics(
  internalNotes: string | null | undefined,
  patch: SalesAgentMetricsPatch
): string | null {
  const { structured, freeformTail } = splitSalesContactInternalNotes(internalNotes)
  const base = readSalesAgentMetrics(internalNotes)
  const inc = patch.increment || {}
  const next: SalesAgentMetrics = {
    ...base,
    ...patch,
    inboundCount: base.inboundCount + (inc.inboundCount || 0),
    outboundCount: base.outboundCount + (inc.outboundCount || 0),
    commercialAnswers: base.commercialAnswers + (inc.commercialAnswers || 0),
    handoffs: base.handoffs + (inc.handoffs || 0),
    trialLinksSent: base.trialLinksSent + (inc.trialLinksSent || 0),
    validationFallbacks: base.validationFallbacks + (inc.validationFallbacks || 0),
    plannerLlm: base.plannerLlm + (inc.plannerLlm || 0),
    plannerRule: base.plannerRule + (inc.plannerRule || 0),
    irrelevantFlags: base.irrelevantFlags + (inc.irrelevantFlags || 0),
    startedAt: base.startedAt || new Date().toISOString(),
    lastInboundAt: patch.lastInboundAt || base.lastInboundAt,
    lastOutboundAt: patch.lastOutboundAt || base.lastOutboundAt,
  }
  delete (next as Record<string, unknown>).increment
  return mergeSalesContactInternalNotes({ ...structured, salesAgentMetrics: next }, freeformTail)
}

export function formatMetricsForCrm(metrics: SalesAgentMetrics): string {
  return (
    `Agente: ${metrics.inboundCount} in / ${metrics.outboundCount} out; ` +
    `comercial=${metrics.commercialAnswers}; handoff=${metrics.handoffs}; trial=${metrics.trialLinksSent}`
  )
}
