/**
 * Base de conhecimento e respostas do agente comercial WhatsApp (vendas iDelivery).
 * Não usar no agente dos tenants/lojas.
 */
import { normalizeInboundText } from '@/lib/marketing/sales-agent-policy'
import {
  looksLikeDeliveryPerKmQuestion,
  looksLikeLogisticsMisconception,
} from '@/lib/marketing/sales-agent-copy'
import { formatPriceBrl, tierChargeBrl } from '@/lib/constants/subscription-pricing'

export type CommercialQuestionTopic =
  | 'price_after_trial'
  | 'price_general'
  | 'price_billing_cycles'
  | 'features_ai_whatsapp'
  | 'features_payments'
  | 'features_promos_cashback'
  | 'features_order_status'
  | 'features_catalog_orders'
  | 'features_kitchen_pdv'
  | 'features_overview'
  | 'product_clarification_logistics'
  | 'delivery_per_km_fee'
  | 'trial_how_it_works'
  | 'comparison_competitor'

const PRICE_AFTER_TRIAL_REGEX =
  /\b(quanto custa|quanto é|quanto fica|qual (o |é o )?(valor|preço|preco|custo)|custa depois|depois dos 7|depois do teste|após os 7|apos os 7|após o teste|apos o teste|mensalidade|plano mensal|quanto pago|quanto vou pagar|tem mensalidade)\b/i

const PRICE_GENERAL_REGEX =
  /\b(preço|preco|valor|caro|barato|taxa|comissão|comissao|plano|planos|investimento|cobrança|cobranca)\b/i

const PRICE_BILLING_CYCLES_REGEX =
  /\b(trimestral|trimestre|anual|semestral|plano(s)?\s+(trimestral|anual)|valores?\s+(dos?\s+)?planos?)\b/i

const AI_WHATSAPP_REGEX =
  /\b(rob[oô]|bot|ia|inteligência artificial|inteligencia artificial|agente|automação|automacao|whatsapp inteligente|atendimento automático|atendimento automatico|responde sozinho|chatgpt)\b/i

const PAYMENTS_REGEX =
  /\b(pix|cartão|cartao|pagamento online|pagar online|checkout|maquininha virtual)\b/i

const PROMOS_REGEX =
  /\b(cupom|cupons|promoção|promocao|promoções|cashback|fidelidade|desconto|indique)\b/i

const ORDER_STATUS_REGEX =
  /\b(status do pedido|acompanhar pedido|avisa(o|a) (o )?cliente|notifica|em produção|em producao|saiu para entrega|pronto para retirada|atualiza.*pedido)\b/i

const CATALOG_REGEX =
  /\b(cardápio|cardapio|menu digital|foto(s)? no cardápio|importar cardápio|pedido online|link do cardápio)\b/i

const KITCHEN_PDV_REGEX =
  /\b(cozinha|pdv|comanda|mesa|garçom|garcom|impressora|impressão térmica|balcão|balcao)\b/i

const TRIAL_HOW_REGEX =
  /\b(como (é|funciona) o teste|como testar|o que inclui|o que vem no teste|7 dias grátis|sete dias)\b/i

const COMPETITOR_REGEX =
  /\b(anota|ifood cardápio|instadelivery|saipos|goomer|yooga|delivery direto|cardápio web)\b/i

const QUESTION_SIGNAL_REGEX =
  /\?|\b(como|quanto|qual|quais|onde|quando|por que|porque|funciona|tem|posso|dá pra|da pra|explica|me fala|me diz|quero saber|gostaria de saber)\b/i

export function looksLikeCommercialQuestion(message: string): boolean {
  const text = normalizeInboundText(message)
  if (!text || text.length < 6) return false
  return Boolean(detectCommercialQuestionTopic(text))
}

export function detectCommercialQuestionTopic(message: string): CommercialQuestionTopic | null {
  const text = normalizeInboundText(message)
  if (!text || text.length < 4) return null

  if (looksLikeLogisticsMisconception(text)) return 'product_clarification_logistics'
  if (looksLikeDeliveryPerKmQuestion(text)) return 'delivery_per_km_fee'

  if (!QUESTION_SIGNAL_REGEX.test(text) && text.length < 12) return null

  if (PRICE_AFTER_TRIAL_REGEX.test(text)) return 'price_after_trial'
  if (
    PRICE_BILLING_CYCLES_REGEX.test(text) ||
    (/\b(plano|planos)\b/i.test(text) && /\b(trimestral|anual|valor|valores|quanto)\b/i.test(text))
  ) {
    return 'price_billing_cycles'
  }
  if (TRIAL_HOW_REGEX.test(text) && QUESTION_SIGNAL_REGEX.test(text)) return 'trial_how_it_works'
  if (AI_WHATSAPP_REGEX.test(text)) return 'features_ai_whatsapp'
  if (PAYMENTS_REGEX.test(text)) return 'features_payments'
  if (PROMOS_REGEX.test(text)) return 'features_promos_cashback'
  if (ORDER_STATUS_REGEX.test(text)) return 'features_order_status'
  if (KITCHEN_PDV_REGEX.test(text)) return 'features_kitchen_pdv'
  if (CATALOG_REGEX.test(text)) return 'features_catalog_orders'
  if (COMPETITOR_REGEX.test(text) && QUESTION_SIGNAL_REGEX.test(text)) return 'comparison_competitor'
  if (PRICE_GENERAL_REGEX.test(text)) return 'price_general'
  if (
    /\b(funcionalidade|recurso|benefício|beneficio|o que (tem|oferece)|o que vocês fazem|o que voces fazem|como ajuda)\b/i.test(
      text
    )
  ) {
    return 'features_overview'
  }

  if (
    QUESTION_SIGNAL_REGEX.test(text) &&
    text.length >= 10 &&
    !/\b(preço|preco|valor|plano|planos|mensalidade|custa|pago|investimento)\b/i.test(text)
  ) {
    return 'features_overview'
  }
  return null
}

function buildBillingCyclesMessage(_name: string): string {
  const growthQ = tierChargeBrl('GROWTH', 'quarterly')
  const growthA = tierChargeBrl('GROWTH', 'annual')
  const growthM = tierChargeBrl('GROWTH', 'monthly')
  const qPerMonth = Math.round((growthQ / 3) * 100) / 100
  const aPerMonth = Math.round((growthA / 12) * 100) / 100
  return (
    `Temos 3 pacotes: *Básico*, *Crescimento* e *Master* — cada um com mensal, trimestral (−10%) ou anual (−20%).\n\n` +
    `Exemplo *Crescimento*:\n` +
    `• *Mensal:* ${formatPriceBrl(growthM)}/mês\n` +
    `• *Trimestral:* ${formatPriceBrl(growthQ)} (~${formatPriceBrl(qPerMonth)}/mês)\n` +
    `• *Anual:* ${formatPriceBrl(growthA)} (~${formatPriceBrl(aPerMonth)}/mês)\n\n` +
    `Sem taxa da plataforma em cima de cada pedido — só a mensalidade do pacote.\n\n` +
    `Você pode começar com *7 dias grátis* (no Crescimento) e escolher o pacote depois no painel.`
  )
}

/** Tom de preço: mensalidade fixa, sem taxa da plataforma em cima dos pedidos. */
function buildPricingModelMessage(_name: string, store: string): string {
  const starter = formatPriceBrl(tierChargeBrl('STARTER', 'monthly'))
  const growth = formatPriceBrl(tierChargeBrl('GROWTH', 'monthly'))
  const master = formatPriceBrl(tierChargeBrl('MASTER', 'monthly'))
  return (
    `Boa pergunta! 🙂\n\n` +
    `Você testa *7 dias grátis* no pacote Crescimento (cardápio, pedidos e IA no WhatsApp).\n\n` +
    `Depois é *mensalidade fixa por pacote* — *sem taxa da plataforma em cada pedido*:\n` +
    `• *Básico* a partir de ${starter}/mês\n` +
    `• *Crescimento* a partir de ${growth}/mês\n` +
    `• *Master* a partir de ${master}/mês\n` +
    `• Trimestral −10% · Anual −20%\n\n` +
    `Previsibilidade no caixa da *${store}* — pedidos online não viram comissão extra na nossa fatura.`
  )
}

function painHint(mainPain?: string): string {
  const p = String(mainPain || '').toLowerCase()
  if (/pagamento|pix|cartão|cartao/.test(p)) {
    return 'No pagamento online, o cliente fecha no link com *Pix ou cartão* e você recebe com mais previsibilidade.'
  }
  if (/operac|cozinha|balcão|balcao/.test(p)) {
    return 'Na operação, *painel de pedidos*, status automático e cozinha organizada reduzem erro e correria.'
  }
  if (/pedido/.test(p)) {
    return 'Em pedidos, cardápio digital + WhatsApp com IA ajudam a não perder venda no meio da conversa.'
  }
  return ''
}

/** Fechamento da etapa “dor principal” (q_pain) — não abre com “Boa pergunta”. */
export function buildPainStepClosingMessage(input: {
  leadName: string
  mainPain: string
}): string {
  const pain = input.mainPain.trim() || 'sua operação'
  const hint = painHint(pain)
  const lines = [`Perfeito! Anotei: *${pain.slice(0, 80)}*.`]
  if (hint) lines.push('', hint)
  lines.push(
    '',
    `Sobre investimento: *7 dias grátis* no Crescimento. Depois, pacotes a partir de *${formatPriceBrl(tierChargeBrl('STARTER', 'monthly'))}/mês* (Básico) — sem taxa da plataforma em cada pedido.`,
    '',
    `Quer começar o teste agora? Responde *sim* que te mando o cadastro.`
  )
  return lines.join('\n')
}

export async function buildCommercialQuestionReply(input: {
  topic: CommercialQuestionTopic
  leadName: string
  storeName?: string
  mainPain?: string
  includeTrialNudge?: boolean
}): Promise<string> {
  const name = input.leadName.split(/\s+/)[0] || 'Lojista'
  const store = input.storeName || 'sua loja'
  const hint = painHint(input.mainPain)
  const nudge = input.includeTrialNudge
    ? '\n\nSe quiser ver na prática, os *7 dias grátis* são sem compromisso — é só responder *sim* que te mando o cadastro.'
    : ''

  switch (input.topic) {
    case 'price_after_trial':
    case 'price_general':
      return buildPricingModelMessage(name, store) + nudge

    case 'price_billing_cycles':
      return buildBillingCyclesMessage(name) + nudge

    case 'features_ai_whatsapp':
      return (
        `Nosso diferencial é o *agente com IA no WhatsApp da loja* — não é um robô engessado.\n\n` +
        `Ele *entende o cardápio completo*, horários, entrega e as perguntas reais dos clientes (preço, ingredientes, tempo, Pix…). ` +
        `Ajuda a anotar pedido e conduz até o link de pagamento, com tom natural.\n\n` +
        `Você acompanha tudo no painel e pode assumir a conversa quando quiser.` +
        (hint ? `\n\n${hint}` : '') +
        nudge
      )

    case 'features_payments':
      return (
        `Sim! 💳\n\n` +
        `O cliente pode pagar *online no checkout* com *Pix e cartão* (conforme você habilitar na loja). ` +
        `Também dá para combinar retirada, entrega e outras formas no painel.\n\n` +
        `Isso reduz "manda o Pix" solto no WhatsApp e deixa o pedido mais organizado.` +
        nudge
      )

    case 'features_promos_cashback':
      return (
        `Temos várias ferramentas para vender mais:\n\n` +
        `• *Cupons* e *promoções* no cardápio\n` +
        `• *Cashback* e programa de *fidelidade*\n` +
        `• *Indique e ganhe* (quando ativar)\n\n` +
        `Tudo configurável no painel, sem precisar ficar mandando preço manual no WhatsApp.` +
        nudge
      )

    case 'features_order_status':
      return (
        `Sim! O cliente é avisado conforme o pedido avança 📲\n\n` +
        `Ex.: *confirmado*, *em produção*, *saiu para entrega*, *pronto para retirada* — ` +
        `pelo WhatsApp e acompanhamento no link do pedido.\n\n` +
        `No painel da loja você muda o status em poucos cliques e a equipe fica alinhada.` +
        nudge
      )

    case 'features_catalog_orders':
      return (
        `Na iDelivery a *${store}* ganha:\n\n` +
        `• *Cardápio digital* com fotos, categorias, extras e promoções\n` +
        `• *Pedidos online* com carrinho e checkout\n` +
        `• *Painel* para aceitar, organizar e ver histórico\n` +
        `• Ajuda para *migrar/importar* cardápio (Anota, iFood etc.) no onboarding\n\n` +
        `Tudo integrado ao WhatsApp com IA da loja.` +
        nudge
      )

    case 'features_kitchen_pdv':
      return (
        `Para operação completa, além do delivery online temos:\n\n` +
        `• *Painel de cozinha* (produção)\n` +
        `• *PDV* e *comandas/mesas* no salão (quando habilitar presencial)\n` +
        `• *Impressão térmica* de pedidos\n\n` +
        `O foco do teste grátis costuma ser cardápio + pedidos + WhatsApp; o consultor te mostra o que já libera para o seu tipo de loja.` +
        nudge
      )

    case 'trial_how_it_works':
      return (
        `O teste são *7 dias grátis* com acesso real:\n\n` +
        `1) Cadastro rápido (link que te envio)\n` +
        `2) Montamos cardápio/loja com você (ou importamos de outro sistema)\n` +
        `3) Você testa pedidos, painel e WhatsApp com IA\n\n` +
        `Sem cartão obrigatório para começar. Depois do teste, se curtir, escolhe o pacote (*Básico* ${formatPriceBrl(tierChargeBrl('STARTER', 'monthly'))}/mês, *Crescimento* ${formatPriceBrl(tierChargeBrl('GROWTH', 'monthly'))}/mês ou *Master* ${formatPriceBrl(tierChargeBrl('MASTER', 'monthly'))}/mês) — *sem taxa em cima dos pedidos*.` +
        nudge
      )

    case 'comparison_competitor':
      return (
        `Muitas lojas vêm de outro cardápio e testam a iDelivery pelos diferenciais:\n\n` +
        `• *IA que entende a loja inteira* (não só menu estático)\n` +
        `• *Pix/cartão online*, cupons, cashback e status do pedido pro cliente\n` +
        `• *7 dias grátis* + ajuda na migração do cardápio\n\n` +
        `No teste você compara na prática, sem trocar tudo de uma vez.` +
        nudge
      )

    case 'product_clarification_logistics':
      return (
        `Entendi! A iDelivery *não é* motoboy nem empresa que faz entrega por você.\n\n` +
        `Somos o *sistema da sua loja*: cardápio digital, pedidos online, painel e WhatsApp com IA. ` +
        `Você define áreas, taxas e quem entrega (equipe própria ou motoboy que já usa).\n\n` +
        `Quer que eu explique o *teste grátis de 7 dias*?` +
        nudge
      )

    case 'delivery_per_km_fee':
      return (
        `A iDelivery *não cobra por km* de entrega — é *mensalidade fixa* do sistema (7 dias grátis, depois plano mensal).\n\n` +
        `Taxa por bairro ou distância você configura na *sua* loja para o cliente.\n\n` +
        `Quer os valores do plano ou o link do teste?` +
        nudge
      )

    case 'features_overview':
    default:
      return (
        `Resumindo: *cardápio digital*, *pedidos online*, *painel*, *WhatsApp com IA*, *Pix/cartão* no checkout e avisos de status pro cliente.\n\n` +
        `Tudo começa com *7 dias grátis*.` +
        (hint ? `\n\n${hint}` : '') +
        nudge
      )
  }
}
