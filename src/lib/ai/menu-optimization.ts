/**
 * Sugestões Inteligentes de Cardápio com IA
 */

import { chatCompletion } from './openai'

interface MenuData {
  businessType: string
  categories: Array<{
    name: string
    productCount: number
  }>
  products: Array<{
    name: string
    category: string
    price: number
    sales: number
    lastSale?: string
    isActive: boolean
  }>
  topProducts: string[]
  lowSalesProducts: string[]
  averagePrice: number
}

interface MenuOptimization {
  summary: string
  suggestions: {
    add: Array<{
      product: string
      category: string
      reason: string
      estimatedPrice?: number
    }>
    remove: Array<{
      product: string
      reason: string
      impact: 'low' | 'medium' | 'high'
    }>
    promote: Array<{
      product: string
      reason: string
      action: string
    }>
    combos: Array<{
      products: string[]
      name: string
      reason: string
      suggestedPrice?: number
    }>
  }
  categoryBalance: Array<{
    category: string
    status: 'balanced' | 'too_many' | 'too_few'
    recommendation: string
  }>
  overallScore: number // 0-100
  improvements: string[]
}

export async function optimizeMenuWithAI(data: MenuData): Promise<MenuOptimization> {
  const systemPrompt = `Você é um especialista em otimização de cardápios para delivery e restaurantes.
Analise o cardápio e sugira melhorias baseadas em:
- Balanceamento de categorias
- Produtos que não vendem
- Oportunidades de combos
- Produtos que faltam
- Preços adequados

IMPORTANTE:
- Seja prático e acionável
- Considere o tipo de negócio
- Justifique todas as sugestões
- Retorne APENAS JSON válido, sem markdown

Formato:
{
  "summary": "Resumo geral do cardápio",
  "suggestions": {
    "add": [
      {
        "product": "Nome do produto",
        "category": "Categoria",
        "reason": "Por que adicionar",
        "estimatedPrice": 25.00
      }
    ],
    "remove": [
      {
        "product": "Nome do produto",
        "reason": "Por que remover",
        "impact": "low|medium|high"
      }
    ],
    "promote": [
      {
        "product": "Nome do produto",
        "reason": "Por que promover",
        "action": "Ação sugerida"
      }
    ],
    "combos": [
      {
        "products": ["Produto 1", "Produto 2"],
        "name": "Nome do combo",
        "reason": "Por que criar",
        "suggestedPrice": 35.00
      }
    ]
  },
  "categoryBalance": [
    {
      "category": "Nome",
      "status": "balanced|too_many|too_few",
      "recommendation": "Recomendação"
    }
  ],
  "overallScore": 75,
  "improvements": ["Melhoria 1", "Melhoria 2"]
}`

  const activeProducts = data.products.filter(p => p.isActive)
  const inactiveProducts = data.products.filter(p => !p.isActive)
  const lowSales = data.products.filter(p => p.sales < 5 && p.isActive)

  const userPrompt = `Analise o cardápio:

Tipo de Negócio: ${data.businessType}
Total de Produtos Ativos: ${activeProducts.length}
Total de Produtos Inativos: ${inactiveProducts.length}
Preço Médio: R$ ${data.averagePrice.toFixed(2)}

Categorias:
${data.categories.map(c => `- ${c.name}: ${c.productCount} produtos`).join('\n')}

Top 5 Produtos Mais Vendidos:
${data.topProducts.map((p, i) => `${i + 1}. ${p}`).join('\n')}

Produtos com Baixa Venda (< 5 vendas):
${lowSales.length > 0 ? lowSales.map(p => `- ${p.name} (${p.sales} vendas)${p.lastSale ? ` - Última venda: ${p.lastSale}` : ' - Nunca vendido'}`).join('\n') : 'Nenhum'}

Produtos Inativos:
${inactiveProducts.length > 0 ? inactiveProducts.map(p => `- ${p.name}`).join('\n') : 'Nenhum'}

Forneça:
1. Resumo geral do cardápio
2. Produtos para adicionar (o que falta)
3. Produtos para remover (não vendem)
4. Produtos para promover
5. Combos sugeridos
6. Balanceamento de categorias
7. Score geral (0-100)
8. Melhorias prioritárias`

  try {
    const response = await chatCompletion({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.7,
      maxTokens: 2500,
    })

    const jsonMatch = response.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0])
    }
    
    return JSON.parse(response)
  } catch (error) {
    console.error('Erro ao otimizar cardápio com IA:', error)
    throw error
  }
}

