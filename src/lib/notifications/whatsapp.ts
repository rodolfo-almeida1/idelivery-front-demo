import { randomUUID } from 'crypto'
import { OrderStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { ORDER_STATUS_LABELS } from '@/lib/constants/order-status'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import { URLS } from '@/lib/constants/domains'
import { resolveEvolutionBaseUrl } from '@/lib/whatsapp/evolution-config'
import { evolutionSendTypingPresence, evolutionSendTextMessage, evolutionSendMediaMessage } from '@/lib/whatsapp/evolution-outbound'
import { pickOutboundMessageGapMs, pickOutboundPreSendDelayMs } from '@/lib/whatsapp/outbound-humanization'
import {
  registerIntegrationOutboundPending,
  rememberNotifiedOrderForPhone,
  revokeIntegrationOutboundPending,
} from '@/lib/whatsapp/integration-outbound-dedup'
import { buildBrazilOrderPhoneDigitVariants } from '@/lib/utils/brazil-phone'
import { storeWhatsAppMessage } from '@/lib/whatsapp/inbox-store'
import { findConversationContactIdsByDigitVariants } from '@/lib/whatsapp/session-order-link'
import { resolveMemoryContactId } from '@/lib/whatsapp/resolve-conversation-contact'
import { getLoyaltyEarningsProjectionForOrder } from '@/lib/menu/projected-loyalty-earnings'
import { formatLoyaltyBenefitsBlock } from '@/lib/loyalty/loyalty-projection-message'

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** WhatsApp costuma ocultar "digitando" após ~20–25s; renovamos antes disso durante inferência longa. */
const WHATSAPP_TYPING_HEARTBEAT_MS = 18_000

type SendTypingOpts = {
  /** Pausa que virá em seguida (alinha duração do "composing" na Evolution ao sleep). */
  plannedPauseMs?: number
}

/** Grava no inbox a mesma cópia enviada pela API do bot (get_order_status lê OUT em qualquer conversa do mesmo MSISDN). */
async function persistOutboundIntegrationCopy(tenantId: string, phone: string, body: string): Promise<void> {
  const text = String(body || '').trim()
  if (!text) return
  const base = await resolveMemoryContactId(tenantId, phone)
  const variants = [...new Set(buildBrazilOrderPhoneDigitVariants(phone))].slice(0, 40)
  const fromDb = variants.length ? await findConversationContactIdsByDigitVariants(tenantId, variants) : []
  const targets = [...new Set([base, ...fromDb].filter(Boolean))]
  for (const contactId of targets) {
    await storeWhatsAppMessage({
      tenantId,
      contactId,
      direction: 'OUT',
      body: text,
      messageType: 'TEXT',
      status: 'SENT',
      providerMessageId: null,
    }).catch(() => null)
  }
}

/**
 * Envia indicador "digitando..." para o cliente no WhatsApp.
 * Legado: POST /api/v1/integration/message/:clientId/typing.
 * Evolution: POST /chat/sendPresence/{instance} (composing).
 */
async function sendTypingIndicator(
  botUrl: string,
  clientId: string,
  _apiKey: string,
  to: string,
  composing: boolean,
  opts?: SendTypingOpts
): Promise<void> {
  if (!composing) return
  const p = opts?.plannedPauseMs
  const delayMs =
    p != null && p > 0 ? Math.min(12_000, Math.max(800, p)) : Math.min(12_000, WHATSAPP_TYPING_HEARTBEAT_MS - 1000)
  await evolutionSendTypingPresence({
    baseUrl: botUrl,
    instanceName: clientId,
    number: to,
    delayMs,
  })
}

type ResolvedWhatsAppTarget = {
  botUrl: string
  clientId: string
  apiKey: string
  to: string
}

async function resolveTenantWhatsAppTarget(
  tenantId: string,
  phone: string,
  bypassBotPause?: boolean
): Promise<ResolvedWhatsAppTarget | null> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      whatsappEnabled: true,
      whatsappWebhookUrl: true,
      whatsappBotToken: true,
      whatsappClientId: true,
      whatsappBotActive: true,
    },
  })
  if (!tenant?.whatsappEnabled || !tenant.whatsappBotToken) return null
  if (tenant.whatsappBotActive === false && !bypassBotPause) return null
  const clientId = tenant.whatsappClientId || tenant.whatsappBotToken.split(':')[0]
  if (!clientId) return null
  const apiKey = tenant.whatsappBotToken.includes(':') ? tenant.whatsappBotToken.split(':')[1] : tenant.whatsappBotToken
  const to = phone.includes('@')
    ? phone
    : (() => {
        let n = phone.replace(/\D/g, '')
        if (n.startsWith('0')) n = n.slice(1)
        if (!n.startsWith('55') && n.length >= 10) n = `55${n}`
        return n
      })()
  const botUrl = resolveEvolutionBaseUrl(tenant.whatsappWebhookUrl)
  return { botUrl, clientId, apiKey, to }
}

/**
 * Uma rajada de "digitando..." no cliente (API do bot `/typing`).
 * Use antes de trabalho pesado ou {@link withWhatsAppTypingWhile} para manter durante a IA.
 */
export async function sendWhatsAppTypingIndicator(
  tenantId: string,
  phone: string,
  options?: { bypassBotPause?: boolean }
): Promise<void> {
  const r = await resolveTenantWhatsAppTarget(tenantId, phone, options?.bypassBotPause)
  if (!r) return
  await sendTypingIndicator(r.botUrl, r.clientId, r.apiKey, r.to, true)
}

/** Renova periodicamente "digitando..." enquanto a Promise principal roda (ex.: OpenAI + tools). */
export async function withWhatsAppTypingWhile<T>(
  tenantId: string,
  phone: string,
  fn: () => Promise<T>,
  options?: { bypassBotPause?: boolean }
): Promise<T> {
  await sendWhatsAppTypingIndicator(tenantId, phone, options).catch(() => {})
  const beat = setInterval(() => {
    void sendWhatsAppTypingIndicator(tenantId, phone, options).catch(() => {})
  }, WHATSAPP_TYPING_HEARTBEAT_MS)
  try {
    return await fn()
  } finally {
    clearInterval(beat)
  }
}

/**
 * Divide mensagem longa em várias mensagens menores (respeitando linhas e palavras).
 */
function splitLongMessage(message: string, maxLength: number = 1000): string[] {
  if (message.length <= maxLength) return [message]

  const messages: string[] = []
  const lines = message.split('\n')
  let currentMessage = ''

  for (const line of lines) {
    if ((currentMessage + line + '\n').length > maxLength) {
      if (currentMessage) {
        messages.push(currentMessage.trim())
        currentMessage = line + '\n'
      } else {
        const words = line.split(' ')
        for (const word of words) {
          if ((currentMessage + word + ' ').length > maxLength) {
            if (currentMessage) {
              messages.push(currentMessage.trim())
              currentMessage = word + ' '
            } else {
              messages.push(word)
            }
          } else {
            currentMessage += word + ' '
          }
        }
        currentMessage += '\n'
      }
    } else {
      currentMessage += line + '\n'
    }
  }
  if (currentMessage.trim()) messages.push(currentMessage.trim())
  return messages
}

export interface SendWhatsAppOptions {
  type?: string
  orderId?: string
  orderNumber?: string
  /** Delay em ms antes do primeiro envio. Omitido = 3, 4 ou 5s aleatórios; `0` = sem pausa nem "digitando" antes (ex.: reply manual na caixa). */
  delay?: number
  /** Dividir mensagens > 1000 caracteres e enviar por partes (padrão: true) */
  splitLongMessages?: boolean
  /**
   * Quando true, envia mesmo com "Bot Ativo" desligado (notificações de pedido, reply manual na caixa).
   * Fluxo automático do webhook / lembretes não deve usar bypass.
   */
  bypassBotPause?: boolean
  /**
   * Reenvio automático em falhas transitórias (rede, 429, 502–504). Padrão: ativo.
   * Use `false` para testes ou fluxos que não devem esperar backoff.
   */
  retry?: boolean
  /** Máximo de tentativas por parte da mensagem (default 4). Ignorado se `retry === false`. */
  maxSendAttempts?: number
  /**
   * Chave-base opcional para idempotência determinística por evento.
   * Quando definida, retries e reentradas do mesmo evento reutilizam a mesma chave.
   */
  idempotencyKeyBase?: string
}

/**
 * Envia mensagem via bot WhatsApp (API de integração).
 * Por padrão: divide mensagens longas em partes e usa delay entre envios.
 */
export async function sendWhatsAppMessage(
  tenantId: string,
  phone: string,
  message: string,
  options?: SendWhatsAppOptions
): Promise<{ success: boolean; error?: string }> {
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        whatsappEnabled: true,
        whatsappWebhookUrl: true,
        whatsappBotToken: true,
        whatsappClientId: true,
        whatsappBotActive: true,
      },
    })
    if (!tenant?.whatsappEnabled || !tenant.whatsappBotToken) {
      return { success: false, error: 'WhatsApp não habilitado' }
    }
    if (tenant.whatsappBotActive === false && !options?.bypassBotPause) {
      return { success: false, error: 'Bot pausado nas configurações de WhatsApp' }
    }
    const clientId = tenant.whatsappClientId || tenant.whatsappBotToken.split(':')[0]
    if (!clientId) return { success: false, error: 'Client ID não configurado' }
    const apiKey = tenant.whatsappBotToken.includes(':') ? tenant.whatsappBotToken.split(':')[1] : tenant.whatsappBotToken
    // Se vier ID completo (ex: xxx@lid ou xxx@s.whatsapp.net), passar as-is ao bot
    let to = phone.includes('@') ? phone : (() => {
      let n = phone.replace(/\D/g, '')
      if (n.startsWith('0')) n = n.slice(1)
      if (!n.startsWith('55') && n.length >= 10) n = `55${n}`
      return n
    })()

    const botUrl = resolveEvolutionBaseUrl(tenant.whatsappWebhookUrl)
    const evolutionBase = botUrl

    const delay = options?.delay !== undefined ? options.delay : pickOutboundPreSendDelayMs()
    if (delay > 0) {
      await sendTypingIndicator(botUrl, clientId, apiKey, to, true, { plannedPauseMs: delay })
      await sleep(delay)
      await sendTypingIndicator(botUrl, clientId, apiKey, to, false)
    }

    const shouldSplit = options?.splitLongMessages !== false
    const messagesToSend = shouldSplit && message.length > 1000
      ? splitLongMessage(message, 1000)
      : [message]

    const maxAttempts =
      options?.retry === false ? 1 : Math.min(8, Math.max(1, options?.maxSendAttempts ?? 4))

    let lastResult: { success: boolean; error?: string } = { success: true }
    for (let i = 0; i < messagesToSend.length; i++) {
      if (i > 0) {
        const gap = pickOutboundMessageGapMs()
        await sendTypingIndicator(botUrl, clientId, apiKey, to, true, { plannedPauseMs: gap })
        await sleep(gap)
        await sendTypingIndicator(botUrl, clientId, apiKey, to, false)
      }

      const partText = messagesToSend[i]
      await registerIntegrationOutboundPending(tenantId, to, partText).catch(() => {})
      const attempt = await evolutionSendTextMessage({
        baseUrl: evolutionBase,
        instanceName: clientId,
        number: to,
        text: partText,
        idempotencyKey: options?.idempotencyKeyBase
          ? `${options.idempotencyKeyBase}:part:${i + 1}`
          : randomUUID(),
        maxAttempts,
      })
      if (!attempt.ok) {
        await revokeIntegrationOutboundPending(tenantId, to, partText).catch(() => {})
        lastResult = { success: false, error: attempt.error || `Erro ${attempt.status ?? ''}` }
        break
      }
      await persistOutboundIntegrationCopy(tenantId, phone, partText)
    }
    return lastResult
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : 'Erro ao enviar' }
  }
}

/**
 * Envia uma imagem (por URL) com legenda opcional via Evolution.
 * Usa as mesmas credenciais/validações de `sendWhatsAppMessage`.
 */
export async function sendWhatsAppImageMessage(
  tenantId: string,
  phone: string,
  imageUrl: string,
  caption?: string,
  options?: { bypassBotPause?: boolean; idempotencyKeyBase?: string }
): Promise<{ success: boolean; error?: string }> {
  try {
    if (!imageUrl?.trim()) return { success: false, error: 'Imagem inválida' }
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        whatsappEnabled: true,
        whatsappWebhookUrl: true,
        whatsappBotToken: true,
        whatsappClientId: true,
        whatsappBotActive: true,
      },
    })
    if (!tenant?.whatsappEnabled || !tenant.whatsappBotToken) {
      return { success: false, error: 'WhatsApp não habilitado' }
    }
    if (tenant.whatsappBotActive === false && !options?.bypassBotPause) {
      return { success: false, error: 'Bot pausado nas configurações de WhatsApp' }
    }
    const clientId = tenant.whatsappClientId || tenant.whatsappBotToken.split(':')[0]
    if (!clientId) return { success: false, error: 'Client ID não configurado' }

    const to = phone.includes('@')
      ? phone
      : (() => {
          let n = phone.replace(/\D/g, '')
          if (n.startsWith('0')) n = n.slice(1)
          if (!n.startsWith('55') && n.length >= 10) n = `55${n}`
          return n
        })()

    const botUrl = resolveEvolutionBaseUrl(tenant.whatsappWebhookUrl)
    const attempt = await evolutionSendMediaMessage({
      baseUrl: botUrl,
      instanceName: clientId,
      number: to,
      mediaUrl: imageUrl.trim(),
      caption: caption?.trim() || undefined,
      idempotencyKey: options?.idempotencyKeyBase
        ? `${options.idempotencyKeyBase}:image`
        : randomUUID(),
    })
    if (!attempt.ok) {
      return { success: false, error: attempt.error || 'Erro ao enviar imagem' }
    }
    if (caption?.trim()) {
      await persistOutboundIntegrationCopy(tenantId, phone, caption.trim()).catch(() => {})
    }
    return { success: true }
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : 'Erro ao enviar imagem' }
  }
}

/**
 * Envia uma sequência de mensagens com delays definidos entre cada uma (ex.: saudação → cardápio → opções).
 * Cada mensagem é enviada inteira, sem split. `delayBefore` em ms antes de enviar aquela mensagem;
 * valores maiores que zero são respeitados com piso de 3–5s (anti-ban), exceto quando o caller precisa de exatamente 0.
 */
export async function sendWhatsAppMessageSequence(
  tenantId: string,
  phone: string,
  steps: { text: string; delayBefore: number }[]
): Promise<{ success: boolean; error?: string }> {
  if (steps.length === 0) return { success: true }
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        whatsappEnabled: true,
        whatsappWebhookUrl: true,
        whatsappBotToken: true,
        whatsappClientId: true,
        whatsappBotActive: true,
      },
    })
    if (!tenant?.whatsappEnabled || !tenant.whatsappBotToken) {
      return { success: false, error: 'WhatsApp não habilitado' }
    }
    if (tenant.whatsappBotActive === false) {
      return { success: false, error: 'Bot pausado nas configurações de WhatsApp' }
    }
    const clientId = tenant.whatsappClientId || tenant.whatsappBotToken.split(':')[0]
    if (!clientId) return { success: false, error: 'Client ID não configurado' }
    const apiKey = tenant.whatsappBotToken.includes(':') ? tenant.whatsappBotToken.split(':')[1] : tenant.whatsappBotToken
    // Se vier ID completo (ex: xxx@lid ou xxx@s.whatsapp.net), passar as-is ao bot
    let to = phone.includes('@') ? phone : (() => {
      let n = phone.replace(/\D/g, '')
      if (n.startsWith('0')) n = n.slice(1)
      if (!n.startsWith('55') && n.length >= 10) n = `55${n}`
      return n
    })()

    const botUrl = resolveEvolutionBaseUrl(tenant.whatsappWebhookUrl)
    const maxAttempts = 4

    for (let i = 0; i < steps.length; i++) {
      const { text, delayBefore } = steps[i]
      if (delayBefore > 0) {
        const pacingMs = Math.max(delayBefore, pickOutboundMessageGapMs())
        await sendTypingIndicator(botUrl, clientId, apiKey, to, true, { plannedPauseMs: pacingMs })
        await sleep(pacingMs)
        await sendTypingIndicator(botUrl, clientId, apiKey, to, false)
      }
      await registerIntegrationOutboundPending(tenantId, to, text).catch(() => {})
      const attempt = await evolutionSendTextMessage({
        baseUrl: botUrl,
        instanceName: clientId,
        number: to,
        text,
        idempotencyKey: randomUUID(),
        maxAttempts,
      })
      if (!attempt.ok) {
        await revokeIntegrationOutboundPending(tenantId, to, text).catch(() => {})
        return { success: false, error: attempt.error || `Erro ${attempt.status ?? ''}` }
      }
      await persistOutboundIntegrationCopy(tenantId, phone, text)
    }
    return { success: true }
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : 'Erro ao enviar' }
  }
}

function getFirstName(fullName: string): string {
  return fullName.split(' ')[0] || fullName
}

function generateOrderStatusMessage(order: {
  orderNumber: string
  customerName: string
  status: OrderStatus
  tenantName: string
  estimatedTime?: number
  orderType?: string | null
  storePhone?: string | null
  loyaltyBenefitsBlock?: string
}): string {
  const firstName = getFirstName(order.customerName)
  const isPickup = order.orderType === 'PICKUP'

  if (order.status === 'CANCELLED') {
    return (
      `❌ *Pedido ${order.orderNumber} cancelado*\n\n` +
      `Olá, ${firstName}! 👋\n\n` +
      `Infelizmente seu pedido foi *cancelado*.\n\n` +
      `Se tiver dúvidas, entre em contato conosco. Estamos aqui para ajudar! 💙\n\n` +
      `Obrigado por escolher ${order.tenantName}! 🍽️`
    )
  }

  if (order.status === 'PREPARING') {
    let message =
      `👨‍🍳 *Pedido ${order.orderNumber} confirmado!*\n\n` +
      `Ótima notícia, ${firstName}! 🎉\n\n` +
      `Seu pedido foi confirmado e já está sendo preparado com carinho!\n\n`
    if (order.estimatedTime) {
      message += `⏰ Previsão: aproximadamente *${order.estimatedTime} minutos*\n\n`
    }
    if (order.loyaltyBenefitsBlock) {
      message += order.loyaltyBenefitsBlock
    }
    message += `Obrigado por escolher ${order.tenantName}! 🍽️`
    return message
  }

  if (order.status === 'READY' && isPickup) {
    let message =
      `📦 *Pedido ${order.orderNumber} pronto!*\n\n` +
      `${firstName}, seu pedido está pronto e aguardando retirada! 🎉\n\n` +
      `📍 Dirija-se à loja *${order.tenantName}* para retirar.\n\n`
    if (order.storePhone) {
      message += `📞 Contato: ${order.storePhone}\n\n`
    }
    message += `Obrigado por escolher ${order.tenantName}! 🍽️`
    return message
  }

  if (order.status === 'OUT_FOR_DELIVERY') {
    return (
      `🚚 *Pedido ${order.orderNumber} saiu para entrega!*\n\n` +
      `${firstName}, seu pedido está a caminho! 🏃‍♂️💨\n\n` +
      `O entregador já saiu e chega em breve no seu endereço.\n\n` +
      `Obrigado por escolher ${order.tenantName}! 🍽️`
    )
  }

  return ''
}

/**
 * Notifica mudança de status do pedido via WhatsApp (usa sendWhatsAppMessage).
 */
export async function notifyOrderStatusChanged(
  tenantId: string,
  order: {
    id: string
    orderNumber: string
    customerName: string
    customerPhone: string
    status: OrderStatus
    tenant: { name: string; phone?: string | null }
    deliveryZone?: { estimatedTime?: number } | null
    orderType?: string | null
  }
): Promise<boolean> {
  try {
    await rememberNotifiedOrderForPhone(tenantId, order.customerPhone, order.id)
    const loyaltyBenefitsBlock =
      order.status === OrderStatus.PREPARING
        ? formatLoyaltyBenefitsBlock(
            await getLoyaltyEarningsProjectionForOrder(order.id).catch(() => null)
          )
        : ''
    const message = generateOrderStatusMessage({
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      status: order.status,
      tenantName: order.tenant.name,
      estimatedTime: order.deliveryZone?.estimatedTime || undefined,
      orderType: order.orderType,
      storePhone: order.tenant.phone,
      loyaltyBenefitsBlock,
    })
    if (!message) return true
    const r = await sendWhatsAppMessage(tenantId, order.customerPhone, message, {
      orderId: order.id,
      orderNumber: order.orderNumber,
      splitLongMessages: true,
      bypassBotPause: true,
      idempotencyKeyBase: `status:${order.id}:${order.status}`,
    })
    return r.success
  } catch (e) {
    console.error('[notifyOrderStatusChanged] Erro:', e)
    return false
  }
}

/**
 * Gera mensagem de confirmação de pedido (com ou sem chave PIX para pagamento direto).
 */
export function generateOrderCreatedMessage(order: {
  orderNumber: string
  customerName: string
  total: number
  items: Array<{ name: string; quantity: number; unitPrice?: number; totalPrice?: number }>
  deliveryFee?: number | null
  estimatedTime?: number | null
  scheduledFor?: Date | string | null
  deliveryAddress?: string | null
  paymentMethod?: string | null
  cardCheckoutMode?: string | null
  tenantName: string
  directPixKey?: string | null
  paymentMode?: string | null
  /** MANUAL: false = não enviar chave no WhatsApp; avisar maquineta na entrega */
  manualPixSendKeyViaWhatsApp?: boolean | null
  status?: OrderStatus | null
}): string {
  const firstName = getFirstName(order.customerName)
  const deliveryFee = Math.max(0, Number(order.deliveryFee ?? 0))
  const normalizedItems = order.items.map((item) => {
    const quantity = Math.max(1, Number(item.quantity || 1))
    const unitPrice = Math.max(0, Number(item.unitPrice ?? 0))
    const persistedTotal = Math.max(0, Number(item.totalPrice ?? 0))
    // Em alguns pedidos antigos/legados o totalPrice pode chegar como unitário.
    // Garantimos aqui o total da linha usando a melhor informação disponível.
    const lineTotal = Math.max(persistedTotal, Math.round(unitPrice * quantity * 100) / 100)
    return { ...item, quantity, unitPrice, lineTotal }
  })
  const hasItemTotals = normalizedItems.some((item) => item.lineTotal > 0)
  const computedItemsSubtotal = hasItemTotals
    ? normalizedItems.reduce((sum, item) => sum + item.lineTotal, 0)
    : Math.max(0, Number(order.total) - deliveryFee)
  const itemsList = order.items
    .map((item, index) => {
      const normalized = normalizedItems[index]
      if (normalized && normalized.lineTotal > 0) {
        return `• ${normalized.quantity}x ${normalized.name} — ${formatCurrency(normalized.lineTotal)}`
      }
      return `• ${item.quantity}x ${item.name}`
    })
    .join('\n')
  const paymentLabels: Record<string, string> = {
    CASH: '💵 Dinheiro',
    CREDIT_CARD: '💳 Cartão de Crédito',
    DEBIT_CARD: '💳 Cartão de Débito',
    PIX: '📱 PIX',
    ONLINE: '🌐 Online',
  }
  let message = `🍽️ *Pedido Recebido!*\n\n`
  message += `Olá, ${firstName}! 👋\n\n`
  message += `Seu pedido foi recebido com sucesso!\n\n`
  message += `📦 *Pedido:* ${order.orderNumber}\n\n`
  if (order.scheduledFor) {
    message += `🗓️ *Agendado para:* ${formatDateTime(new Date(order.scheduledFor))}\n\n`
  }
  message += `🍔 *ITENS*\n`
  message += `${itemsList}\n\n`
  message += `🚚 *ENTREGA*\n`
  if (deliveryFee > 0) {
    message += `• Taxa de entrega: ${formatCurrency(deliveryFee)}\n`
  } else {
    message += `• Taxa de entrega: ${formatCurrency(0)}\n`
  }
  if (order.estimatedTime && Number(order.estimatedTime) > 0) {
    message += `• Tempo estimado: aproximadamente ${Math.round(Number(order.estimatedTime))} minutos\n`
  }
  message += `\n`
  message += `💰 *TOTAL*\n`
  message += `• Subtotal dos itens: ${formatCurrency(computedItemsSubtotal)}\n`
  message += `• Total do pedido: ${formatCurrency(order.total)}\n\n`
  if (order.deliveryAddress) {
    message += `📍 *Endereço:*\n${order.deliveryAddress}\n\n`
  }
  const isManualMode = String(order.paymentMode || '').toUpperCase() === 'MANUAL'
  const sendManualPixKeyOnWhatsApp = order.manualPixSendKeyViaWhatsApp !== false
  const isManualPix = order.paymentMethod === 'PIX' && isManualMode

  if (order.paymentMethod) {
    message += `💳 *Pagamento:* ${paymentLabels[order.paymentMethod] || order.paymentMethod}\n\n`
  }
  // PIX direto manual — maquineta na entrega (sem chave no WhatsApp)
  if (isManualPix && !sendManualPixKeyOnWhatsApp) {
    message +=
      `💳 *Pagamento na entrega:* o entregador levará a *maquineta* (cartão débito ou crédito). ` +
      `Não enviamos chave PIX por aqui — o valor será cobrado na hora da entrega.\n\n`
  } else if (order.paymentMethod === 'PIX' && order.directPixKey && (!isManualPix || sendManualPixKeyOnWhatsApp)) {
    const copyUrl = `${URLS.MENU}/copiar-pix?k=${encodeURIComponent(order.directPixKey)}`
    message += `📱 *Para pagar via PIX:*\n`
    message += `Chave: *${order.directPixKey}*\n`
    message += `📋 *Toque para copiar:* ${copyUrl}\n\n`
    message += `Após realizar o pagamento, *envie o comprovante aqui* (imagem ou foto da tela de confirmação).\n\n`
  } else if (order.paymentMethod === 'PIX' && !order.directPixKey) {
    if (isManualPix && sendManualPixKeyOnWhatsApp) {
      message +=
        `📱 A loja ainda não cadastrou a chave PIX para envio automático. ` +
        `Responda aqui se precisar de ajuda — em instantes a equipe envia os dados.\n\n`
    } else {
      message += `📱 Em seguida você receberá *outra mensagem* com o código PIX copia e cola.\n\n`
    }
  }
  const isPreparingNow = order.status === 'PREPARING' || order.status === 'CONFIRMED'
  const awaitingStoreAcceptance =
    order.paymentMethod === 'CASH' ||
    isManualPix ||
    ((order.paymentMethod === 'CREDIT_CARD' || order.paymentMethod === 'DEBIT_CARD') &&
      order.cardCheckoutMode !== 'online')

  if (isPreparingNow) {
    message += `👨‍🍳 Seu pedido já entrou em produção.\n\n`
  } else if (awaitingStoreAcceptance) {
    message += `📌 Seu pedido está *em análise* aguardando a loja aceitar.\n\n`
    if (order.paymentMethod === 'CASH') {
      message += `💵 Pagamento em *dinheiro* na entrega ou retirada.\n\n`
    } else if (isManualPix && !sendManualPixKeyOnWhatsApp) {
      message += `💳 Pagamento com *maquineta* na entrega ou na retirada.\n\n`
    } else if (isManualPix && sendManualPixKeyOnWhatsApp) {
      message += `📱 Quando a loja conferir seu PIX (comprovante), ela aceita o pedido por aqui.\n\n`
    } else {
      message += `💳 Pagamento com *cartão* na entrega ou retirada.\n\n`
    }
    message += `Quando a loja aceitar, você receberá uma mensagem avisando que o pedido *entrou em produção*.\n\n`
  } else {
    message += `📌 Status atual: *Pedido Recebido*.\n\n`
    message += `Assim que o pagamento for confirmado, você receberá uma nova mensagem: *Pagamento confirmado, seu pedido está em produção*.\n\n`
  }
  message += `Você receberá atualizações sobre o status.`
  return message
}

/**
 * Gera mensagem de pagamento confirmado.
 */
export function generatePaymentReceivedMessage(order: {
  orderNumber: string
  customerName: string
  total: number
  paymentMethod: string
  tenantName: string
  loyaltyProjection?: {
    projectedCashback: number
    cashbackEligible: boolean
    projectedStamp: boolean
    loyaltyProgressAfter: number
    loyaltyRequired: number
    loyaltyRemainingAfter: number
    loyaltyReward: string
    willUnlockReward: boolean
    hasRewardAvailableNow: boolean
  } | null
}): string {
  const paymentLabels: Record<string, string> = {
    CASH: '💵 Dinheiro',
    CREDIT_CARD: '💳 Cartão de Crédito',
    DEBIT_CARD: '💳 Cartão de Débito',
    PIX: '📱 PIX',
    ONLINE: '🌐 Online',
  }
  const firstName = getFirstName(order.customerName)
  let message = `💳 *Pagamento confirmado!*\n\n`
  message += `Olá, ${firstName}! 👋\n\n`
  message += `O pagamento do pedido *${order.orderNumber}* foi confirmado. ✅\n\n`
  message += `💰 *Valor:* ${formatCurrency(order.total)}\n`
  message += `💳 *Forma:* ${paymentLabels[order.paymentMethod] || order.paymentMethod}\n\n`
  message += `Seu pedido *está em produção* 👨‍🍳\n\n`

  const benefitsBlock = formatLoyaltyBenefitsBlock(
    order.loyaltyProjection
      ? {
          cashbackEnabled: false,
          projectedCashback: order.loyaltyProjection.projectedCashback,
          cashbackEligible: order.loyaltyProjection.cashbackEligible,
          currentCashbackBalance: 0,
          loyaltyEnabled: true,
          projectedStamp: order.loyaltyProjection.projectedStamp,
          loyaltyRequired: order.loyaltyProjection.loyaltyRequired,
          loyaltyProgressBefore: 0,
          loyaltyProgressAfter: order.loyaltyProjection.loyaltyProgressAfter,
          loyaltyRemainingAfter: order.loyaltyProjection.loyaltyRemainingAfter,
          loyaltyReward: order.loyaltyProjection.loyaltyReward,
          willUnlockReward: order.loyaltyProjection.willUnlockReward,
          hasRewardAvailableNow: order.loyaltyProjection.hasRewardAvailableNow,
        }
      : null
  )
  if (benefitsBlock) message += benefitsBlock

  message += `Obrigado por escolher ${order.tenantName}! 🍽️`
  return message
}

/**
 * Segunda mensagem após "Pedido recebido": somente o código PIX copia e cola (fácil de copiar no WhatsApp).
 */
export async function notifyMercadoPagoPixCopyCode(
  tenantId: string,
  order: {
    customerPhone: string
    pixCode: string
  }
): Promise<void> {
  const message = order.pixCode.trim()
  await sendWhatsAppMessage(tenantId, order.customerPhone, message, {
    splitLongMessages: true,
    bypassBotPause: true,
  })
}

/**
 * Notifica novo pedido via WhatsApp (inclui chave PIX se for pagamento direto do lojista).
 */
export async function notifyOrderCreated(
  tenantId: string,
  order: {
    id: string
    orderNumber: string
    customerName: string
    customerPhone: string
    total: number
    deliveryFee?: number | null
    estimatedTime?: number | null
    scheduledFor?: Date | string | null
    items: Array<{ product: { name: string }; quantity: number; unitPrice?: number; totalPrice?: number }>
    deliveryAddress?: string | null
    paymentMethod?: string | null
    cardCheckoutMode?: string | null
    tenant: { name: string; directPixKey?: string | null; paymentMode?: string | null; manualPixSendKeyViaWhatsApp?: boolean | null }
    status?: OrderStatus | null
  }
): Promise<boolean> {
  try {
    const message = generateOrderCreatedMessage({
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      total: order.total,
      deliveryFee: order.deliveryFee,
      estimatedTime: order.estimatedTime,
      scheduledFor: order.scheduledFor,
      items: order.items.map((i) => ({
        name: i.product.name,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        totalPrice: i.totalPrice,
      })),
      deliveryAddress: order.deliveryAddress,
      paymentMethod: order.paymentMethod,
      cardCheckoutMode: order.cardCheckoutMode,
      tenantName: order.tenant.name,
      directPixKey: order.tenant.directPixKey,
      paymentMode: order.tenant.paymentMode,
      manualPixSendKeyViaWhatsApp: order.tenant.manualPixSendKeyViaWhatsApp,
      status: order.status,
    })
    await rememberNotifiedOrderForPhone(tenantId, order.customerPhone, order.id)
    const r = await sendWhatsAppMessage(tenantId, order.customerPhone, message, {
      orderId: order.id,
      orderNumber: order.orderNumber,
      splitLongMessages: true,
      bypassBotPause: true,
    })
    return r.success
  } catch (e) {
    console.error('[notifyOrderCreated] Erro:', e)
    return false
  }
}

const WHATSAPP_PAYMENT_CONFIRMED_MARKER = '[WHATSAPP_PAYMENT_CONFIRMED]'

export type NotifyPaymentReceivedOrderPayload = {
  id: string
  orderNumber: string
  customerName: string
  customerPhone: string
  total: number
  paymentMethod: string
  tenant: { name: string }
  loyaltyProjection?: {
    projectedCashback: number
    cashbackEligible: boolean
    projectedStamp: boolean
    loyaltyProgressAfter: number
    loyaltyRequired: number
    loyaltyRemainingAfter: number
    loyaltyReward: string
    willUnlockReward: boolean
    hasRewardAvailableNow: boolean
  } | null
}

/** Claim atômico: só um processo (webhook, reconciliação, etc.) envia a mensagem de pagamento confirmado. */
async function claimPaymentConfirmedWhatsAppSlot(orderId: string): Promise<boolean> {
  const pattern = `%${WHATSAPP_PAYMENT_CONFIRMED_MARKER}%`
  const result = await prisma.$executeRaw`
    UPDATE orders
    SET "internalNotes" = concat(
      coalesce("internalNotes", ''),
      CASE WHEN coalesce(trim(coalesce("internalNotes", '')), '') = '' THEN '' ELSE E'\n' END,
      ${WHATSAPP_PAYMENT_CONFIRMED_MARKER}
    )
    WHERE id = ${orderId}
    AND "paymentStatus" = 'paid'
    AND coalesce("internalNotes", '') NOT LIKE ${pattern}
  `
  return Number(result) === 1
}

async function removePaymentConfirmedMarker(orderId: string): Promise<void> {
  const o = await prisma.order.findUnique({
    where: { id: orderId },
    select: { internalNotes: true },
  })
  if (!o) return
  const lines = (o.internalNotes ?? '')
    .split('\n')
    .filter((l) => !l.trim().includes(WHATSAPP_PAYMENT_CONFIRMED_MARKER))
  const next = lines.join('\n').trim() || null
  await prisma.order.update({ where: { id: orderId }, data: { internalNotes: next } })
}

/**
 * Notifica pagamento confirmado via WhatsApp.
 * @returns true se a mensagem foi enviada com sucesso (API do bot ok).
 */
export async function notifyPaymentReceived(
  tenantId: string,
  order: NotifyPaymentReceivedOrderPayload
): Promise<boolean> {
  try {
    const message = generatePaymentReceivedMessage({
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      total: order.total,
      paymentMethod: order.paymentMethod,
      tenantName: order.tenant.name,
      loyaltyProjection: order.loyaltyProjection,
    })
    await rememberNotifiedOrderForPhone(tenantId, order.customerPhone, order.id)
    const r = await sendWhatsAppMessage(tenantId, order.customerPhone, message, {
      orderId: order.id,
      orderNumber: order.orderNumber,
      splitLongMessages: true,
      bypassBotPause: true,
      idempotencyKeyBase: `payment-confirmed:${order.id}`,
    })
    return r.success
  } catch (e) {
    console.error('[notifyPaymentReceived] Erro:', e)
    return false
  }
}

/**
 * Garante no máximo uma mensagem de “pagamento confirmado” por pedido.
 * Se o envio falhar, remove o marcador para permitir nova tentativa (ex.: próximo cron).
 */
export async function notifyPaymentReceivedOnce(
  tenantId: string,
  order: NotifyPaymentReceivedOrderPayload
): Promise<void> {
  if (order.paymentMethod === 'CASH') return
  const claimed = await claimPaymentConfirmedWhatsAppSlot(order.id)
  if (!claimed) return
  const ok = await notifyPaymentReceived(tenantId, order)
  if (!ok) {
    await removePaymentConfirmedMarker(order.id)
  }
}

const WHATSAPP_CASH_PREPARING_MARKER = '[WHATSAPP_CASH_PREPARING_NOTIFIED]'
const WHATSAPP_STORE_ACCEPTED_PREPARING_MARKER = '[WHATSAPP_STORE_ACCEPTED_PREPARING]'

async function claimCashPreparingWhatsAppSlot(orderId: string): Promise<boolean> {
  const pattern = `%${WHATSAPP_STORE_ACCEPTED_PREPARING_MARKER}%`
  const result = await prisma.$executeRaw`
    UPDATE orders
    SET "internalNotes" = concat(
      coalesce("internalNotes", ''),
      CASE WHEN coalesce(trim(coalesce("internalNotes", '')), '') = '' THEN '' ELSE E'\n' END,
      ${WHATSAPP_STORE_ACCEPTED_PREPARING_MARKER}
    )
    WHERE id = ${orderId}
    AND "status" = 'PREPARING'
    AND (
      "paymentMethod" = 'CASH'
      OR (
        "paymentMethod" IN ('CREDIT_CARD', 'DEBIT_CARD')
        AND coalesce("cardCheckoutMode", '') <> 'online'
      )
    )
    AND coalesce("internalNotes", '') NOT LIKE ${pattern}
  `
  return Number(result) === 1
}

async function removeCashPreparingMarker(orderId: string): Promise<void> {
  const o = await prisma.order.findUnique({
    where: { id: orderId },
    select: { internalNotes: true },
  })
  if (!o) return
  const lines = (o.internalNotes ?? '')
    .split('\n')
    .filter(
      (l) =>
        !l.trim().includes(WHATSAPP_STORE_ACCEPTED_PREPARING_MARKER) &&
        !l.trim().includes(WHATSAPP_CASH_PREPARING_MARKER)
    )
  const next = lines.join('\n').trim() || null
  await prisma.order.update({ where: { id: orderId }, data: { internalNotes: next } })
}

export function generateCashOrderInProductionMessage(order: {
  orderNumber: string
  customerName: string
  tenantName: string
  paymentMethod: string
  cardCheckoutMode?: string | null
}): string {
  const firstName = getFirstName(order.customerName)
  const payLine =
    order.paymentMethod === 'CASH'
      ? `💵 *Pagamento em dinheiro* na entrega ou retirada.`
      : `💳 *Pagamento com cartão* na entrega ou retirada.`
  return (
    `👨‍🍳 *Pedido em produção!*\n\n` +
    `Olá, ${firstName}! 👋\n\n` +
    `A loja *aceitou* seu pedido *${order.orderNumber}* e ele já está sendo preparado.\n\n` +
    `${payLine}\n\n` +
    `Obrigado por escolher ${order.tenantName}! 🍽️`
  )
}

/**
 * Aviso único quando o lojista aceita pedido em dinheiro (vai para produção).
 * Não usa o texto de “pagamento confirmado” (não há cobrança online).
 */
export async function notifyCashOrderAcceptedToProductionOnce(
  tenantId: string,
  order: {
    id: string
    orderNumber: string
    customerName: string
    customerPhone: string
    tenant: { name: string }
    paymentMethod: string
    cardCheckoutMode?: string | null
  }
): Promise<void> {
  const claimed = await claimCashPreparingWhatsAppSlot(order.id)
  if (!claimed) return
  try {
    const message = generateCashOrderInProductionMessage({
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      tenantName: order.tenant.name,
      paymentMethod: order.paymentMethod,
      cardCheckoutMode: order.cardCheckoutMode,
    })
    const r = await sendWhatsAppMessage(tenantId, order.customerPhone, message, {
      orderId: order.id,
      orderNumber: order.orderNumber,
      splitLongMessages: true,
      bypassBotPause: true,
      idempotencyKeyBase: `cash-preparing:${order.id}`,
    })
    if (!r.success) await removeCashPreparingMarker(order.id)
  } catch (e) {
    console.error('[notifyCashOrderAcceptedToProductionOnce] Erro:', e)
    await removeCashPreparingMarker(order.id)
  }
}

const WHATSAPP_LOYALTY_DELIVERED_MARKER = '[WHATSAPP_LOYALTY_DELIVERED]'

async function claimLoyaltyDeliveredWhatsAppSlot(orderId: string): Promise<boolean> {
  const pattern = `%${WHATSAPP_LOYALTY_DELIVERED_MARKER}%`
  const result = await prisma.$executeRaw`
    UPDATE orders
    SET "internalNotes" = concat(
      coalesce("internalNotes", ''),
      CASE WHEN coalesce(trim(coalesce("internalNotes", '')), '') = '' THEN '' ELSE E'\n' END,
      ${WHATSAPP_LOYALTY_DELIVERED_MARKER}
    )
    WHERE id = ${orderId}
    AND "status" = 'DELIVERED'
    AND coalesce("internalNotes", '') NOT LIKE ${pattern}
  `
  return Number(result) === 1
}

async function removeLoyaltyDeliveredMarker(orderId: string): Promise<void> {
  const o = await prisma.order.findUnique({
    where: { id: orderId },
    select: { internalNotes: true },
  })
  if (!o) return
  const lines = (o.internalNotes ?? '')
    .split('\n')
    .filter((l) => !l.trim().includes(WHATSAPP_LOYALTY_DELIVERED_MARKER))
  const next = lines.join('\n').trim() || null
  await prisma.order.update({ where: { id: orderId }, data: { internalNotes: next } })
}

export function generateLoyaltyDeliveredMessage(input: {
  orderNumber: string
  customerName: string
  tenantName: string
  cashbackCredited: number
  cashbackBalance: number
  stampCredited: boolean
  loyaltyProgress: number
  loyaltyRequired: number
  loyaltyRemaining: number
  loyaltyReward: string
  rewardUnlocked: boolean
  hadRewardBefore: boolean
}): string {
  const firstName = getFirstName(input.customerName)
  let message = `✅ *Pedido entregue!*\n\n`
  message += `Olá, ${firstName}! O pedido *${input.orderNumber}* foi concluído.\n\n`

  const hasLoyaltyInfo =
    input.cashbackCredited > 0 ||
    input.stampCredited ||
    input.hadRewardBefore ||
    input.rewardUnlocked

  if (hasLoyaltyInfo) {
    message += `🎁 *Atualização dos seus benefícios:*\n`
    if (input.cashbackCredited > 0) {
      message += `• Cashback ganho: *${formatCurrency(input.cashbackCredited)}*\n`
      message += `• Saldo total: *${formatCurrency(input.cashbackBalance)}*\n`
    }
    if (input.stampCredited) {
      if (input.rewardUnlocked) {
        message += `• Cartão completo! Recompensa liberada: *${input.loyaltyReward}* 🎉\n`
        message += `  Resgate em *Promos* no cardápio ou no próximo pedido.\n`
      } else {
        message += `• +1 carimbo — agora ${input.loyaltyProgress}/${input.loyaltyRequired}\n`
        message += `  Faltam *${input.loyaltyRemaining}* pedido(s) para: ${input.loyaltyReward}\n`
      }
    } else if (input.hadRewardBefore) {
      message += `• Você ainda tem recompensa disponível: *${input.loyaltyReward}*\n`
    }
    message += `\n`
  }

  message += `Obrigado por escolher ${input.tenantName}! 🍽️`
  return message
}

export async function notifyLoyaltyEarnedAfterDeliveryOnce(
  tenantId: string,
  orderId: string,
  details: {
    cashbackCredited: number
    stampCredited: boolean
    hadRewardBefore: boolean
  }
): Promise<void> {
  if (!details.cashbackCredited && !details.stampCredited && !details.hadRewardBefore) return

  const claimed = await claimLoyaltyDeliveredWhatsAppSlot(orderId)
  if (!claimed) return

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      orderNumber: true,
      customerName: true,
      customerPhone: true,
      tenant: { select: { name: true, whatsappEnabled: true } },
    },
  })
  if (!order?.customerPhone?.trim() || !order.tenant.whatsappEnabled) {
    await removeLoyaltyDeliveredMarker(orderId)
    return
  }

  const { getCustomerLoyaltyWallet } = await import('@/lib/menu/customer-loyalty-wallet')
  const wallet = await getCustomerLoyaltyWallet(tenantId, order.customerPhone)
  if (!wallet) {
    await removeLoyaltyDeliveredMarker(orderId)
    return
  }

  const rewardUnlocked =
    details.stampCredited &&
    wallet.loyaltyCard.hasRewardAvailable &&
    !details.hadRewardBefore

  const message = generateLoyaltyDeliveredMessage({
    orderNumber: order.orderNumber,
    customerName: order.customerName ?? '',
    tenantName: order.tenant.name,
    cashbackCredited: details.cashbackCredited,
    cashbackBalance: wallet.cashback.balance,
    stampCredited: details.stampCredited,
    loyaltyProgress: wallet.loyaltyCard.progressInCurrentCycle,
    loyaltyRequired: wallet.loyaltyCard.requiredOrders,
    loyaltyRemaining: wallet.loyaltyCard.remainingOrders,
    loyaltyReward: wallet.loyaltyCard.reward,
    rewardUnlocked,
    hadRewardBefore: details.hadRewardBefore,
  })

  try {
    const r = await sendWhatsAppMessage(tenantId, order.customerPhone, message, {
      orderId: order.id,
      orderNumber: order.orderNumber,
      splitLongMessages: true,
      bypassBotPause: true,
      idempotencyKeyBase: `loyalty-delivered:${order.id}`,
    })
    if (!r.success) await removeLoyaltyDeliveredMarker(orderId)
  } catch (e) {
    console.error('[notifyLoyaltyEarnedAfterDeliveryOnce] Erro:', e)
    await removeLoyaltyDeliveredMarker(orderId)
  }
}
