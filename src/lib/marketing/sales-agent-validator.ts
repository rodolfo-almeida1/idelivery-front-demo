/**
 * Validador de respostas do agente comercial (guardrails + estilo WhatsApp).
 */
import {
  tierChargeBrl,
  tierMonthlyReferenceBrl,
  type PublicBillingCycle,
} from '@/lib/constants/subscription-pricing'
import type { SubscriptionTier } from '@prisma/client'
import {
  clampWhatsAppSalesReply,
  leadFirstName,
  polishSalesOutboundText,
  stripRepeatedLeadName,
} from '@/lib/marketing/sales-agent-copy'
import type { SalesAgentTurnReply } from '@/lib/marketing/sales-agent-executor'

const TIERS: SubscriptionTier[] = ['STARTER', 'GROWTH', 'MASTER']
const CYCLES: PublicBillingCycle[] = ['monthly', 'quarterly', 'annual']

function priceTokenVariants(value: number): string[] {
  const fixed2 = value.toFixed(2)
  const brComma = fixed2.replace('.', ',')
  const rounded = String(Math.round(value))
  const oneDecimal = value.toFixed(1)
  const oneDecimalBr = oneDecimal.replace('.', ',')
  return [fixed2, brComma, rounded, oneDecimal, oneDecimalBr, String(value)]
}

function buildAllowedPriceTokens(): Set<string> {
  const tokens = new Set<string>()
  for (const tier of TIERS) {
    tokens.add(normalizePriceToken(String(tierMonthlyReferenceBrl(tier))))
    for (const variant of priceTokenVariants(tierMonthlyReferenceBrl(tier))) {
      tokens.add(normalizePriceToken(variant))
    }
    for (const cycle of CYCLES) {
      const charge = tierChargeBrl(tier, cycle)
      for (const variant of priceTokenVariants(charge)) {
        tokens.add(normalizePriceToken(variant))
      }
      if (cycle !== 'monthly') {
        const months = cycle === 'quarterly' ? 3 : 12
        const perMonth = Math.round((charge / months) * 100) / 100
        for (const variant of priceTokenVariants(perMonth)) {
          tokens.add(normalizePriceToken(variant))
        }
      }
    }
  }
  return tokens
}

const ALLOWED_PRICE_TOKENS = buildAllowedPriceTokens()

const BULLET_LINE_REGEX = /^[\s]*[•\-*]\s+/gm

function normalizePriceToken(raw: string): string {
  return raw.replace(/\s/g, '').replace(/\.(?=\d{3}\b)/g, '').toLowerCase()
}

function replyContainsForbiddenPricing(text: string): boolean {
  const re = /R\$\s*([\d.,]+)/gi
  let match: RegExpExecArray | null
  while ((match = re.exec(text)) !== null) {
    const token = normalizePriceToken(match[1] || '')
    if (token && !ALLOWED_PRICE_TOKENS.has(token)) return true
  }
  return false
}

function countBulletLines(text: string): number {
  return (text.match(BULLET_LINE_REGEX) || []).length
}

function trimExcessiveBullets(text: string, maxBullets = 3): string {
  const lines = text.split('\n')
  let bullets = 0
  const out: string[] = []
  for (const line of lines) {
    if (/^[\s]*[•\-*]\s+/.test(line)) {
      bullets += 1
      if (bullets > maxBullets) continue
    }
    out.push(line)
  }
  return out.join('\n').trim()
}

function ensureOfficialPricingFallback(_text: string): string {
  const starter = tierChargeBrl('STARTER', 'monthly').toFixed(2).replace('.', ',')
  const growth = tierChargeBrl('GROWTH', 'monthly').toFixed(2).replace('.', ',')
  return (
    `Boa pergunta! 🙂\n\n` +
    `*7 dias grátis* no Crescimento. Depois: pacotes a partir de *R$ ${starter}/mês* (Básico) ou *R$ ${growth}/mês* (Crescimento) — fixo, sem taxa por pedido. Trimestral −10%, anual −20%.\n\n` +
    `Quer o link do teste?`
  )
}

export type SalesValidationResult = {
  reply: SalesAgentTurnReply
  usedFallback: boolean
  issues: string[]
}

export function validateSalesAgentReply(input: {
  reply: SalesAgentTurnReply
  leadName: string
  nameAlreadyUsed: boolean
  fallbackText: string
  maxChars?: number
}): SalesValidationResult {
  const issues: string[] = []
  let text = String(input.reply.text || '').trim()
  let usedFallback = false

  if (!text) {
    text = input.fallbackText
    usedFallback = true
    issues.push('empty')
  }

  if (replyContainsForbiddenPricing(text)) {
    text = ensureOfficialPricingFallback(text)
    issues.push('forbidden_price')
  }

  const bullets = countBulletLines(text)
  if (bullets > 4) {
    text = trimExcessiveBullets(text, 3)
    issues.push('too_many_bullets')
  }

  const questions = (text.match(/\?/g) || []).length
  if (questions > 2) {
    const parts = text.split('?')
    text = `${parts.slice(0, 2).join('?')}?`.replace(/\?\?+/g, '?')
    issues.push('too_many_questions')
  }

  const max = input.maxChars ?? (input.reply.intent === 'OBJECTION_PRICE' ? 520 : 420)
  text = clampWhatsAppSalesReply(text, max)

  const first = leadFirstName(input.leadName)
  if (input.nameAlreadyUsed || input.reply.markNameUsed === false) {
    text = stripRepeatedLeadName(text, first)
  }

  text = polishSalesOutboundText(text, input.leadName, input.nameAlreadyUsed || !input.reply.markNameUsed)

  if (!text) {
    text = input.fallbackText
    usedFallback = true
  }

  return {
    reply: { ...input.reply, text },
    usedFallback,
    issues,
  }
}
