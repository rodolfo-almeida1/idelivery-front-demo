'use client'

import { useState } from 'react'
import { Sparkles, TrendingUp, TrendingDown, AlertCircle, Lightbulb, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface SalesInsightsProps {
  period?: 'week' | 'month'
}

export function SalesInsights({ period = 'week' }: SalesInsightsProps) {
  const [loading, setLoading] = useState(false)
  const [insights, setInsights] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)

  const analyzeSales = async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/ai/sales-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ period }),
      })

      if (!response.ok) {
        throw new Error('Erro ao analisar vendas')
      }

      const data = await response.json()
      setInsights(data)
    } catch (err: any) {
      setError(err.message || 'Erro ao analisar vendas')
    } finally {
      setLoading(false)
    }
  }

  if (!insights && !loading) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="bg-blue-100 dark:bg-blue-900/30 p-2 rounded-lg">
            <Sparkles className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              Análise Inteligente de Vendas
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Obtenha insights e recomendações baseadas em seus dados
            </p>
          </div>
        </div>
        <Button
          onClick={analyzeSales}
          className="w-full bg-blue-500 hover:bg-blue-600 text-white"
        >
          <Sparkles className="h-4 w-4 mr-2" />
          Analisar Vendas com IA
        </Button>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
          <span className="ml-3 text-gray-600 dark:text-gray-400">Analisando vendas...</span>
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

  const { insights: analysis, data } = insights || {}

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-blue-100 dark:bg-blue-900/30 p-2 rounded-lg">
            <Sparkles className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              Insights de Vendas
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Período: {period === 'week' ? 'Última semana' : 'Último mês'}
            </p>
          </div>
        </div>
        <Button
          onClick={analyzeSales}
          variant="outline"
          size="sm"
        >
          Atualizar
        </Button>
      </div>

      {/* Resumo */}
      {analysis?.summary && (
        <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4 border border-blue-200 dark:border-blue-800">
          <p className="text-sm text-gray-700 dark:text-gray-300">{analysis.summary}</p>
        </div>
      )}

      {/* Recomendações */}
      {analysis?.recommendations && analysis.recommendations.length > 0 && (
        <div>
          <h4 className="font-semibold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
            <Lightbulb className="h-4 w-4 text-yellow-500" />
            Recomendações
          </h4>
          <div className="space-y-3">
            {analysis.recommendations.map((rec: any, idx: number) => (
              <div
                key={idx}
                className={`p-4 rounded-lg border ${
                  rec.priority === 'high'
                    ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800'
                    : rec.priority === 'medium'
                    ? 'bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800'
                    : 'bg-gray-50 dark:bg-gray-700 border-gray-200 dark:border-gray-600'
                }`}
              >
                <div className="flex items-start justify-between mb-2">
                  <h5 className="font-medium text-gray-900 dark:text-white">{rec.title}</h5>
                  <span className={`text-xs px-2 py-1 rounded ${
                    rec.priority === 'high'
                      ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300'
                      : rec.priority === 'medium'
                      ? 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
                  }`}>
                    {rec.priority === 'high' ? 'Alta' : rec.priority === 'medium' ? 'Média' : 'Baixa'}
                  </span>
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">{rec.description}</p>
                {rec.action && (
                  <p className="text-xs text-gray-500 dark:text-gray-500 italic">
                    💡 {rec.action}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Previsões */}
      {analysis?.predictions && analysis.predictions.length > 0 && (
        <div>
          <h4 className="font-semibold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-green-500" />
            Previsões
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {analysis.predictions.map((pred: any, idx: number) => (
              <div
                key={idx}
                className="bg-gray-50 dark:bg-gray-700 rounded-lg p-3 border border-gray-200 dark:border-gray-600"
              >
                <p className="text-xs text-gray-600 dark:text-gray-400 mb-1">{pred.metric}</p>
                <p className="text-lg font-bold text-gray-900 dark:text-white">{pred.value}</p>
                <p className="text-xs text-gray-500 dark:text-gray-500 mt-1">
                  Confiança: {pred.confidence === 'high' ? 'Alta' : pred.confidence === 'medium' ? 'Média' : 'Baixa'}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Métricas Rápidas */}
      {data && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-4 border-t border-gray-200 dark:border-gray-700">
          <div>
            <p className="text-xs text-gray-600 dark:text-gray-400">Receita Total</p>
            <p className="text-lg font-bold text-gray-900 dark:text-white">
              R$ {data.totalRevenue.toFixed(2)}
            </p>
            {data.revenueChange !== 0 && (
              <p className={`text-xs flex items-center gap-1 ${
                data.revenueChange > 0 ? 'text-green-600' : 'text-red-600'
              }`}>
                {data.revenueChange > 0 ? (
                  <TrendingUp className="h-3 w-3" />
                ) : (
                  <TrendingDown className="h-3 w-3" />
                )}
                {data.revenueChange > 0 ? '+' : ''}{data.revenueChange.toFixed(1)}%
              </p>
            )}
          </div>
          <div>
            <p className="text-xs text-gray-600 dark:text-gray-400">Total de Pedidos</p>
            <p className="text-lg font-bold text-gray-900 dark:text-white">{data.totalOrders}</p>
          </div>
          <div>
            <p className="text-xs text-gray-600 dark:text-gray-400">Ticket Médio</p>
            <p className="text-lg font-bold text-gray-900 dark:text-white">
              R$ {data.averageOrderValue.toFixed(2)}
            </p>
          </div>
          <div>
            <p className="text-xs text-gray-600 dark:text-gray-400">Tendência</p>
            <p className={`text-lg font-bold flex items-center gap-1 ${
              data.revenueTrend === 'up' ? 'text-green-600' : data.revenueTrend === 'down' ? 'text-red-600' : 'text-gray-600'
            }`}>
              {data.revenueTrend === 'up' ? (
                <>
                  <TrendingUp className="h-4 w-4" />
                  Alta
                </>
              ) : data.revenueTrend === 'down' ? (
                <>
                  <TrendingDown className="h-4 w-4" />
                  Queda
                </>
              ) : (
                'Estável'
              )}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

