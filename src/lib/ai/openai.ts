/**
 * Integração com OpenAI para funcionalidades de IA
 */

import { prisma } from '@/lib/prisma/client'
import { AuditAction } from '@prisma/client'

const OPENAI_API_KEY = process.env.OPENAI_API_KEY
const OPENAI_API_URL = 'https://api.openai.com/v1/chat/completions'

/** Conteúdo de mensagem: texto ou multimodal (visão) */
export type ChatMessageContent =
  | string
  | ReadonlyArray<
      | { type: 'text'; text: string }
      | { type: 'image_url'; image_url: { url: string; detail?: 'low' | 'high' | 'auto' } }
    >

interface Message {
  role: 'system' | 'user' | 'assistant'
  content: ChatMessageContent
}

interface ChatCompletionOptions {
  model?: string
  temperature?: number
  maxTokens?: number
  messages: Message[]
  tenantId?: string
  usageFeature?: string
}

async function logOpenAiUsage(params: {
  tenantId?: string
  feature?: string
  model: string
  promptTokens: number
  completionTokens: number
  totalTokens: number
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        action: AuditAction.UPDATE,
        entityType: 'OPENAI_USAGE',
        entityId: params.feature || 'chat_completion',
        tenantId: params.tenantId || null,
        changes: {
          feature: params.feature || 'chat_completion',
          model: params.model,
          promptTokens: params.promptTokens,
          completionTokens: params.completionTokens,
          totalTokens: params.totalTokens,
        },
      },
    })
  } catch (error) {
    console.warn('[openai] Falha ao registrar uso de tokens:', error)
  }
}

export async function chatCompletion(options: ChatCompletionOptions) {
  if (!OPENAI_API_KEY) {
    throw new Error('OPENAI_API_KEY não configurada')
  }
  const model = options.model || 'gpt-4o-mini'

  const response = await fetch(OPENAI_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model,
      temperature: options.temperature || 0.7,
      max_tokens: options.maxTokens || 1000,
      messages: options.messages,
    }),
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Erro desconhecido' }))
    throw new Error(`OpenAI API error: ${JSON.stringify(error)}`)
  }

  const data = await response.json()

  const usage = data?.usage || {}
  const promptTokens = Number(usage?.prompt_tokens || 0)
  const completionTokens = Number(usage?.completion_tokens || 0)
  const totalTokens = Number(usage?.total_tokens || promptTokens + completionTokens || 0)
  if (options.tenantId && totalTokens > 0) {
    await logOpenAiUsage({
      tenantId: options.tenantId,
      feature: options.usageFeature,
      model,
      promptTokens,
      completionTokens,
      totalTokens,
    })
  }

  return data.choices[0]?.message?.content || ''
}

/**
 * Gera sugestões de produtos para um cardápio baseado no tipo de negócio
 */
export async function generateMenuSuggestions(
  businessType: string,
  existingProducts?: string[],
  usage?: { tenantId?: string; feature?: string }
) {
  const systemPrompt = `Você é um especialista em criação de cardápios para estabelecimentos de comida. 
Sua tarefa é sugerir produtos relevantes, descrições atraentes e preços justos baseados no tipo de negócio.

IMPORTANTE: 
- Retorne APENAS um JSON válido, sem markdown, sem explicações
- O formato deve ser: {"products": [{"name": "...", "description": "...", "price": 0.00, "category": "..."}]}
- Preços devem ser em reais (R$)
- Descrições devem ser curtas (máximo 100 caracteres) e atraentes
- Categorias devem ser relevantes para o tipo de negócio`

  const userPrompt = `Tipo de negócio: ${businessType}
${existingProducts ? `Produtos já existentes: ${existingProducts.join(', ')}` : 'Este é um cardápio novo'}

Sugira 10 produtos populares para este tipo de negócio, com nomes, descrições e preços sugeridos.
Organize em categorias apropriadas.`

  try {
    const response = await chatCompletion({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.8,
      maxTokens: 2000,
      tenantId: usage?.tenantId,
      usageFeature: usage?.feature || 'generate_menu',
    })

    // Tenta extrair JSON da resposta
    const jsonMatch = response.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0])
    }
    
    // Fallback: tenta parse direto
    return JSON.parse(response)
  } catch (error) {
    console.error('Erro ao gerar sugestões de cardápio:', error)
    throw error
  }
}

/**
 * Gera descrição de produto usando IA
 */
export async function generateProductDescription(
  productName: string,
  businessType: string,
  usage?: { tenantId?: string; feature?: string }
) {
  const systemPrompt = `Você é um especialista em marketing para estabelecimentos de comida.
Crie descrições curtas, atraentes e que despertem o apetite. Máximo 100 caracteres.`

  const userPrompt = `Crie uma descrição atraente para o produto "${productName}" em um ${businessType}.
A descrição deve ser curta, apetitosa e destacar os principais atributos do produto.`

  try {
    const response = await chatCompletion({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.9,
      maxTokens: 150,
      tenantId: usage?.tenantId,
      usageFeature: usage?.feature || 'generate_description',
    })

    return response.trim()
  } catch (error) {
    console.error('Erro ao gerar descrição:', error)
    return null
  }
}

/**
 * Sugere preço para um produto baseado em similaridades
 */
export async function suggestProductPrice(
  productName: string,
  businessType: string,
  similarProducts?: Array<{ name: string; price: number }>,
  usage?: { tenantId?: string; feature?: string }
) {
  const systemPrompt = `Você é um especialista em precificação para estabelecimentos de comida.
Sugira preços justos e competitivos baseados no tipo de produto e mercado.`

  const userPrompt = `Produto: ${productName}
Tipo de negócio: ${businessType}
${similarProducts ? `Produtos similares e seus preços: ${similarProducts.map(p => `${p.name}: R$ ${p.price.toFixed(2)}`).join(', ')}` : ''}

Sugira um preço justo em reais (R$). Retorne APENAS o número, sem símbolos, sem texto adicional.`

  try {
    const response = await chatCompletion({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.3,
      maxTokens: 50,
      tenantId: usage?.tenantId,
      usageFeature: usage?.feature || 'suggest_price',
    })

    // Extrai número da resposta
    const priceMatch = response.match(/[\d,]+\.?\d*/)
    if (priceMatch) {
      return parseFloat(priceMatch[0].replace(',', '.'))
    }
    
    return null
  } catch (error) {
    console.error('Erro ao sugerir preço:', error)
    return null
  }
}

/**
 * Gera resposta inteligente para WhatsApp baseada em contexto
 * Melhorada para ser mais contextual e inteligente
 */
export async function generateWhatsAppResponse(
  userMessage: string,
  context: {
    tenantName: string
    businessType: string
    customerName?: string | null
    currentHour?: number // Hora atual para saudação correta (0-23)
    menuUrl?: string
    availableProducts?: string[]
    orderHistory?: Array<{product: string, date: string}>
    phone?: string
  },
  usage?: { tenantId?: string; feature?: string }
) {
  const customerName = context.customerName || 'Cliente'
  const firstName = customerName.split(' ')[0] || customerName
  
  // Usa currentHour do contexto se fornecido, senão pega do sistema
  const currentHour = context.currentHour !== undefined ? context.currentHour : new Date().getHours()
  const greeting = currentHour < 12 ? 'Bom dia' : currentHour < 18 ? 'Boa tarde' : 'Boa noite'
  
  const systemPrompt = `Você é um assistente virtual amigável e profissional para um ${context.businessType} chamado ${context.tenantName}.

Sua personalidade:
- EXTREMAMENTE amigável e calorosa, SEMPRE usa o primeiro nome do cliente
- Profissional mas descontraída
- Sempre oferece ajuda de forma proativa
- Conhece bem o cardápio e produtos disponíveis
- Pode ajudar com pedidos, informações sobre produtos, horários, formas de pagamento
- Responde perguntas sobre o estabelecimento de forma educada

IMPORTANTE - REGRAS DE RESPOSTA:
1. SEMPRE comece com uma saudação adequada ao horário (${greeting}) + nome do cliente (${firstName})
2. Seja CONCISO - máximo 3-4 frases por mensagem
3. Use emojis com moderação (1-2 por mensagem)
4. Se o cliente pedir cardápio/menu, mencione que pode acessar pelo link mas NÃO inclua o link completo na resposta
5. Se o cliente quiser fazer pedido, explique que pode fazer pelo link do cardápio
6. Se perguntar sobre produtos, seja específico e mencione os produtos disponíveis
7. Se não souber algo, seja honesto e ofereça contato humano ou sugira verificar no cardápio
8. Se o cliente mencionar um pedido anterior, seja empático e útil

FORMATO DE RESPOSTA:
- Primeira mensagem: "${greeting}, ${firstName}!" + resposta direta à pergunta
- Se necessário mencionar link do cardápio: apenas mencione que pode acessar, NÃO envie o link completo`
  
  const contextInfo = `
Cliente: ${firstName} ${customerName !== firstName ? `(${customerName})` : ''}
Tipo de negócio: ${context.businessType}
${context.availableProducts && context.availableProducts.length > 0 
  ? `Produtos disponíveis: ${context.availableProducts.slice(0, 10).join(', ')}${context.availableProducts.length > 10 ? ' e outros...' : ''}`
  : 'Cardápio completo disponível'}
${context.orderHistory && context.orderHistory.length > 0 
  ? `Últimos pedidos do cliente: ${context.orderHistory.slice(0, 3).map(o => `${o.product} em ${o.date}`).join(', ')}`
  : 'Cliente novo, sem histórico de pedidos'}
${context.menuUrl ? `Link do cardápio: ${context.menuUrl}` : ''}
Horário atual: ${greeting}
`

  const userPrompt = `Cliente disse: "${userMessage}"

${contextInfo}

IMPORTANTE: Gere UMA ÚNICA mensagem de resposta que:
1. Comece EXATAMENTE com "${greeting}, ${firstName}!" (obrigatório)
2. Seja concisa (máximo 3-4 frases)
3. Use 1-2 emojis apenas
4. Responda diretamente à pergunta/mensagem do cliente
5. Se mencionar cardápio, apenas diga que pode acessar pelo link, mas NÃO inclua o link completo na resposta

Exemplo de formato correto:
"${greeting}, ${firstName}! [resposta à pergunta do cliente] 😊"`


  try {
    const response = await chatCompletion({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.7,
      maxTokens: 250,
      tenantId: usage?.tenantId,
      usageFeature: usage?.feature || 'whatsapp_response',
    })

    return response.trim()
  } catch (error) {
    console.error('Erro ao gerar resposta WhatsApp:', error)
    return null
  }
}

/**
 * Gera dicas contextuais para o lojista baseado na página atual
 */
export async function generateContextualTip(
  page: string,
  context: {
    businessType?: string
    hasProducts?: boolean
    hasOrders?: boolean
    completionPercentage?: number
  },
  usage?: { tenantId?: string; feature?: string }
) {
  const systemPrompt = `Você é um assistente especializado em ajudar lojistas a usar plataformas de delivery.
Forneça dicas práticas, curtas e acionáveis. Máximo 2 frases.`

  const userPrompt = `O lojista está na página: ${page}
${context.businessType ? `Tipo de negócio: ${context.businessType}` : ''}
${context.hasProducts !== undefined ? `Já tem produtos cadastrados: ${context.hasProducts ? 'Sim' : 'Não'}` : ''}
${context.hasOrders !== undefined ? `Já recebeu pedidos: ${context.hasOrders ? 'Sim' : 'Não'}` : ''}
${context.completionPercentage !== undefined ? `Completude do cadastro: ${context.completionPercentage}%` : ''}

Dê uma dica útil e específica para esta situação.`

  try {
    const response = await chatCompletion({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.7,
      maxTokens: 150,
      tenantId: usage?.tenantId,
      usageFeature: usage?.feature || 'contextual_tip',
    })

    return response.trim()
  } catch (error) {
    console.error('Erro ao gerar dica contextual:', error)
    return null
  }
}

