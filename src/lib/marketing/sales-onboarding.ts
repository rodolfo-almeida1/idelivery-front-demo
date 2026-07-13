import { prisma } from '@/lib/prisma/client'
import { markSalesContactHumanTakeover } from '@/lib/marketing/sales-agent-policy'
import {
  getSalesWhatsAppIntegration,
  sendSalesWhatsAppMessage,
  withSalesWhatsAppDefaults,
} from '@/lib/marketing/sales-whatsapp'
import { isSalesCommercialWebhookClient } from '@/lib/marketing/sales-commercial-client'
import {
  markSalesProspectHumanTakeover,
  upsertSalesProspectSession,
} from '@/lib/marketing/sales-prospect-session'
import {
  buildLoginUrl,
  buildTrialLinkForPhone,
  deriveSalesLeadMemory,
  findSalesOnboardingContactByPhone,
} from '@/lib/marketing/sales-lead-memory'
import {
  mergeSalesContactInternalNotes,
  splitSalesContactInternalNotes,
} from '@/lib/marketing/sales-contact-internal-notes'

function getFirstName(name: string) {
  return name.trim().split(/\s+/)[0] || 'Lojista'
}

type AutomationStage = 'D0' | 'D1' | 'D3' | 'D7' | 'RECOVERY'
type MessageVariant = 'A' | 'B'

type ContactRow = {
  id: string
  tenantId: string
  phone: string
  status: string
  attempts: number
  welcomeSentAt: Date | null
  lastAttemptAt: Date | null
  internalNotes: string | null
  createdAt: Date
  tenant: {
    id: string
    name: string
    createdAt: Date
    onboardingCompleted: boolean
    subscriptionPlan: string
    users: Array<{ name: string | null; password: string | null }>
  }
}

/** Primeira mensagem após cadastro na landing (canal comercial → WhatsApp do lojista). */
function buildHybridLeadWelcomeMessage(input: { name: string; storeName: string; variant: MessageVariant }) {
  const first = getFirstName(input.name)
  if (input.variant === 'B') {
    return [
      `Oi, ${first}! Seja bem-vindo(a) à família iDelivery. 💚`,
      `A *${input.storeName}* já está com os *7 dias grátis* liberados.`,
      'Em poucos instantes nosso time chama você por aqui para alinhar a configuração com calma.',
      'Se preferir ir na frente, pode entrar no painel pelo link da tela de confirmação ou pelo login no site.',
    ].join('\n\n')
  }
  return [
    `Oi, ${first}! Bem-vindo(a) à família iDelivery. 🎉`,
    `Sua loja *${input.storeName}* já está com o teste grátis de *7 dias* ativo.`,
    'Em instantes nosso time entra em contato com você por este WhatsApp para te dar todo o suporte.',
  ].join('\n\n')
}

function buildFollowUpMessage(input: {
  name: string
  storeName: string
  stage: 'D1' | 'D3' | 'D7'
  variant: MessageVariant
}) {
  const first = getFirstName(input.name)
  if (input.stage === 'D1' && input.variant === 'B') {
    return [
      `${first}, rapido: em 10 minutos consigo te deixar pronto para receber pedidos.`,
      `A *${input.storeName}* pode sair na frente hoje se ativarmos juntos agora.`,
      'Me manda *1* que te chamo no atendimento humano.',
    ].join('\n\n')
  }
  if (input.stage === 'D1') {
    return [
      `Oi, ${first}! Passando para te ajudar com os primeiros passos da *${input.storeName}*.`,
      'Se quiser, eu mesmo te guio em 10 minutos para subir cardapio e abrir pedidos hoje.',
      'Responda *1* e eu te chamo agora.',
    ].join('\n\n')
  }
  if (input.stage === 'D3' && input.variant === 'B') {
    return [
      `${first}, a maioria dos lojistas que ativa no D3 comecam a testar vendas mais rapido.`,
      'Se quiser, organizo contigo um plano curto: cardapio, horario e divulgacao inicial.',
      'Responda *1* para ativacao assistida.',
    ].join('\n\n')
  }
  if (input.stage === 'D3') {
    return [
      `${first}, uma dica rapida para acelerar vendas na *${input.storeName}*:`,
      'Lojas que configuram cardapio + horario + WhatsApp no mesmo dia tendem a ativar mais rapido.',
      'Quer que eu configure com voce agora? Responda *1*.',
    ].join('\n\n')
  }
  if (input.variant === 'B') {
    return [
      `${first}, seu teste da *${input.storeName}* ainda pode virar vendas rapidamente.`,
      'Se quiser, priorizo seu caso com acompanhamento humano para acelerar o primeiro pedido.',
      'Responda *1* para receber suporte comercial agora.',
    ].join('\n\n')
  }
  return [
    `${first}, ultimo lembrete do seu trial da *${input.storeName}*.`,
    'Se quiser, ativamos tudo juntos em chamada curta para voce ja comecar a receber pedidos.',
    'Responda *1* para atendimento humano prioritario.',
  ].join('\n\n')
}

function buildRecoveryMessage(input: { name: string; storeName: string; variant: MessageVariant }) {
  const first = getFirstName(input.name)
  if (input.variant === 'B') {
    return [
      `${first}, notei que a *${input.storeName}* ainda nao fez o primeiro pedido.`,
      'Podemos fazer uma ativacao expressa sem custo: ajustes + plano de divulgacao inicial.',
      'Responda *1* e eu priorizo seu atendimento agora.',
    ].join('\n\n')
  }
  return [
    `${first}, vi que a *${input.storeName}* ainda nao recebeu o primeiro pedido.`,
    'Posso te entregar uma ativacao assistida sem custo extra: ajustamos cardapio, taxas e divulgacao inicial.',
    'Responda *1* para ativacao concierge.',
  ].join('\n\n')
}

function appendCommercialBoosters(
  baseMessage: string,
  config: ReturnType<typeof withSalesWhatsAppDefaults>
) {
  const lines: string[] = [baseMessage]

  if (config.activationOfferEnabled) {
    lines.push(
      config.activationOfferText?.trim() ||
        'Oferta ativa: assinando agora, sua ativacao recebe acompanhamento prioritario.'
    )
  }

  if (config.socialProofEnabled) {
    lines.push(
      config.socialProofText?.trim() ||
        'Prova social: lojas que ativam o painel no primeiro dia tendem a converter mais rapido.'
    )
  }

  if (config.conciergeEnabled) {
    lines.push('Quer ativacao concierge? Responda *1* e assumimos a configuracao com voce.')
  }

  return lines.join('\n\n')
}

function hashSeed(input: string) {
  let hash = 0
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) % 100000
  }
  return hash
}

function pickMessageVariant(input: {
  tenantId: string
  stage: AutomationStage
  config: ReturnType<typeof withSalesWhatsAppDefaults>
}): MessageVariant {
  if (!input.config.abTestingEnabled) return 'A'
  const weight = Math.max(0, Math.min(100, Number(input.config.abVariantBWeight || 50)))
  const bucket = hashSeed(`${input.tenantId}:${input.stage}`) % 100
  return bucket < weight ? 'B' : 'A'
}

function stageToPrismaEnum(stage: AutomationStage): 'D0' | 'D1' | 'D3' | 'D7' | 'RECOVERY' {
  return stage
}

export function computeSalesLeadScore(input: {
  hasOrder: boolean
  isPaidTraffic: boolean
  onboardingCompleted: boolean
  subscriptionPlan: string
  status: string
  attempts: number
  ageHours: number
}) {
  let score = 40
  if (input.isPaidTraffic) score += 15
  if (input.onboardingCompleted) score += 10
  if (!input.hasOrder) score += 12
  if (input.status === 'REPLIED') score += 20
  if (input.status === 'FAILED') score -= 10
  if (input.status === 'HUMAN_ASSIGNED') score += 8
  if (input.status === 'OPTOUT') score = 0
  if (input.subscriptionPlan !== 'FREE') score -= 15
  if (input.attempts >= 4) score -= 8
  if (input.ageHours > 168 && !input.hasOrder) score -= 8
  const clamped = Math.max(0, Math.min(100, Math.round(score)))
  const tier = clamped >= 75 ? 'HOT' : clamped >= 50 ? 'WARM' : 'COLD'
  return { score: clamped, tier }
}

function resolveStage(input: {
  contact: ContactRow
  hasOrder: boolean
  config: ReturnType<typeof withSalesWhatsAppDefaults>
  now: Date
}): AutomationStage | null {
  const { contact, hasOrder, config, now } = input
  if (['REPLIED', 'HUMAN_ASSIGNED', 'OPTOUT'].includes(contact.status)) return null

  const ageHours = (now.getTime() - contact.tenant.createdAt.getTime()) / (1000 * 60 * 60)
  const attempts = contact.attempts || 0

  if (!contact.welcomeSentAt && config.autoWelcomeEnabled) return 'D0'
  if (!config.followUpEnabled) {
    if (config.coldLeadRecoveryEnabled && !hasOrder && ageHours >= 48 && attempts >= 1 && attempts < 5) {
      return 'RECOVERY'
    }
    return null
  }

  if (config.followUpD1Enabled && ageHours >= 24 && attempts < 2) return 'D1'
  if (config.followUpD3Enabled && ageHours >= 72 && attempts < 3) return 'D3'
  if (config.followUpD7Enabled && ageHours >= 168 && attempts < 4) return 'D7'

  if (config.coldLeadRecoveryEnabled && !hasOrder && ageHours >= 48 && attempts >= 1 && attempts < 5) {
    return 'RECOVERY'
  }
  return null
}

function ownerNameFromContact(contact: ContactRow) {
  return contact.tenant.users[0]?.name?.trim() || contact.tenant.name
}

async function sendAutomationMessage(input: {
  contact: ContactRow
  stage: AutomationStage
  config: ReturnType<typeof withSalesWhatsAppDefaults>
}) {
  const ownerName = ownerNameFromContact(input.contact)
  const storeName = input.contact.tenant.name
  const variant = pickMessageVariant({
    tenantId: input.contact.tenantId,
    stage: input.stage,
    config: input.config,
  })

  const message =
    input.stage === 'D0'
      ? buildHybridLeadWelcomeMessage({ name: ownerName, storeName, variant })
      : input.stage === 'RECOVERY'
        ? buildRecoveryMessage({ name: ownerName, storeName, variant })
        : buildFollowUpMessage({ name: ownerName, storeName, stage: input.stage, variant })

  const enrichedMessage = appendCommercialBoosters(message, input.config)
  const result = await sendSalesWhatsAppMessage({
    toPhone: input.contact.phone,
    message: enrichedMessage,
    integration: input.config,
  })

  await (prisma as any).salesOnboardingMessage.create({
    data: {
      contactId: input.contact.id,
      stage: stageToPrismaEnum(input.stage),
      variant,
      message: enrichedMessage,
      wasSuccessful: result.success,
      error: result.success ? null : result.error || null,
      sentAt: new Date(),
    },
  })

  return { ...result, variant, message: enrichedMessage }
}

export async function dispatchSalesWelcomeForNewTenant(input: {
  tenantId: string
  ownerName: string
  storeName: string
  phone?: string | null
}) {
  const rawPhone = (input.phone || '').trim()
  if (!rawPhone) return

  const integration = withSalesWhatsAppDefaults(await getSalesWhatsAppIntegration())
  if (!integration.enabled || !integration.autoWelcomeEnabled) return

  const contact = await (prisma as any).salesOnboardingContact.upsert({
    where: { tenantId: input.tenantId },
    create: {
      tenantId: input.tenantId,
      phone: rawPhone,
      status: 'PENDING',
      attempts: 0,
    },
    update: {
      phone: rawPhone,
    },
  })

  const variant = pickMessageVariant({
    tenantId: input.tenantId,
    stage: 'D0',
    config: integration,
  })
  const message = appendCommercialBoosters(
    buildHybridLeadWelcomeMessage({
      name: input.ownerName,
      storeName: input.storeName,
      variant,
    }),
    integration
  )

  const result = await sendSalesWhatsAppMessage({
    toPhone: rawPhone,
    message,
    integration,
  })

  await (prisma as any).salesOnboardingMessage.create({
    data: {
      contactId: contact.id,
      stage: 'D0',
      variant,
      message,
      wasSuccessful: result.success,
      error: result.success ? null : result.error || null,
      sentAt: new Date(),
    },
  })

  await (prisma as any).salesOnboardingContact.update({
    where: { tenantId: input.tenantId },
    data: {
      attempts: { increment: 1 },
      lastAttemptAt: new Date(),
      status: result.success ? 'SENT' : 'FAILED',
      welcomeSentAt: result.success ? new Date() : null,
      lastError: result.success ? null : result.error || 'Falha no envio',
    },
  })
}

export async function runSalesOnboardingAutomation(input?: { limit?: number; dryRun?: boolean }) {
  const integration = withSalesWhatsAppDefaults(await getSalesWhatsAppIntegration())
  if (!integration.enabled) {
    return { processed: 0, sent: 0, failed: 0, skipped: 0, reason: 'Canal comercial desativado.' }
  }

  const limit = Math.max(1, Math.min(200, input?.limit ?? 80))
  const now = new Date()

  const contacts = (await (prisma as any).salesOnboardingContact.findMany({
    take: limit,
    orderBy: [{ updatedAt: 'asc' }],
    include: {
      tenant: {
        select: {
          id: true,
          name: true,
          createdAt: true,
          onboardingCompleted: true,
          subscriptionPlan: true,
          users: {
            where: { role: 'TENANT_OWNER' },
            select: { name: true, password: true },
            take: 1,
          },
        },
      },
    },
  })) as ContactRow[]

  if (contacts.length === 0) {
    return { processed: 0, sent: 0, failed: 0, skipped: 0 }
  }

  const tenantIds = contacts.map((c) => c.tenantId)
  const tenantsWithOrders = await prisma.order.findMany({
    where: {
      tenantId: { in: tenantIds },
      status: { not: 'CANCELLED' },
    },
    select: { tenantId: true },
    distinct: ['tenantId'],
  })
  const hasOrderSet = new Set(tenantsWithOrders.map((row) => row.tenantId))
  const acquisitions = await (prisma as any).tenantAcquisition.findMany({
    where: { tenantId: { in: tenantIds } },
    select: { tenantId: true, isPaidTraffic: true },
  })
  const paidTrafficSet = new Set(
    acquisitions.filter((row: { isPaidTraffic: boolean }) => row.isPaidTraffic).map((row: { tenantId: string }) => row.tenantId)
  )

  let sent = 0
  let failed = 0
  let skipped = 0
  let highPriority = 0

  for (const contact of contacts) {
    const ageHours = (now.getTime() - contact.tenant.createdAt.getTime()) / (1000 * 60 * 60)
    const leadScore = computeSalesLeadScore({
      hasOrder: hasOrderSet.has(contact.tenantId),
      isPaidTraffic: paidTrafficSet.has(contact.tenantId),
      onboardingCompleted: contact.tenant.onboardingCompleted,
      subscriptionPlan: contact.tenant.subscriptionPlan,
      status: contact.status,
      attempts: contact.attempts,
      ageHours,
    })
    if (integration.leadScoringEnabled && leadScore.tier === 'HOT') highPriority += 1

    const owner = contact.tenant.users[0]
    const leadMemory = deriveSalesLeadMemory({
      phone: contact.phone,
      internalNotes: contact.internalNotes ?? null,
      tenantId: contact.tenantId,
      storeName: contact.tenant.name,
      hasPassword: Boolean(owner?.password),
      onboardingCompleted: contact.tenant.onboardingCompleted,
      contactId: contact.id,
    })

    let stage = resolveStage({
      contact,
      hasOrder: hasOrderSet.has(contact.tenantId),
      config: integration,
      now,
    })

    if (!stage && leadMemory.lifecycle === 'store_password_pending') {
      const { structured } = splitSalesContactInternalNotes(contact.internalNotes ?? null)
      const submittedAt = structured.trialIntakeSubmittedAt
        ? new Date(String(structured.trialIntakeSubmittedAt)).getTime()
        : 0
      const ageHours =
        submittedAt && !Number.isNaN(submittedAt)
          ? (now.getTime() - submittedAt) / (1000 * 60 * 60)
          : 0
      if (
        !structured.passwordNudgeSentAt &&
        ageHours >= 24 &&
        ageHours < 168 &&
        !['OPTOUT', 'HUMAN_ASSIGNED'].includes(contact.status)
      ) {
        if (!input?.dryRun) {
          const pwdMsg = buildPasswordPendingNudgeMessage({
            name: ownerNameFromContact(contact),
            storeName: contact.tenant.name,
          })
          const pwdResult = await sendSalesWhatsAppMessage({
            toPhone: contact.phone,
            message: pwdMsg,
            integration,
          })
          const split = splitSalesContactInternalNotes(contact.internalNotes ?? null)
          const noteStr = mergeSalesContactInternalNotes(
            { ...split.structured, passwordNudgeSentAt: now.toISOString() },
            split.freeformTail
          )
          await (prisma as any).salesOnboardingContact.update({
            where: { tenantId: contact.tenantId },
            data: {
              internalNotes: noteStr,
              lastAttemptAt: now,
              attempts: { increment: 1 },
              status: pwdResult.success ? 'SENT' : 'FAILED',
              lastError: pwdResult.success ? null : pwdResult.error || 'Falha no lembrete de senha',
            },
          })
          await (prisma as any).salesOnboardingMessage.create({
            data: {
              contactId: contact.id,
              stage: 'MANUAL',
              variant: 'PASSWORD_NUDGE',
              message: pwdMsg,
              wasSuccessful: pwdResult.success,
              error: pwdResult.success ? null : pwdResult.error || null,
              sentAt: now,
            },
          })
          if (pwdResult.success) sent += 1
          else failed += 1
        } else {
          skipped += 1
        }
        continue
      }
    }

    if (!stage) {
      skipped += 1
      continue
    }

    if (input?.dryRun) {
      skipped += 1
      continue
    }

    const result = await sendAutomationMessage({
      contact,
      stage,
      config: integration,
    })

    await (prisma as any).salesOnboardingContact.update({
      where: { tenantId: contact.tenantId },
      data: {
        attempts: { increment: 1 },
        lastAttemptAt: now,
        status: result.success ? 'SENT' : 'FAILED',
        welcomeSentAt: stage === 'D0' && result.success ? now : contact.welcomeSentAt,
        lastError: result.success ? null : result.error || 'Falha no envio',
      },
    })

    if (result.success) sent += 1
    else failed += 1
  }

  const prospectFollowUp = await runSalesProspectTrialFollowUp({
    integration,
    dryRun: input?.dryRun,
  })

  return {
    processed: contacts.length,
    sent: sent + prospectFollowUp.sent,
    failed: failed + prospectFollowUp.failed,
    skipped: skipped + prospectFollowUp.skipped,
    highPriority,
    prospectTrialNudges: prospectFollowUp.sent,
  }
}

function buildPasswordPendingNudgeMessage(input: { name: string; storeName: string }) {
  const first = getFirstName(input.name)
  return [
    `Oi, ${first}! Sua loja *${input.storeName}* já está criada na iDelivery. ✅`,
    `Falta só *definir a senha* pelo link que enviamos no e-mail (veja também spam/lixo).`,
    `Depois acesse: *${buildLoginUrl()}*`,
    `Travou em algum passo? Responda aqui que te ajudamos.`,
  ].join('\n\n')
}

function buildProspectTrialNudgeMessage(input: { name: string; phone: string }) {
  const first = getFirstName(input.name)
  const link = buildTrialLinkForPhone(input.phone)
  return [
    `Oi, ${first}! Vi que você ainda não concluiu o cadastro do teste grátis.`,
    `O link leva poucos minutos — se travou em alguma tela, me conta que te ajudo:`,
    `👉 ${link}`,
  ].join('\n\n')
}

async function runSalesProspectTrialFollowUp(input: {
  integration: ReturnType<typeof withSalesWhatsAppDefaults>
  dryRun?: boolean
}) {
  if (!input.integration.enabled || !input.integration.followUpEnabled) {
    return { sent: 0, failed: 0, skipped: 0 }
  }

  const map = (input.integration as Record<string, unknown>).prospectByPhone
  if (!map || typeof map !== 'object') {
    return { sent: 0, failed: 0, skipped: 0 }
  }

  const now = Date.now()
  const minGapMs = 48 * 60 * 60 * 1000
  let sent = 0
  let failed = 0
  let skipped = 0

  for (const [phone, raw] of Object.entries(map as Record<string, { internalNotes?: string; status?: string; pushName?: string }>)) {
    if (!raw || typeof raw !== 'object') continue
    if (raw.status === 'OPTOUT' || raw.status === 'HUMAN_ASSIGNED') {
      skipped += 1
      continue
    }

    const linked = await findSalesOnboardingContactByPhone(phone)
    if (linked?.tenant) {
      skipped += 1
      continue
    }

    const memory = deriveSalesLeadMemory({
      phone,
      internalNotes: raw.internalNotes ?? null,
      storeName: 'sua loja',
    })
    if (memory.lifecycle !== 'prospect_awaiting_trial_signup') {
      skipped += 1
      continue
    }

    const { structured } = splitSalesContactInternalNotes(raw.internalNotes ?? null)
    if (structured.prospectTrialNudgeSentAt) {
      skipped += 1
      continue
    }

    const refIso =
      (typeof structured.trialLinkSentAt === 'string' && structured.trialLinkSentAt) ||
      (typeof structured.agentLastAutoReplyAt === 'string' && structured.agentLastAutoReplyAt) ||
      null
    if (!refIso) {
      skipped += 1
      continue
    }
    const refMs = new Date(refIso).getTime()
    if (Number.isNaN(refMs) || now - refMs < minGapMs) {
      skipped += 1
      continue
    }

    if (input.dryRun) {
      skipped += 1
      continue
    }

    const message = buildProspectTrialNudgeMessage({
      name: raw.pushName || 'Visitante',
      phone,
    })
    const result = await sendSalesWhatsAppMessage({
      toPhone: phone,
      message,
      integration: input.integration,
    })

    await upsertSalesProspectSession({
      phone,
      patchNotes: (prev) => {
        const split = splitSalesContactInternalNotes(prev)
        const next = {
          ...split.structured,
          prospectTrialNudgeSentAt: new Date().toISOString(),
        }
        return mergeSalesContactInternalNotes(next, split.freeformTail)
      },
    })

    if (result.success) sent += 1
    else failed += 1
  }

  return { sent, failed, skipped }
}

function normalizeInboundPhone(input: string) {
  const raw = String(input || '')
  const digits = raw.replace(/\D+/g, '')
  return digits
}

export async function registerSalesInboundReply(input: {
  clientId: string
  from: string
  message?: string | null
  fromMe?: boolean
}) {
  const integration = withSalesWhatsAppDefaults(await getSalesWhatsAppIntegration())
  if (!isSalesCommercialWebhookClient(input.clientId, integration)) {
    return { handled: false, reason: 'client_mismatch' as const }
  }
  const incoming = normalizeInboundPhone(input.from)
  if (!incoming) return { handled: true, reason: 'invalid_phone' as const }

  const candidates = new Set<string>([incoming])
  if (incoming.startsWith('55') && incoming.length > 11) candidates.add(incoming.slice(2))
  if (incoming.length >= 11) candidates.add(incoming.slice(-11))
  if (incoming.length >= 10) candidates.add(incoming.slice(-10))

  const ors = Array.from(candidates).flatMap((phone) => [
    { phone: { endsWith: phone } },
    { phone: { equals: phone } },
  ])

  const contact = await (prisma as any).salesOnboardingContact.findFirst({
    where: { OR: ors },
    orderBy: { updatedAt: 'desc' },
    select: { id: true, status: true, tenantId: true },
  })

  if (input.fromMe) {
    const now = new Date()
    if (contact) {
      await markSalesContactHumanTakeover(contact.id, 'outbound_from_commercial_whatsapp')
      const outboundText =
        typeof input.message === 'string' && input.message.trim()
          ? input.message.trim().slice(0, 4000)
          : '[mensagem enviada pelo WhatsApp comercial]'
      await (prisma as any).salesOnboardingMessage
        .create({
          data: {
            contactId: contact.id,
            stage: 'MANUAL',
            variant: null,
            message: outboundText,
            wasSuccessful: true,
            sentAt: now,
          },
        })
        .catch(() => null)
    } else if (incoming) {
      await markSalesProspectHumanTakeover(incoming, 'outbound_from_commercial_whatsapp')
    }
    return {
      handled: true,
      reason: 'outbound_event' as const,
      contactId: contact?.id,
      prospectPhone: contact ? undefined : incoming || undefined,
      humanTakeover: Boolean(contact || incoming),
    }
  }

  if (!contact) {
    return {
      handled: true,
      reason: 'prospect_inbound' as const,
      prospectPhone: incoming || undefined,
    }
  }

  if (contact.status !== 'OPTOUT') {
    await (prisma as any).salesOnboardingContact.update({
      where: { id: contact.id },
      data: {
        status: 'REPLIED',
        lastError: null,
      },
    })
  }

  const latestMessage = await (prisma as any).salesOnboardingMessage.findFirst({
    where: { contactId: contact.id, wasSuccessful: true, repliedAt: null },
    orderBy: { sentAt: 'desc' },
    select: { id: true },
  })

  if (latestMessage) {
    await (prisma as any).salesOnboardingMessage.update({
      where: { id: latestMessage.id },
      data: { repliedAt: new Date() },
    })
  }

  return {
    handled: true,
    reason: 'reply_tracked' as const,
    tenantId: contact.tenantId,
    contactId: contact.id,
  }
}
