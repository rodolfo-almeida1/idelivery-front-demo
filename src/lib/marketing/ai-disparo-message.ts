import { chatCompletion } from '@/lib/ai/openai'
import type { SmartCampaignKey } from '@/lib/marketing/disparos-types'
import { SMART_CAMPAIGN_LABELS } from '@/lib/marketing/disparos-types'

export type DisparoMessageContext = {
  tenantId: string
  storeName: string
  businessType?: string | null
  campaignKey: SmartCampaignKey | 'scheduled'
  customerName?: string | null
  couponCode?: string | null
  discountLabel?: string | null
  menuUrl: string
  topProducts?: string[]
}

const CAMPAIGN_GOALS: Record<SmartCampaignKey | 'scheduled', string> = {
  newCustomers:
    'Cliente novo que conheceu o restaurante mas ainda não finalizou pedido. Tom acolhedor, sem pressão.',
  frequency:
    'Cliente que já pediu antes e está sumido há algumas semanas. Incentivar retorno com benefício claro.',
  recovery:
    'Cliente inativo há meses. Mensagem de saudade e oferta especial para voltar.',
  scheduled: 'Campanha sazonal ou promocional definida pelo lojista.',
}

export async function generateDisparoWhatsAppMessage(
  ctx: DisparoMessageContext
): Promise<string> {
  const goal = CAMPAIGN_GOALS[ctx.campaignKey]
  const campaignLabel =
    ctx.campaignKey === 'scheduled' ? 'Disparo programado' : SMART_CAMPAIGN_LABELS[ctx.campaignKey]

  const system = `Você escreve mensagens curtas de WhatsApp para restaurantes/delivery no Brasil.
Regras OBRIGATÓRIAS:
- Máximo 450 caracteres
- Tom humano, 1-2 emojis no máximo
- Não prometa o impossível
- Não use CAPS LOCK excessivo
- Inclua o link do cardápio no final
- Se houver cupom, mencione o código claramente
- Não invente produtos que não foram listados
- Evite palavras spam: GRÁTIS GRÁTIS, URGENTE, CLIQUE AGORA
Retorne APENAS o texto da mensagem, sem aspas nem markdown.`

  const user = `Loja: ${ctx.storeName}
Tipo: ${ctx.businessType || 'restaurante'}
Campanha: ${campaignLabel}
Objetivo: ${goal}
${ctx.customerName ? `Nome do cliente (se couber): ${ctx.customerName}` : ''}
${ctx.couponCode ? `Cupom: ${ctx.couponCode}${ctx.discountLabel ? ` (${ctx.discountLabel})` : ''}` : 'Sem cupom neste disparo'}
Link cardápio: ${ctx.menuUrl}
${ctx.topProducts?.length ? `Produtos para citar (opcional): ${ctx.topProducts.slice(0, 3).join(', ')}` : ''}

Escreva UMA mensagem personalizada.`

  try {
    const text = await chatCompletion({
      tenantId: ctx.tenantId,
      usageFeature: 'marketing_disparo',
      model: 'gpt-4o-mini',
      temperature: 0.75,
      maxTokens: 280,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    })
    const trimmed = text.trim().replace(/^["']|["']$/g, '')
    if (trimmed.length >= 40) return trimmed
  } catch (e) {
    console.error('[generateDisparoWhatsAppMessage]', e)
  }

  return fallbackDisparoMessage(ctx)
}

export function fallbackDisparoMessage(ctx: DisparoMessageContext): string {
  const name = ctx.customerName ? `, ${ctx.customerName.split(' ')[0]}` : ''
  const cupom =
    ctx.couponCode && ctx.discountLabel
      ? ` Use o cupom *${ctx.couponCode}* (${ctx.discountLabel}).`
      : ctx.couponCode
        ? ` Use o cupom *${ctx.couponCode}*.`
        : ''
  const intros: Record<SmartCampaignKey | 'scheduled', string> = {
    newCustomers: `Oi${name}! Que bom te ver por aqui na *${ctx.storeName}* 😊`,
    frequency: `Oi${name}! Sentimos sua falta na *${ctx.storeName}* 🍽️`,
    recovery: `Oi${name}! Faz tempo que você não pede com a gente na *${ctx.storeName}* 💙`,
    scheduled: `Oi${name}! Temos uma novidade na *${ctx.storeName}* para você ✨`,
  }
  return `${intros[ctx.campaignKey]}${cupom}\n\nPeça pelo cardápio: ${ctx.menuUrl}`
}

export function personalizeTemplate(
  template: string,
  vars: { customerName?: string | null; storeName: string; couponCode?: string | null; menuUrl: string }
): string {
  const firstName = vars.customerName?.trim().split(/\s+/)[0] || ''
  return template
    .replace(/\{nome\}/gi, firstName || 'tudo bem')
    .replace(/\{loja\}/gi, vars.storeName)
    .replace(/\{cupom\}/gi, vars.couponCode || '')
    .replace(/\{cardapio\}/gi, vars.menuUrl)
}
