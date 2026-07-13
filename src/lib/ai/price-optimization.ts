/**
 * Otimização Automática de Preços com IA
 */

import { chatCompletion } from './openai'

interface ProductPriceData {
  productId: string
  name: string
  currentPrice: number
  cost?: number
  quantitySold: number
  revenue: number
  averageRating?: number
  totalReviews?: number
  similarProducts?: Array<{
    name: string
    price: number
  }>
}

interface PriceOptimization {
  currentPrice: number
  suggestedPrice: number
  priceChange: number
  priceChangePercent: number
  impact: {
    revenueChange: string
    salesChange: string
    profitChange: string
  }
  reasoning: string
  confidence: 'high' | 'medium' | 'low'
  recommendation: 'increase' | 'decrease' | 'maintain'
}

export async function optimizePriceWithAI(data: ProductPriceData): Promise<PriceOptimization> {
  const systemPrompt = `Você é um especialista em precificação para delivery e restaurantes.
Analise o produto e sugira o preço otimizado baseado em:
- Elasticidade de demanda
- Margem de lucro
- Volume de vendas
- Concorrência (se disponível)
- Avaliações e feedback

IMPORTANTE:
- Seja conservador (mudanças de 5-15% são mais seguras)
- Justifique com dados
- Considere impacto em vendas
- Retorne APENAS JSON válido, sem markdown

Formato:
{
  "currentPrice": 25.00,
  "suggestedPrice": 27.00,
  "priceChange": 2.00,
  "priceChangePercent": 8.0,
  "impact": {
    "revenueChange": "+R$ 500/semana ou -5% vendas",
    "salesChange": "Pode diminuir 5-10%",
    "profitChange": "+R$ 300/semana (margem melhor)"
  },
  "reasoning": "Explicação detalhada",
  "confidence": "high|medium|low",
  "recommendation": "increase|decrease|maintain"
}`

  const margin = data.cost ? ((data.currentPrice - data.cost) / data.currentPrice * 100) : null
  const marginText = margin ? `${margin.toFixed(1)}%` : 'desconhecida'

  const userPrompt = `Analise o preço do produto:

Nome: ${data.name}
Preço Atual: R$ ${data.currentPrice.toFixed(2)}
${data.cost ? `Custo: R$ ${data.cost.toFixed(2)}` : 'Custo: Desconhecido'}
Margem: ${marginText}
Quantidade Vendida (último período): ${data.quantitySold} unidades
Receita Total: R$ ${data.revenue.toFixed(2)}
${data.averageRating ? `Avaliação Média: ${data.averageRating.toFixed(1)}/5 (${data.totalReviews} avaliações)` : ''}

${data.similarProducts && data.similarProducts.length > 0 ? `Produtos Similares:\n${data.similarProducts.map(p => `- ${p.name}: R$ ${p.price.toFixed(2)}`).join('\n')}` : 'Nenhum produto similar para comparação'}

Sugira:
1. Preço otimizado
2. Impacto esperado (receita, vendas, lucro)
3. Justificativa baseada em dados
4. Nível de confiança`

  try {
    const response = await chatCompletion({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.5, // Mais conservador para preços
      maxTokens: 1500,
    })

    const jsonMatch = response.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0])
      // Calcula valores se não vierem
      parsed.priceChange = parsed.suggestedPrice - data.currentPrice
      parsed.priceChangePercent = (parsed.priceChange / data.currentPrice) * 100
      return parsed
    }
    
    return JSON.parse(response)
  } catch (error) {
    console.error('Erro ao otimizar preço com IA:', error)
    throw error
  }
}

