'use client'

import { useState } from 'react'
import { MessageSquare, TrendingUp, TrendingDown, AlertCircle, Loader2, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function SentimentAnalysis() {
  const [loading, setLoading] = useState(false)
  const [analysis, setAnalysis] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)

  const analyzeSentiment = async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/ai/sentiment-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })

      if (!response.ok) {
        throw new Error('Erro ao analisar sentimentos')
      }

      const data = await response.json()
      setAnalysis(data.analysis || data)
    } catch (err: any) {
      setError(err.message || 'Erro ao analisar sentimentos')
    } finally {
      setLoading(false)
    }
  }

  if (!analysis && !loading) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="bg-blue-100 dark:bg-blue-900/30 p-2 rounded-lg">
            <MessageSquare className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              Análise de Sentimento
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Analise feedback e reviews dos clientes
            </p>
          </div>
        </div>
        <Button
          onClick={analyzeSentiment}
          className="w-full bg-blue-500 hover:bg-blue-600 text-white"
        >
          <Sparkles className="h-4 w-4 mr-2" />
          Analisar Reviews com IA
        </Button>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
          <span className="ml-3 text-gray-600 dark:text-gray-400">Analisando reviews...</span>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-red-200 dark:border-red-800 p-6">
        <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
          <AlertCircle className="h-5 w-5" />
          <span>{error}</span>
        </div>
      </div>
    )
  }

  const sentiment = (analysis.overallSentiment || 'neutral') as 'positive' | 'neutral' | 'negative'
  const sentimentColor = {
    positive: 'text-green-600 dark:text-green-400',
    neutral: 'text-yellow-600 dark:text-yellow-400',
    negative: 'text-red-600 dark:text-red-400',
  }[sentiment]

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-blue-100 dark:bg-blue-900/30 p-2 rounded-lg">
            <MessageSquare className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              Análise de Sentimento
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Baseado em reviews dos clientes
            </p>
          </div>
        </div>
        <Button
          onClick={analyzeSentiment}
          variant="outline"
          size="sm"
        >
          Atualizar
        </Button>
      </div>

      {/* Score de Satisfação */}
      <div className="bg-gradient-to-r from-blue-50 to-blue-100 dark:from-blue-900/20 dark:to-blue-800/20 rounded-lg p-4 border border-blue-200 dark:border-blue-800">
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Score de Satisfação</p>
          <p className={`text-3xl font-bold ${sentimentColor}`}>
            {analysis.satisfactionScore || 0}/100
          </p>
        </div>
        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
          <div
            className="bg-blue-500 h-2 rounded-full transition-all"
            style={{ width: `${analysis.satisfactionScore || 0}%` }}
          />
        </div>
        <p className={`text-sm mt-2 ${sentimentColor} font-medium`}>
          Sentimento: {sentiment === 'positive' ? 'Positivo' : sentiment === 'negative' ? 'Negativo' : 'Neutro'}
        </p>
      </div>

      {/* Resumo */}
      {analysis.summary && (
        <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4">
          <p className="text-sm text-gray-700 dark:text-gray-300">{analysis.summary}</p>
        </div>
      )}

      {/* Top Reclamações */}
      {analysis.topComplaints && analysis.topComplaints.length > 0 && (
        <div>
          <h4 className="font-semibold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-500" />
            Principais Reclamações
          </h4>
          <div className="space-y-3">
            {analysis.topComplaints.map((complaint: any, idx: number) => (
              <div
                key={idx}
                className="bg-red-50 dark:bg-red-900/20 rounded-lg p-3 border border-red-200 dark:border-red-800"
              >
                <div className="flex items-start justify-between mb-2">
                  <h5 className="font-medium text-gray-900 dark:text-white">{complaint.topic}</h5>
                  <span className="text-xs bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 px-2 py-1 rounded">
                    {complaint.frequency} vezes
                  </span>
                </div>
                {complaint.examples && complaint.examples.length > 0 && (
                  <div className="mt-2">
                    <p className="text-xs text-gray-600 dark:text-gray-400 mb-1">Exemplos:</p>
                    <ul className="text-xs text-gray-700 dark:text-gray-300 space-y-1">
                      {complaint.examples.slice(0, 2).map((ex: string, i: number) => (
                        <li key={i} className="italic">&quot;{ex}&quot;</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Top Elogios */}
      {analysis.topPraises && analysis.topPraises.length > 0 && (
        <div>
          <h4 className="font-semibold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-green-500" />
            Principais Elogios
          </h4>
          <div className="space-y-3">
            {analysis.topPraises.map((praise: any, idx: number) => (
              <div
                key={idx}
                className="bg-green-50 dark:bg-green-900/20 rounded-lg p-3 border border-green-200 dark:border-green-800"
              >
                <div className="flex items-start justify-between mb-2">
                  <h5 className="font-medium text-gray-900 dark:text-white">{praise.topic}</h5>
                  <span className="text-xs bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 px-2 py-1 rounded">
                    {praise.frequency} vezes
                  </span>
                </div>
                {praise.examples && praise.examples.length > 0 && (
                  <div className="mt-2">
                    <p className="text-xs text-gray-600 dark:text-gray-400 mb-1">Exemplos:</p>
                    <ul className="text-xs text-gray-700 dark:text-gray-300 space-y-1">
                      {praise.examples.slice(0, 2).map((ex: string, i: number) => (
                        <li key={i} className="italic">&quot;{ex}&quot;</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recomendações */}
      {analysis.recommendations && analysis.recommendations.length > 0 && (
        <div>
          <h4 className="font-semibold text-gray-900 dark:text-white mb-3">Recomendações de Melhoria</h4>
          <div className="space-y-2">
            {analysis.recommendations.map((rec: any, idx: number) => (
              <div
                key={idx}
                className={`p-3 rounded-lg border ${
                  rec.priority === 'high'
                    ? 'bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800'
                    : 'bg-gray-50 dark:bg-gray-700 border-gray-200 dark:border-gray-600'
                }`}
              >
                <div className="flex items-start justify-between mb-1">
                  <h5 className="font-medium text-gray-900 dark:text-white">{rec.issue}</h5>
                  {rec.priority === 'high' && (
                    <span className="text-xs bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300 px-2 py-1 rounded">
                      Alta Prioridade
                    </span>
                  )}
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400">{rec.suggestion}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

