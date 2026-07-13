'use client'

import { useState } from 'react'
import { DollarSign, TrendingUp, TrendingDown, Minus, Loader2, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface PriceOptimizerProps {
  productId: string
  productName: string
  currentPrice: number
  onPriceUpdated?: (newPrice: number) => void
}

export function PriceOptimizer({ productId, productName, currentPrice, onPriceUpdated }: PriceOptimizerProps) {
  const [loading, setLoading] = useState(false)
  const [optimization, setOptimization] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)

  const optimizePrice = async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/ai/optimize-price', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId }),
      })

      if (!response.ok) {
        throw new Error('Erro ao otimizar preço')
      }

      const data = await response.json()
      setOptimization(data.optimization)
    } catch (err: any) {
      setError(err.message || 'Erro ao otimizar preço')
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
        <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
        <span className="text-sm text-gray-600 dark:text-gray-400">Analisando preço...</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="p-3 bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-200 dark:border-red-800">
        <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
      </div>
    )
  }

  if (!optimization) {
    return (
      <Button
        onClick={optimizePrice}
        variant="outline"
        size="sm"
        className="w-full"
      >
        <Sparkles className="h-3 w-3 mr-2" />
        Otimizar Preço com IA
      </Button>
    )
  }

  const priceChange = optimization.suggestedPrice - currentPrice
  const isIncrease = priceChange > 0
  const isDecrease = priceChange < 0

  return (
    <div className="space-y-3 p-4 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
      <div className="flex items-center justify-between">
        <h4 className="font-semibold text-gray-900 dark:text-white">Análise de Preço</h4>
        <Button
          onClick={optimizePrice}
          variant="outline"
          size="sm"
        >
          Reanalisar
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <p className="text-xs text-gray-600 dark:text-gray-400 mb-1">Preço Atual</p>
          <p className="text-lg font-bold text-gray-900 dark:text-white">
            R$ {currentPrice.toFixed(2)}
          </p>
        </div>
        <div>
          <p className="text-xs text-gray-600 dark:text-gray-400 mb-1">Preço Sugerido</p>
          <p className={`text-lg font-bold flex items-center gap-1 ${
            isIncrease ? 'text-green-600' : isDecrease ? 'text-blue-600' : 'text-gray-900 dark:text-white'
          }`}>
            {isIncrease ? <TrendingUp className="h-4 w-4" /> : isDecrease ? <TrendingDown className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
            R$ {optimization.suggestedPrice.toFixed(2)}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-500">
            {isIncrease ? '+' : ''}{optimization.priceChangePercent.toFixed(1)}%
          </p>
        </div>
      </div>

      {optimization.reasoning && (
        <div className="bg-gray-50 dark:bg-gray-700 rounded p-3">
          <p className="text-sm text-gray-700 dark:text-gray-300">{optimization.reasoning}</p>
        </div>
      )}

      {optimization.impact && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-gray-600 dark:text-gray-400">Impacto Esperado:</p>
          <div className="space-y-1 text-sm">
            {optimization.impact.revenueChange && (
              <p className="text-gray-700 dark:text-gray-300">
                💰 Receita: {optimization.impact.revenueChange}
              </p>
            )}
            {optimization.impact.salesChange && (
              <p className="text-gray-700 dark:text-gray-300">
                📦 Vendas: {optimization.impact.salesChange}
              </p>
            )}
            {optimization.impact.profitChange && (
              <p className="text-gray-700 dark:text-gray-300">
                💵 Lucro: {optimization.impact.profitChange}
              </p>
            )}
          </div>
        </div>
      )}

      {optimization.recommendation !== 'maintain' && onPriceUpdated && (
        <Button
          onClick={() => onPriceUpdated(optimization.suggestedPrice)}
          className="w-full bg-blue-500 hover:bg-blue-600 text-white"
          size="sm"
        >
          Aplicar Preço Sugerido
        </Button>
      )}
    </div>
  )
}

