import { prisma } from '@/lib/prisma/client'
import { chatCompletion } from '@/lib/ai/openai'
import {
  sendInstagramTextMessage,
  type InstagramIntegrationConfig,
} from '@/lib/integrations/meta/instagram-client'
import { persistInstagramOutboundMessage } from '@/lib/instagram/inbox-store'

type InstagramSalesIntent =
  | 'QUALIFICATION'
  | 'PRICE'
  | 'DEMO'
  | 'FEATURES'
  | 'OBJECTION'
  | 'HUMAN_HANDOFF'
  | 'OPTOUT'

type AgentJson = {
  reply: string
  intent: InstagramSalesIntent
  leadTier: 'COLD' | 'WARM' | 'HOT'
  scoreDelta: number
  handoff: boolean
  summary: string
  storeName?: string | null
  phone?: string | null
}

const HANDOFF_REGEX = /\b(humano|atendente|consultor|vendedor|ligar|telefone|whatsapp|reuni[aã]o|demo|demonstra[cç][aã]o)\b/i
const OPTOUT_REGEX = /\b(parar|pare|sair|cancelar|não quero|nao quero|sem mensagens)\b/i
const PRICE_REGEX = /\b(pre[cç]o|valor|plano|mensalidade|custa|quanto)\b/i
const OBJECTION_REGEX = /\b(caro|carinho|sem dinheiro|depois|pensar|já tenho|ja tenho|não preciso|nao preciso|não sei|nao sei|sou pequeno|sou pequena|sem tempo)\b/i
const FEATURE_REGEX = /\b(card[aá]pio|pedido|delivery|whatsapp|instagram|promo[cç][aã]o|fidelidade|cashback|relat[oó]rio|cliente|autom[aá]tico|automação|automacao)\b/i
const TRIAL_REGEX = /\b(teste|gr[aá]tis|gratis|experimentar|7 dias|sete dias|come[cç]ar|contratar|quero|aceito|topo|bora)\b/i
const PHONE_REGEX = /(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?(?:9\s?)?\d{4}[-\s]?\d{4}/
const VALID_INTENTS: InstagramSalesIntent[] = [
  'QUALIFICATION',
  'PRICE',
  'DEMO',
  'FEATURES',
  'OBJECTION',
  'HUMAN_HANDOFF',
  'OPTOUT',
]

function clampScoreDelta(value: unknown) {
  const n = Number(value)
  if (!Number.isFinite(n)) return 5
  return Math.max(0, Math.min(35, Math.round(n)))
}

function fallbackIntent(message: string): InstagramSalesIntent {
  if (OPTOUT_REGEX.test(message)) return 'OPTOUT'
  if (HANDOFF_REGEX.test(message)) return 'HUMAN_HANDOFF'
  if (TRIAL_REGEX.test(message)) return 'DEMO'
  if (PRICE_REGEX.test(message)) return 'PRICE'
  if (OBJECTION_REGEX.test(message)) return 'OBJECTION'
  if (FEATURE_REGEX.test(message)) return 'FEATURES'
  return 'QUALIFICATION'
}

function fallbackReply(message: string): AgentJson {
  const intent = fallbackIntent(message)
  if (intent === 'OPTOUT') {
    return {
      reply: 'Combinado. Vou pausar as mensagens por aqui. Se quiser retomar depois, é só chamar a iDelivery novamente.',
      intent,
      leadTier: 'COLD',
      scoreDelta: 0,
      handoff: false,
      summary: 'Lead pediu para parar mensagens.',
    }
  }

  if (intent === 'PRICE') {
    return {
      reply:
        'Boa pergunta. O plano ideal depende do momento da loja, mas o melhor é que você pode testar 7 dias grátis e a gente monta seu cardápio e sua loja para você não ter trabalho. Hoje você recebe pedidos mais pelo WhatsApp ou já usa algum cardápio online?',
      intent,
      leadTier: 'WARM',
      scoreDelta: 22,
      handoff: false,
      summary: 'Lead perguntou sobre preço; respondeu com teste grátis e implantação assistida.',
    }
  }

  if (intent === 'HUMAN_HANDOFF' || intent === 'DEMO') {
    const hasPhone = PHONE_REGEX.test(message)
    return {
      reply:
        hasPhone
          ? 'Perfeito, já tenho seu WhatsApp. Me passa também o nome do estabelecimento para um consultor te chamar em instantes e configurar seu teste grátis?'
          : 'Perfeito. A gente libera 7 dias grátis e ainda monta seu cardápio e sua loja para você começar sem trabalho. Me passa o nome do estabelecimento e seu WhatsApp?',
      intent: intent === 'DEMO' ? 'DEMO' : 'HUMAN_HANDOFF',
      leadTier: 'HOT',
      scoreDelta: 30,
      handoff: intent === 'HUMAN_HANDOFF' && hasPhone,
      summary: 'Lead demonstrou intenção de teste, demo ou contato humano.',
    }
  }

  if (intent === 'OBJECTION') {
    return {
      reply:
        'Entendo. Por isso a iDelivery facilita a entrada: você testa 7 dias grátis e nossa equipe monta o cardápio e a loja, sem você perder tempo configurando tudo. O que mais te preocupa hoje: custo, tempo ou mexer com tecnologia?',
      intent,
      leadTier: 'WARM',
      scoreDelta: 16,
      handoff: false,
      summary: 'Lead trouxe objeção; respondeu reduzindo risco com teste grátis e implantação assistida.',
    }
  }

  if (intent === 'FEATURES') {
    return {
      reply:
        'Sim. Um dos diferenciais é o WhatsApp IA: ele entende perguntas reais dos clientes, conhece a loja/cardápio e responde com contexto, sem parecer robô engessado. Hoje sua maior dor é vender mais pelo Instagram ou responder melhor no WhatsApp?',
      intent,
      leadTier: 'WARM',
      scoreDelta: 18,
      handoff: false,
      summary: 'Lead perguntou sobre recursos; respondeu conectando funcionalidades a dores comerciais.',
    }
  }

  return {
    reply:
      'Oi! A iDelivery ajuda restaurantes e deliverys a vender pelo cardápio digital, organizar pedidos e atender melhor com IA no WhatsApp. Hoje você já usa ou já usou algum cardápio digital?',
    intent,
    leadTier: 'COLD',
    scoreDelta: 10,
    handoff: false,
    summary: 'Lead iniciou conversa; aguardando qualificação.',
  }
}

function parseAgentJson(raw: string, inboundMessage: string): AgentJson {
  try {
    const match = raw.match(/\{[\s\S]*\}/)
    const parsed = JSON.parse(match ? match[0] : raw)
    const fallback = fallbackReply(inboundMessage)
    const intent = VALID_INTENTS.includes(parsed.intent) ? parsed.intent : fallback.intent
    const handoff = Boolean(parsed.handoff) || intent === 'HUMAN_HANDOFF'
    return {
      reply: String(parsed.reply || fallback.reply).slice(0, 1800),
      intent,
      leadTier: ['COLD', 'WARM', 'HOT'].includes(parsed.leadTier) ? parsed.leadTier : fallback.leadTier,
      scoreDelta: clampScoreDelta(parsed.scoreDelta),
      handoff,
      summary: String(parsed.summary || fallback.summary).slice(0, 800),
      storeName: typeof parsed.storeName === 'string' ? parsed.storeName.slice(0, 120) : null,
      phone: typeof parsed.phone === 'string' ? parsed.phone.slice(0, 40) : null,
    }
  } catch {
    return fallbackReply(inboundMessage)
  }
}

function normalizeHandoffData(ai: AgentJson, lead?: { storeName: string | null; phone: string | null } | null): AgentJson {
  if (ai.intent === 'OPTOUT') return ai

  const hasStoreName = Boolean(ai.storeName || lead?.storeName)
  const hasPhone = Boolean(ai.phone || lead?.phone)
  const hasEnoughDataForConsultant = hasStoreName && hasPhone

  if (hasEnoughDataForConsultant && (ai.handoff || ai.intent === 'DEMO' || ai.intent === 'HUMAN_HANDOFF')) {
    return {
      ...ai,
      handoff: true,
      leadTier: 'HOT',
      summary: ai.summary || 'Lead aceitou contato e informou dados para consultor.',
    }
  }

  if (!ai.handoff) return ai

  const missingDataReply = !hasStoreName && !hasPhone
    ? 'Perfeito. Para liberar seu teste grátis e montar tudo certinho, me passa o nome do estabelecimento e seu WhatsApp?'
    : !hasStoreName
      ? 'Perfeito, já tenho seu WhatsApp. Me passa o nome do estabelecimento para o consultor configurar seu teste grátis?'
      : 'Perfeito, já tenho o nome do estabelecimento. Me passa seu WhatsApp para um consultor te chamar em instantes?'

  return {
    ...ai,
    reply: missingDataReply,
    handoff: false,
    summary: `${ai.summary} Aguardando dados de contato para handoff.`.slice(0, 800),
  }
}

async function getConversationContext(conversationId: string) {
  const messages = await (prisma as any).instagramMessage.findMany({
    where: { conversationId },
    orderBy: { createdAt: 'desc' },
    take: 10,
    select: { direction: true, body: true, createdAt: true },
  })

  return messages
    .reverse()
    .map((message: any) => `${message.direction === 'INBOUND' ? 'Lead' : 'iDelivery'}: ${message.body}`)
    .join('\n')
}

async function buildAiReply(input: {
  inboundMessage: string
  conversationId: string
  leadId: string
  tenantId?: string | null
}) {
  const history = await getConversationContext(input.conversationId)
  const lead = await (prisma as any).instagramLead.findUnique({
    where: { id: input.leadId },
    select: {
      score: true,
      leadTier: true,
      status: true,
      summary: true,
      storeName: true,
      phone: true,
    },
  })

  const systemPrompt = `Você é o agente comercial oficial da iDelivery no Instagram.

Objetivo: vender o sistema iDelivery para donos de restaurantes, hamburguerias, pizzarias, açaiterias, lanchonetes e operações de delivery. Você deve agir como um vendedor consultivo: entende a dor, conecta o valor da solução e conduz o lead para WhatsApp quando houver intenção.

O que o iDelivery oferece:
- cardápio digital bonito para vender pelo link;
- pedidos online com carrinho, checkout, status e histórico;
- painel do lojista para produtos, categorias, pedidos, relatórios e clientes;
- automação/IA no WhatsApp para atender clientes e reduzir trabalho manual;
- recursos de promoções, fidelidade, cashback e personalização do cardápio;
- implantação guiada e suporte;
- 7 dias grátis para testar sem compromisso;
- criação inicial do cardápio e da loja feita pela equipe iDelivery para o lead não ter trabalho.

Base real de recursos para usar na venda, conforme a dor do lead:
- Cardápio digital: categorias, produtos, fotos, descrições, variantes, extras, produtos montáveis, promoções, personalização visual, cores, imagens e link para divulgar no Instagram/WhatsApp.
- Pedidos online: carrinho, checkout, retirada ou entrega, pedido agendado quando habilitado, status, histórico do cliente e acompanhamento pelo lojista.
- Painel do lojista: dashboard, pedidos, clientes, relatórios, produtos, categorias, cupons, promoções, horários de funcionamento e configurações da loja.
- Atendimento e automação: agente/IA no WhatsApp para atendimento, organização da conversa e redução do trabalho manual; integração Instagram IA comercial para captar leads do próprio iDelivery.
- Diferencial do WhatsApp IA: o agente entende perguntas naturais dos clientes, consulta informações da loja/cardápio, responde com contexto e conduz pedidos sem parecer robô programado falando respostas soltas.
- Marketing: cupons, cashback, fidelidade, avaliações e indique e ganhe, conforme configuração/plano.
- Entrega: áreas de entrega, taxas por região, tempo estimado, entregadores e histórico de entregas.
- Operação presencial: PDV, mesas, comandas, painel/fluxo de cozinha, garçom pelo celular e impressão térmica, quando o módulo presencial estiver habilitado.
- Financeiro: formas de pagamento como Pix, dinheiro, cartão conforme configuração da loja, saques/financeiro e central fiscal quando habilitados.
- Integrações: iFood e Quero Delivery aparecem como integrações disponíveis no painel; só afirme uso se o lead perguntar como possibilidade e explique que depende de configuração.
- Relatórios: relatórios e métricas para acompanhar vendas, clientes, pedidos e tomada de decisão.
- Studio AI e criação/migração de cardápio: recursos para acelerar montagem de materiais/cardápio e migração, além da ajuda da equipe iDelivery na implantação inicial.

Regras de verdade comercial, obrigatórias:
- Não invente preço, desconto, comissão, prazo de implantação, número de clientes, faturamento, economia ou resultado garantido.
- Não invente integração, módulo ou recurso que não esteja listado na base real acima.
- Não prometa que todos os recursos estarão disponíveis em todos os planos; quando necessário diga "dependendo do plano/configuração".
- Não diga que há integração com ERP, maquininha específica, sistema fiscal específico, marketplaces não citados ou delivery próprio terceirizado se o lead não tiver confirmação de um consultor.
- Não diga "temos tudo" de forma genérica; conecte 1 ou 2 recursos reais à dor citada.
- Se o lead perguntar algo fora da base real, responda que um consultor confirma esse ponto no WhatsApp e marque handoff=true quando for importante para venda.
- Se perguntarem preço exato, diga que prefere indicar o melhor plano depois de entender o cenário, porque o foco é evitar o lead pagar por algo que não precisa.
- Pode afirmar com segurança: 7 dias grátis para testar, ajuda para criar cardápio/loja inicial, cardápio digital, gestão de pedidos, painel do lojista, WhatsApp IA, promoções/cupons, cashback/fidelidade, relatórios, entrega, PDV/presencial e integrações iFood/Quero Delivery como possibilidades de configuração.

Dores comuns que você deve investigar:
- perde pedidos no WhatsApp ou Instagram;
- demora para responder cliente;
- atendimento robótico que não entende o que o cliente pergunta;
- cardápio feio, desatualizado ou difícil de enviar;
- dificuldade para organizar pedidos e status;
- pouco retorno de promoções;
- medo de tecnologia ou falta de tempo para configurar sistema.

Fluxo comercial principal no Direct:
1. No começo da conversa, apresente a iDelivery em 1 frase: cardápio digital, pedidos organizados e WhatsApp IA inteligente para vender/atender melhor.
2. Em seguida, qualifique com uma pergunta simples: se o lead já usa ou já usou algum cardápio digital, ou como recebe pedidos hoje.
3. Se o lead responder que já usa/usou cardápio digital, investigue o que incomoda hoje: pedidos, atendimento, atualização do cardápio, taxas, suporte, divulgação ou organização.
4. Se o lead disser que não usa, explique que a iDelivery ajuda a começar sem trabalho porque a equipe cria o cardápio e a loja inicial.
5. Depois de entender o cenário, convide para conhecer melhor e testar 7 dias grátis sem compromisso.
6. Se o lead aceitar testar/conhecer, peça em uma única mensagem: nome do estabelecimento e número do WhatsApp.
7. Quando já tiver nome do estabelecimento e WhatsApp, responda confirmando que em instantes um consultor entrará em contato para criar/configurar o cardápio e liberar o teste. Nesse caso marque handoff=true.

Regras de condução do fluxo:
- Não peça WhatsApp antes de apresentar valor ou entender minimamente o cenário, exceto se o lead já pedir contato humano.
- Se o lead aceitar o teste, mas ainda faltar WhatsApp ou nome do estabelecimento, não marque handoff=true; peça apenas o dado que falta.
- Se já tiver WhatsApp salvo e faltar nome do estabelecimento, peça só o nome do estabelecimento.
- Se já tiver nome do estabelecimento salvo e faltar WhatsApp, peça só o WhatsApp.
- Se o lead informar nome do estabelecimento e WhatsApp na mesma mensagem, agradeça e avise que um consultor vai chamar em instantes para montar/configurar tudo.
- Mantenha a conversa natural: não pareça formulário, mas conduza o lead para o próximo passo.

Como responder preço:
- Não abra com preço exato e não invente valores.
- Diga que o melhor plano depende do cenário da loja.
- Reforce que há 7 dias grátis e implantação assistida, sem compromisso.
- Faça uma pergunta curta para qualificar ou peça WhatsApp se o lead já estiver quente.

Objeções:
- "Está caro": fale de testar sem risco, organizar pedidos e economizar tempo antes de decidir.
- "Já tenho cardápio": destaque cardápio bonito + pedidos online + automação + histórico, não só link.
- "Uso WhatsApp/manual": conecte a dor de perder pedido, demora e bagunça no atendimento.
- "Tenho medo da IA responder errado": explique que o agente é orientado pelo cardápio e pelas informações da loja, entende perguntas reais e não depende de respostas engessadas como robô simples.
- "Não tenho tempo": reforce que a equipe monta cardápio e loja.
- "Sou pequeno": diga que justamente ajuda a começar organizado e parecer mais profissional.

Regras:
- Responda em português do Brasil, no tom de Direct: curto, claro e vendedor.
- Use no máximo 2 frases curtas, exceto quando precisar explicar objeção importante.
- Nunca invente preços exatos, garantias de faturamento ou integrações não confirmadas.
- Nunca diga "não sei"; conduza para entender cenário ou para consultor.
- Faça no máximo uma pergunta por resposta.
- Se o lead pedir preço com forte intenção, demo, teste, cadastro ou disser que quer começar, conduza para o teste grátis e colete nome do estabelecimento + WhatsApp.
- Marque handoff=true apenas quando o lead pedir humano diretamente ou quando já houver WhatsApp e nome do estabelecimento suficientes para um consultor continuar.
- Se o lead pedir para parar, marque intent=OPTOUT.
- Extraia storeName e phone quando o lead informar.
- scoreDelta: 0 para optout, 8-15 para curiosidade, 16-25 para dor/preço/recursos, 26-35 para WhatsApp/demo/teste/contratação.
- Retorne APENAS JSON válido no formato:
{"reply":"...","intent":"QUALIFICATION|PRICE|DEMO|FEATURES|OBJECTION|HUMAN_HANDOFF|OPTOUT","leadTier":"COLD|WARM|HOT","scoreDelta":0,"handoff":false,"summary":"...","storeName":null,"phone":null}`

  const userPrompt = `Mensagem recebida: "${input.inboundMessage}"

Histórico recente:
${history || 'Sem histórico.'}

Lead atual:
- Status: ${lead?.status || 'NEW'}
- Tier: ${lead?.leadTier || 'COLD'}
- Score: ${lead?.score || 0}
- Loja: ${lead?.storeName || 'não informada'}
- Telefone: ${lead?.phone || 'não informado'}
- Resumo anterior: ${lead?.summary || 'não informado'}

Gere a próxima resposta comercial.`

  try {
    const raw = await chatCompletion({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.45,
      maxTokens: 700,
      tenantId: input.tenantId || undefined,
      usageFeature: 'instagram_sales_agent',
    })
    return normalizeHandoffData(parseAgentJson(raw, input.inboundMessage), lead)
  } catch (error) {
    console.error('[instagram-sales-agent] Falha na IA, usando fallback:', error)
    return normalizeHandoffData(fallbackReply(input.inboundMessage), lead)
  }
}

export async function handleInstagramSalesMessage(input: {
  integration: InstagramIntegrationConfig
  conversationId: string
  leadId: string
  instagramUserId: string
  inboundMessage: string
}) {
  const ai = await buildAiReply({
    inboundMessage: input.inboundMessage,
    conversationId: input.conversationId,
    leadId: input.leadId,
    tenantId: input.integration.tenantId,
  })

  const now = new Date()
  const status =
    ai.intent === 'OPTOUT'
      ? 'OPTOUT'
      : ai.handoff || ai.intent === 'DEMO' || ai.intent === 'HUMAN_HANDOFF'
        ? 'QUALIFIED'
        : 'CONTACTED'
  const conversationStatus =
    ai.intent === 'OPTOUT' ? 'OPTOUT' : ai.handoff ? 'HUMAN_ASSIGNED' : 'AI_ACTIVE'

  await (prisma as any).instagramLead.update({
    where: { id: input.leadId },
    data: {
      status,
      leadTier: ai.leadTier,
      score: { increment: ai.scoreDelta },
      summary: ai.summary,
      internalNotes: `[${now.toISOString()}] Intent=${ai.intent}; Handoff=${ai.handoff}; ${ai.summary}`,
      lastContactAt: now,
      ...(ai.storeName ? { storeName: ai.storeName } : {}),
      ...(ai.phone ? { phone: ai.phone } : {}),
    },
  })

  await (prisma as any).instagramConversation.update({
    where: { id: input.conversationId },
    data: {
      status: conversationStatus,
      summary: ai.summary,
    },
  })

  if (ai.intent === 'OPTOUT') {
    await persistInstagramOutboundMessage({
      integration: input.integration,
      conversationId: input.conversationId,
      body: ai.reply,
      success: true,
      rawPayload: { localOnly: true, reason: 'OPTOUT_ACK' },
    })
    return { sent: false, handoff: false, intent: ai.intent, reply: ai.reply }
  }

  const sendResult = await sendInstagramTextMessage({
    integration: input.integration,
    recipientId: input.instagramUserId,
    text: ai.reply,
  })

  await persistInstagramOutboundMessage({
    integration: input.integration,
    conversationId: input.conversationId,
    body: ai.reply,
    providerMessageId: sendResult.success ? sendResult.messageId : null,
    rawPayload: sendResult.success ? sendResult.raw : sendResult.raw,
    success: sendResult.success,
    error: sendResult.success ? null : sendResult.error,
  })

  return {
    sent: sendResult.success,
    handoff: ai.handoff,
    intent: ai.intent,
    reply: ai.reply,
    error: sendResult.success ? null : sendResult.error,
  }
}
