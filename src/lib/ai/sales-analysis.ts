/**
 * Análise Inteligente de Vendas e Recomendações com IA
 */

import { chatCompletion } from './openai'

interface SalesData {
  totalRevenue: number
  totalOrders: number
  averageOrderValue: number
  topProducts: Array<{ name: string; quantity: number; revenue: number }>
  lowStockProducts: Array<{ name: string; stock: number }>
  productsTogether: Array<{ product1: string; product2: string; frequency: number }>
  revenueTrend: 'up' | 'down' | 'stable'
  revenueChange: number
  period: 'week' | 'month'
}

interface SalesInsight {
  summary: string
  recommendations: Array<{
    type: 'stock' | 'promotion' | 'combo' | 'price' | 'general'
    priority: 'high' | 'medium' | 'low'
    title: string
    description: string
    action?: string
  }>
  predictions: Array<{
    metric: string
    value: string
    confidence: 'high' | 'medium' | 'low'
  }>
}

export async function analyzeSalesWithAI(data: SalesData): Promise<SalesInsight> {
  const systemPrompt = `Você é um analista de negócios especializado em delivery e restaurantes.
Analise os dados de vendas e forneça insights acionáveis, recomendações práticas e previsões.

IMPORTANTE:
- Seja específico e acionável
- Priorize recomendações por impacto
- Use dados reais para justificar sugestões
- Retorne APENAS JSON válido, sem markdown

Formato:
{
  "summary": "Resumo executivo em 2-3 frases",
  "recommendations": [
    {
      "type": "stock|promotion|combo|price|general",
      "priority": "high|medium|low",
      "title": "Título curto",
      "description": "Descrição detalhada",
      "action": "Ação específica sugerida"
    }
  ],
  "predictions": [
    {
      "metric": "Nome da métrica",
      "value": "Valor previsto",
      "confidence": "high|medium|low"
    }
  ]
}`

  const userPrompt = `Analise os seguintes dados de vendas:

Período: ${data.period === 'week' ? 'Última semana' : 'Último mês'}
Receita Total: R$ ${data.totalRevenue.toFixed(2)}
Total de Pedidos: ${data.totalOrders}
Ticket Médio: R$ ${data.averageOrderValue.toFixed(2)}
Tendência de Receita: ${data.revenueTrend === 'up' ? 'Alta' : data.revenueTrend === 'down' ? 'Queda' : 'Estável'} (${data.revenueChange > 0 ? '+' : ''}${data.revenueChange.toFixed(1)}%)

Top 5 Produtos Mais Vendidos:
${data.topProducts.map((p, i) => `${i + 1}. ${p.name} - ${p.quantity} unidades - R$ ${p.revenue.toFixed(2)}`).join('\n')}

${data.lowStockProducts.length > 0 ? `Produtos com Estoque Baixo:\n${data.lowStockProducts.map(p => `- ${p.name} (${p.stock} unidades)`).join('\n')}` : 'Nenhum produto com estoque baixo'}

${data.productsTogether.length > 0 ? `Produtos Frequentemente Comprados Juntos:\n${data.productsTogether.map(p => `- ${p.product1} + ${p.product2} (${p.frequency} vezes)`).join('\n')}` : 'Nenhum padrão de compra conjunto identificado'}

Forneça:
1. Resumo executivo da situação
2. 3-5 recomendações prioritárias e acionáveis
3. 2-3 previsões para o próximo período`

  try {
    const response = await chatCompletion({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.7,
      maxTokens: 2000,
    })

    // Extrai JSON da resposta
    const jsonMatch = response.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0])
    }
    
    return JSON.parse(response)
  } catch (error) {
    console.error('Erro ao analisar vendas com IA:', error)
    throw error
  }
}

