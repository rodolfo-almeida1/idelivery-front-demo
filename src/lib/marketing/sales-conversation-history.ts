/**
 * Histórico unificado da conversa comercial (contato CRM + prospecto no mapa WhatsApp).
 */
import { prisma } from '@/lib/prisma/client'
import { chatCompletion } from '@/lib/ai/openai'
import { splitSalesContactInternalNotes, mergeSalesContactInternalNotes } from '@/lib/marketing/sales-contact-internal-notes'
import { normalizeInboundText } from '@/lib/marketing/sales-agent-policy'

export type ConversationRole = 'lead' | 'agent'

export type ConversationLogMessage = {
  role: ConversationRole
  text: string
  at: string
}

export type SalesConversationLog = {
  summary: string
  messages: ConversationLogMessage[]
  updatedAt?: string
}

const MAX_MESSAGES = 36
const MAX_SUMMARY = 600

export function emptyConversationLog(): SalesConversationLog {
  return { summary: '', messages: [] }
}

export function readConversationLog(internalNotes: string | null | undefined): SalesConversationLog {
  const { structured } = splitSalesContactInternalNotes(internalNotes)
  const raw = structured.conversationLog
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyConversationLog()
  const o = raw as Record<string, unknown>
  const messages = Array.isArray(o.messages)
    ? (o.messages as unknown[])
        .filter((m) => m && typeof m === 'object')
        .map((m) => {
          const row = m as Record<string, unknown>
          const role = row.role === 'agent' ? 'agent' : 'lead'
          return {
            role,
            text: String(row.text || '').slice(0, 800),
            at: typeof row.at === 'string' ? row.at : new Date().toISOString(),
          } as ConversationLogMessage
        })
        .slice(-MAX_MESSAGES)
    : []
  return {
    summary: typeof o.summary === 'string' ? o.summary.slice(0, MAX_SUMMARY) : '',
    messages,
    updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt : undefined,
  }
}

export function writeConversationLog(
  internalNotes: string | null | undefined,
  log: SalesConversationLog | null
): string | null {
  const { structured, freeformTail } = splitSalesContactInternalNotes(internalNotes)
  const next = { ...structured }
  if (log && (log.messages.length > 0 || log.summary)) {
    next.conversationLog = {
      summary: log.summary.slice(0, MAX_SUMMARY),
      messages: log.messages.slice(-MAX_MESSAGES),
      updatedAt: new Date().toISOString(),
    }
  } else {
    delete next.conversationLog
  }
  return mergeSalesContactInternalNotes(next, freeformTail)
}

function appendMessage(log: SalesConversationLog, role: ConversationRole, text: string): SalesConversationLog {
  const t = normalizeInboundText(text)
  if (!t) return log
  const messages = [...log.messages, { role, text: t.slice(0, 800), at: new Date().toISOString() }].slice(-MAX_MESSAGES)
  return { ...log, messages, updatedAt: new Date().toISOString() }
}

export function appendInboundToLog(log: SalesConversationLog, text: string): SalesConversationLog {
  return appendMessage(log, 'lead', text)
}

export function appendOutboundToLog(log: SalesConversationLog, text: string): SalesConversationLog {
  return appendMessage(log, 'agent', text)
}

export async function loadContactMessagesFromDb(contactId: string): Promise<ConversationLogMessage[]> {
  try {
    const rows = await (prisma as any).salesOnboardingMessage.findMany({
      where: { contactId },
      orderBy: { sentAt: 'desc' },
      take: 24,
      select: { variant: true, message: true, sentAt: true },
    })
    if (!rows?.length) return []
    return rows
      .reverse()
      .map((row: { variant: string; message: string; sentAt: Date }) => {
        const isInbound =
          row.variant === 'AGENT_INBOUND' || String(row.message || '').startsWith('INBOUND:')
        const body = String(row.message || '')
          .replace(/^INBOUND:\s*/i, '')
          .trim()
        return {
          role: isInbound ? ('lead' as const) : ('agent' as const),
          text: body.slice(0, 800),
          at: row.sentAt?.toISOString?.() || new Date().toISOString(),
        }
      })
  } catch {
    return []
  }
}

/** Mescla log das notas com mensagens do CRM (contato). */
export async function mergeConversationHistory(input: {
  internalNotes: string | null | undefined
  contactId?: string | null
}): Promise<SalesConversationLog> {
  let log = readConversationLog(input.internalNotes)
  if (input.contactId) {
    const dbMessages = await loadContactMessagesFromDb(input.contactId)
    if (dbMessages.length > 0) {
      const byKey = new Map<string, ConversationLogMessage>()
      for (const m of [...dbMessages, ...log.messages]) {
        byKey.set(`${m.at}|${m.role}|${m.text.slice(0, 40)}`, m)
      }
      log = {
        ...log,
        messages: Array.from(byKey.values())
          .sort((a, b) => a.at.localeCompare(b.at))
          .slice(-MAX_MESSAGES),
      }
    }
  }
  return log
}

export function formatHistoryForPrompt(log: SalesConversationLog, maxMessages = 8): string {
  const recent = log.messages.slice(-maxMessages)
  const lines = recent.map((m) => `${m.role === 'lead' ? 'Lead' : 'iDelivery'}: ${m.text}`)
  const summaryBlock = log.summary ? `Resumo da conversa:\n${log.summary}\n\n` : ''
  return summaryBlock + (lines.length ? `Últimas mensagens:\n${lines.join('\n')}` : 'Sem histórico anterior.')
}

/** Atualiza resumo rolante (LLM opcional). */
export async function updateRollingSummary(input: {
  log: SalesConversationLog
  inbound: string
  outbound: string
  profileSummary: string
  llmEnabled: boolean
}): Promise<string> {
  const ruleSummary = buildRuleBasedSummary(input.log, input.inbound, input.profileSummary)
  if (!input.llmEnabled || !process.env.OPENAI_API_KEY) return ruleSummary

  try {
    const raw = await chatCompletion({
      messages: [
        {
          role: 'system',
          content:
            'Resuma em até 3 frases em português o estado da conversa comercial iDelivery (lead, negócio, dúvidas, próximo passo). Sem inventar fatos.',
        },
        {
          role: 'user',
          content: `${formatHistoryForPrompt(input.log, 10)}\n\nPerfil:\n${input.profileSummary}\n\nÚltima troca:\nLead: ${input.inbound}\niDelivery: ${input.outbound}`,
        },
      ],
      temperature: 0.2,
      maxTokens: 180,
      usageFeature: 'sales_commercial_summary',
    })
    const t = String(raw || '').trim()
    return t.length > 20 ? t.slice(0, MAX_SUMMARY) : ruleSummary
  } catch {
    return ruleSummary
  }
}

function buildRuleBasedSummary(
  log: SalesConversationLog,
  inbound: string,
  profileSummary: string
): string {
  const prev = log.summary || ''
  const snippet = normalizeInboundText(inbound).slice(0, 120)
  const combined = [prev, profileSummary, snippet ? `Último: ${snippet}` : ''].filter(Boolean).join(' | ')
  return combined.slice(0, MAX_SUMMARY)
}
