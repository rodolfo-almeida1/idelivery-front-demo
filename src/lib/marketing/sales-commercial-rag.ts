/**
 * RAG leve (keyword scoring) para o agente comercial WhatsApp.
 * Fonte: preços oficiais, base comercial e oferta do produto.
 */
import { tierChargeBrl } from '@/lib/constants/subscription-pricing'
import { detectCommercialQuestionTopic } from '@/lib/marketing/sales-commercial-knowledge'

export type SalesRagChunk = {
  id: string
  topic: string
  text: string
  keywords: string[]
}

function formatBrl(value: number): string {
  return value.toFixed(2).replace('.', ',')
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3)
  )
}

function buildPricingChunks(): SalesRagChunk[] {
  const starterM = formatBrl(tierChargeBrl('STARTER', 'monthly'))
  const growthM = formatBrl(tierChargeBrl('GROWTH', 'monthly'))
  const masterM = formatBrl(tierChargeBrl('MASTER', 'monthly'))
  const growthQ = formatBrl(tierChargeBrl('GROWTH', 'quarterly'))
  const growthA = formatBrl(tierChargeBrl('GROWTH', 'annual'))
  const qPm = formatBrl(Math.round((tierChargeBrl('GROWTH', 'quarterly') / 3) * 100) / 100)
  const aPm = formatBrl(Math.round((tierChargeBrl('GROWTH', 'annual') / 12) * 100) / 100)

  return [
    {
      id: 'pricing_monthly',
      topic: 'price_general',
      text:
        `Modelo de preço iDelivery (mensalidade fixa, sem taxa da plataforma em cima de cada pedido): ` +
        `7 dias grátis no Crescimento; depois 3 pacotes — Básico R$ ${starterM}/mês, Crescimento R$ ${growthM}/mês, Master R$ ${masterM}/mês.`,
      keywords: ['preco', 'valor', 'mensalidade', 'mensal', 'caro', 'custa', 'plano', 'taxa', 'comissao'],
    },
    {
      id: 'pricing_cycles',
      topic: 'price_billing_cycles',
      text:
        `Ciclos com desconto: trimestral −10%, anual −20%. Exemplo Crescimento: trimestral R$ ${growthQ} (~R$ ${qPm}/mês); ` +
        `anual R$ ${growthA} (~R$ ${aPm}/mês). Mensal: R$ ${growthM}/mês.`,
      keywords: ['trimestral', 'trimestre', 'anual', 'semestral', 'planos', 'ciclo'],
    },
    {
      id: 'trial',
      topic: 'trial_how_it_works',
      text:
        'Teste grátis: 7 dias com acesso real no pacote Crescimento (cardápio, pedidos, painel, WhatsApp com IA). ' +
        'Cadastro rápido por link; equipe ajuda a montar/importar cardápio. Sem cartão obrigatório para começar.',
      keywords: ['teste', 'gratis', '7 dias', 'trial', 'cadastro', 'ativar', 'como funciona'],
    },
  ]
}

function buildProductChunks(): SalesRagChunk[] {
  return [
    {
      id: 'features_overview',
      topic: 'features_overview',
      text:
        'iDelivery: cardápio digital com fotos e extras; pedidos online com carrinho e checkout; ' +
        'painel do lojista (pedidos, clientes, relatórios, cupons); WhatsApp com IA que entende cardápio e loja; ' +
        'Pix/cartão online; cupons, cashback e fidelidade; status do pedido para o cliente; ' +
        'áreas de entrega; PDV, mesas, comandas e cozinha quando habilitar presencial; impressão térmica.',
      keywords: ['funcionalidade', 'recurso', 'o que tem', 'o que oferece', 'como ajuda', 'sistema'],
    },
    {
      id: 'features_ai',
      topic: 'features_ai_whatsapp',
      text:
        'WhatsApp IA da loja: entende perguntas naturais (preço, ingredientes, horário, entrega), ' +
        'consulta cardápio e regras da loja, conduz pedido até pagamento; tom natural; lojista pode assumir no painel.',
      keywords: ['ia', 'bot', 'whatsapp', 'automacao', 'atendimento', 'robô', 'inteligencia'],
    },
    {
      id: 'features_payments',
      topic: 'features_payments',
      text:
        'Pagamentos: cliente pode pagar online no checkout com Pix e cartão (conforme loja habilitar); ' +
        'reduz pedidos soltos de Pix no WhatsApp; retirada e entrega configuráveis.',
      keywords: ['pix', 'cartao', 'pagamento', 'checkout', 'online'],
    },
    {
      id: 'features_kitchen',
      topic: 'features_kitchen_pdv',
      text:
        'Operação presencial (quando habilitado): painel de cozinha, PDV, comandas/mesas, garçom pelo celular, impressão térmica.',
      keywords: ['cozinha', 'pdv', 'comanda', 'mesa', 'garcom', 'impressora', 'balcao'],
    },
    {
      id: 'features_promos',
      topic: 'features_promos_cashback',
      text: 'Marketing: cupons, promoções no cardápio, cashback, fidelidade e indique e ganhe (conforme plano/configuração).',
      keywords: ['cupom', 'promocao', 'cashback', 'fidelidade', 'desconto'],
    },
    {
      id: 'features_catalog',
      topic: 'features_catalog_orders',
      text:
        'Cardápio e pedidos: categorias, produtos, fotos, variantes, extras; link para Instagram/WhatsApp; ' +
        'importação/migração de cardápio (Anota, iFood etc.) no onboarding.',
      keywords: ['cardapio', 'menu', 'pedido', 'importar', 'foto'],
    },
    {
      id: 'comparison',
      topic: 'comparison_competitor',
      text:
        'Comparado a outros cardápios: IA que entende a loja inteira, Pix/cartão online, status do pedido, ' +
        '7 dias grátis e ajuda na migração — teste na prática sem trocar tudo de uma vez.',
      keywords: ['anota', 'ifood', 'instadelivery', 'saipos', 'goomer', 'concorrente'],
    },
    {
      id: 'integrations',
      topic: 'integrations',
      text:
        'Integrações possíveis no painel: iFood e Quero Delivery (depende de configuração). ' +
        'Não prometer ERP, maquininha específica ou marketplaces não confirmados sem consultor.',
      keywords: ['integracao', 'ifood', 'quero delivery', 'erp'],
    },
    {
      id: 'onboarding',
      topic: 'onboarding',
      text:
        'Implantação: equipe iDelivery ajuda a criar cardápio e loja inicial; onboarding guiado; suporte humano quando necessário.',
      keywords: ['implantacao', 'montar', 'configurar', 'suporte', 'consultor'],
    },
    {
      id: 'not_logistics',
      topic: 'product_clarification_logistics',
      text:
        'A iDelivery NÃO é motoboy nem empresa de entrega. É software da loja: cardápio, pedidos, painel, WhatsApp IA. ' +
        'A loja define taxas por bairro e quem entrega (equipe própria ou motoboy que já usa).',
      keywords: ['motoboy', 'entregador', 'empresa de entrega', 'prestar servico', 'logistica', 'km'],
    },
    {
      id: 'segment_pizza',
      topic: 'segment',
      text:
        'Pizzarias: cardápio com tamanhos e sabores, meio a meio, bordas, combos; painel e cozinha; WhatsApp IA entende o cardápio completo.',
      keywords: ['pizzaria', 'pizza', 'borda', 'sabor'],
    },
    {
      id: 'segment_beverage',
      topic: 'segment',
      text:
        'Distribuidora/adega: cardápio digital para pedidos (fardos, gelo, conveniência); áreas de entrega; ideal para demanda de fim de semana/noite sem perder venda.',
      keywords: ['distribuidora', 'adega', 'bebida', 'cerveja', 'fardo', 'gelo'],
    },
    {
      id: 'segment_burger',
      topic: 'segment',
      text:
        'Hamburgueria/lanches: extras e combos no cardápio, pedidos online, promoções e WhatsApp IA para não perder pedido no rush.',
      keywords: ['hamburguer', 'burger', 'lanche'],
    },
  ]
}

function businessTypeBoost(chunk: SalesRagChunk, businessType?: string): number {
  if (!businessType) return 0
  const bt = businessType.toLowerCase()
  if (bt.includes('pizza') && chunk.id === 'segment_pizza') return 6
  if ((bt.includes('distribuidora') || bt.includes('adega')) && chunk.id === 'segment_beverage') return 6
  if ((bt.includes('hamburguer') || bt.includes('lanche')) && chunk.id === 'segment_burger') return 6
  return 0
}

let cachedCorpus: SalesRagChunk[] | null = null

export function getSalesCommercialRagCorpus(): SalesRagChunk[] {
  if (!cachedCorpus) {
    cachedCorpus = [...buildPricingChunks(), ...buildProductChunks()]
  }
  return cachedCorpus
}

function scoreChunk(
  chunk: SalesRagChunk,
  queryTokens: Set<string>,
  detectedTopic: string | null,
  businessType?: string
): number {
  let score = businessTypeBoost(chunk, businessType)
  if (detectedTopic && chunk.topic === detectedTopic) score += 8
  if (chunk.id === 'not_logistics' && detectedTopic === 'product_clarification_logistics') score += 10
  for (const kw of chunk.keywords) {
    if (queryTokens.has(kw)) score += 2
  }
  for (const token of queryTokens) {
    if (chunk.text.toLowerCase().includes(token)) score += 1
  }
  return score
}

/** Retorna bloco de contexto RAG para injetar no prompt (top-K chunks). */
export function retrieveSalesCommercialRagContext(
  query: string,
  topK = 5,
  businessType?: string
): string {
  const corpus = getSalesCommercialRagCorpus()
  const detectedTopic = detectCommercialQuestionTopic(query)
  const queryTokens = tokenize(query)

  const ranked = corpus
    .map((chunk) => ({
      chunk,
      score: scoreChunk(chunk, queryTokens, detectedTopic, businessType),
    }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)

  const selected =
    ranked.length > 0
      ? ranked.map((r) => r.chunk)
      : corpus.filter((c) => c.id === 'features_overview' || c.id === 'pricing_monthly')

  return selected.map((c) => `[${c.id}] ${c.text}`).join('\n\n')
}
