/**
 * Análise de Sentimento e Feedback Automático com IA
 */

import { chatCompletion } from './openai'

interface ReviewData {
  reviews: Array<{
    rating: number
    comment?: string
    productName?: string
    date: string
  }>
  totalReviews: number
  averageRating: number
}

interface SentimentAnalysis {
  overallSentiment: 'positive' | 'neutral' | 'negative'
  satisfactionScore: number // 0-100
  summary: string
  topComplaints: Array<{
    topic: string
    frequency: number
    examples: string[]
  }>
  topPraises: Array<{
    topic: string
    frequency: number
    examples: string[]
  }>
  recommendations: Array<{
    priority: 'high' | 'medium' | 'low'
    issue: string
    suggestion: string
  }>
  trends: {
    improving: string[]
    declining: string[]
  }
}

export async function analyzeSentimentWithAI(data: ReviewData): Promise<SentimentAnalysis> {
  const systemPrompt = `Você é um especialista em análise de sentimento e feedback de clientes.
Analise reviews e identifique:
- Sentimento geral
- Principais elogios e reclamações
- Tendências (melhorando ou piorando)
- Recomendações acionáveis

IMPORTANTE:
- Seja específico e acionável
- Priorize por frequência e impacto
- Use exemplos reais dos reviews
- Retorne APENAS JSON válido, sem markdown

Formato:
{
  "overallSentiment": "positive|neutral|negative",
  "satisfactionScore": 85,
  "summary": "Resumo em 2-3 frases",
  "topComplaints": [
    {
      "topic": "Tema da reclamação",
      "frequency": 15,
      "examples": ["Exemplo 1", "Exemplo 2"]
    }
  ],
  "topPraises": [
    {
      "topic": "Tema do elogio",
      "frequency": 20,
      "examples": ["Exemplo 1", "Exemplo 2"]
    }
  ],
  "recommendations": [
    {
      "priority": "high|medium|low",
      "issue": "Problema identificado",
      "suggestion": "Sugestão de melhoria"
    }
  ],
  "trends": {
    "improving": ["Aspectos melhorando"],
    "declining": ["Aspectos piorando"]
  }
}`

  // Prepara amostra de reviews para análise
  const reviewsSample = data.reviews
    .filter(r => r.comment && r.comment.length > 10)
    .slice(0, 50) // Limita para não exceder tokens
    .map(r => `⭐ ${r.rating}/5 - ${r.comment}${r.productName ? ` (Produto: ${r.productName})` : ''}`)
    .join('\n')

  const userPrompt = `Analise os seguintes reviews:

Total de Reviews: ${data.totalReviews}
Avaliação Média: ${data.averageRating.toFixed(1)}/5

Reviews (amostra):
${reviewsSample || 'Nenhum comentário disponível, apenas avaliações numéricas'}

Forneça:
1. Sentimento geral e score de satisfação
2. Top 3-5 reclamações mais frequentes
3. Top 3-5 elogios mais frequentes
4. Recomendações prioritárias de melhoria
5. Tendências (o que está melhorando/piorando)`

  try {
    const response = await chatCompletion({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.7,
      maxTokens: 2000,
    })

    const jsonMatch = response.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0])
    }
    
    return JSON.parse(response)
  } catch (error) {
    console.error('Erro ao analisar sentimento com IA:', error)
    throw error
  }
}

