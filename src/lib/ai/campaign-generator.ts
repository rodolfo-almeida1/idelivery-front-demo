/**
 * Geração Automática de Campanhas de Marketing com IA
 */

import { chatCompletion } from './openai'

interface CampaignContext {
  businessType: string
  businessName: string
  targetAudience?: 'new' | 'returning' | 'inactive' | 'all'
  goal?: 'increase_sales' | 'reactivate' | 'promote_product' | 'seasonal'
  products?: Array<{ name: string; price: number; sales: number }>
  lowSalesProducts?: string[]
  inactiveCustomers?: number
  specialDate?: string // Ex: "Dia das Mães", "Natal"
  budget?: number
}

interface GeneratedCampaign {
  title: string
  description: string
  type: 'discount' | 'combo' | 'free_delivery' | 'points' | 'seasonal'
  targetAudience: string
  message: {
    whatsapp: string
    socialMedia: string
    email?: string
  }
  coupon: {
    code?: string
    discountType: 'percentage' | 'fixed' | 'free_item'
    discountValue: number
    minOrderValue?: number
    validUntil?: string
  }
  expectedResults: {
    orders: string
    revenue: string
    roi: string
  }
  productsToPromote?: string[]
  tips: string[]
}

export async function generateCampaignWithAI(context: CampaignContext): Promise<GeneratedCampaign> {
  const systemPrompt = `Você é um especialista em marketing digital para delivery e restaurantes.
Crie campanhas efetivas, personalizadas e acionáveis.

IMPORTANTE:
- Seja criativo mas realista
- Mensagens devem ser curtas e diretas
- Considere o tipo de negócio
- Retorne APENAS JSON válido, sem markdown

Formato:
{
  "title": "Título da campanha",
  "description": "Descrição detalhada",
  "type": "discount|combo|free_delivery|points|seasonal",
  "targetAudience": "Descrição do público-alvo",
  "message": {
    "whatsapp": "Mensagem para WhatsApp (curta, com emojis)",
    "socialMedia": "Post para redes sociais",
    "email": "Assunto e corpo do e-mail"
  },
  "coupon": {
    "code": "CÓDIGO10",
    "discountType": "percentage|fixed|free_item",
    "discountValue": 10,
    "minOrderValue": 30,
    "validUntil": "2026-02-15"
  },
  "expectedResults": {
    "orders": "50-70 pedidos",
    "revenue": "R$ 2.500 - R$ 3.500",
    "roi": "3:1 (R$ 1 investido = R$ 3 retorno)"
  },
  "productsToPromote": ["Produto 1", "Produto 2"],
  "tips": ["Dica 1", "Dica 2"]
}`

  const goalText = {
    'increase_sales': 'Aumentar vendas gerais',
    'reactivate': 'Reativar clientes inativos',
    'promote_product': 'Promover produtos específicos',
    'seasonal': 'Campanha sazonal/comemorativa'
  }[context.goal || 'increase_sales']

  const userPrompt = `Crie uma campanha de marketing para:

Tipo de Negócio: ${context.businessType}
Nome: ${context.businessName}
Objetivo: ${goalText}
Público-Alvo: ${context.targetAudience === 'new' ? 'Novos clientes' : context.targetAudience === 'returning' ? 'Clientes recorrentes' : context.targetAudience === 'inactive' ? 'Clientes inativos' : 'Todos os clientes'}
${context.specialDate ? `Data Especial: ${context.specialDate}` : ''}
${context.budget ? `Orçamento: R$ ${context.budget.toFixed(2)}` : ''}

${context.lowSalesProducts && context.lowSalesProducts.length > 0 ? `Produtos com Baixa Venda (promover):\n${context.lowSalesProducts.map(p => `- ${p}`).join('\n')}` : ''}
${context.inactiveCustomers ? `Clientes Inativos: ${context.inactiveCustomers}` : ''}
${context.products && context.products.length > 0 ? `Produtos Disponíveis:\n${context.products.slice(0, 10).map(p => `- ${p.name}: R$ ${p.price.toFixed(2)} (${p.sales} vendas)`).join('\n')}` : ''}

Crie:
1. Campanha completa e acionável
2. Mensagens para WhatsApp e redes sociais
3. Cupom com código e condições
4. Previsão de resultados
5. Dicas de implementação`

  try {
    const response = await chatCompletion({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.8, // Mais criativo para campanhas
      maxTokens: 2000,
    })

    const jsonMatch = response.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0])
    }
    
    return JSON.parse(response)
  } catch (error) {
    console.error('Erro ao gerar campanha com IA:', error)
    throw error
  }
}

