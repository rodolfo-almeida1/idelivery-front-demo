'use client'

import { useState } from 'react'
import { UtensilsCrossed, Sparkles, Loader2, Plus, Minus, TrendingUp, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function MenuOptimization() {
  const [loading, setLoading] = useState(false)
  const [optimization, setOptimization] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)

  const optimizeMenu = async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/ai/optimize-menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })

      if (!response.ok) {
        throw new Error('Erro ao otimizar cardápio')
      }

      const data = await response.json()
      setOptimization(data.optimization)
    } catch (err: any) {
      setError(err.message || 'Erro ao otimizar cardápio')
    } finally {
      setLoading(false)
    }
  }

  if (!optimization && !loading) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="bg-blue-100 dark:bg-blue-900/30 p-2 rounded-lg">
            <UtensilsCrossed className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              Otimização de Cardápio
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Receba sugestões inteligentes para melhorar seu cardápio
            </p>
          </div>
        </div>
        <Button
          onClick={optimizeMenu}
          className="w-full bg-blue-500 hover:bg-blue-600 text-white"
        >
          <Sparkles className="h-4 w-4 mr-2" />
          Analisar Cardápio com IA
        </Button>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
          <span className="ml-3 text-gray-600 dark:text-gray-400">Analisando cardápio...</span>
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

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-blue-100 dark:bg-blue-900/30 p-2 rounded-lg">
            <UtensilsCrossed className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              Análise do Cardápio
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Score: {optimization.overallScore || 0}/100
            </p>
          </div>
        </div>
        <Button
          onClick={optimizeMenu}
          variant="outline"
          size="sm"
        >
          Reanalisar
        </Button>
      </div>

      {/* Resumo */}
      {optimization.summary && (
        <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4 border border-blue-200 dark:border-blue-800">
          <p className="text-sm text-gray-700 dark:text-gray-300">{optimization.summary}</p>
        </div>
      )}

      {/* Sugestões de Adicionar */}
      {optimization.suggestions?.add && optimization.suggestions.add.length > 0 && (
        <div>
          <h4 className="font-semibold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
            <Plus className="h-4 w-4 text-green-500" />
            Produtos para Adicionar
          </h4>
          <div className="space-y-2">
            {optimization.suggestions.add.map((item: any, idx: number) => (
              <div
                key={idx}
                className="bg-green-50 dark:bg-green-900/20 rounded-lg p-3 border border-green-200 dark:border-green-800"
              >
                <div className="flex items-start justify-between mb-1">
                  <div>
                    <h5 className="font-medium text-gray-900 dark:text-white">{item.product}</h5>
                    <p className="text-xs text-gray-600 dark:text-gray-400">Categoria: {item.category}</p>
                  </div>
                  {item.estimatedPrice && (
                    <span className="text-sm font-bold text-green-600 dark:text-green-400">
                      ~R$ {item.estimatedPrice.toFixed(2)}
                    </span>
                  )}
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400">{item.reason}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sugestões de Remover */}
      {optimization.suggestions?.remove && optimization.suggestions.remove.length > 0 && (
        <div>
          <h4 className="font-semibold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
            <Minus className="h-4 w-4 text-red-500" />
            Produtos para Remover
          </h4>
          <div className="space-y-2">
            {optimization.suggestions.remove.map((item: any, idx: number) => (
              <div
                key={idx}
                className={`rounded-lg p-3 border ${
                  item.impact === 'high'
                    ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800'
                    : item.impact === 'medium'
                    ? 'bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800'
                    : 'bg-gray-50 dark:bg-gray-700 border-gray-200 dark:border-gray-600'
                }`}
              >
                <div className="flex items-start justify-between mb-1">
                  <h5 className="font-medium text-gray-900 dark:text-white">{item.product}</h5>
                  <span className={`text-xs px-2 py-1 rounded ${
                    item.impact === 'high'
                      ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300'
                      : item.impact === 'medium'
                      ? 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
                  }`}>
                    {item.impact === 'high' ? 'Alto Impacto' : item.impact === 'medium' ? 'Médio Impacto' : 'Baixo Impacto'}
                  </span>
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400">{item.reason}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Combos Sugeridos */}
      {optimization.suggestions?.combos && optimization.suggestions.combos.length > 0 && (
        <div>
          <h4 className="font-semibold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-blue-500" />
            Combos Sugeridos
          </h4>
          <div className="space-y-2">
            {optimization.suggestions.combos.map((combo: any, idx: number) => (
              <div
                key={idx}
                className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-3 border border-blue-200 dark:border-blue-800"
              >
                <div className="flex items-start justify-between mb-1">
                  <div>
                    <h5 className="font-medium text-gray-900 dark:text-white">{combo.name}</h5>
                    <p className="text-xs text-gray-600 dark:text-gray-400">
                      {combo.products.join(' + ')}
                    </p>
                  </div>
                  {combo.suggestedPrice && (
                    <span className="text-sm font-bold text-blue-600 dark:text-blue-400">
                      R$ {combo.suggestedPrice.toFixed(2)}
                    </span>
                  )}
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400">{combo.reason}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Balanceamento de Categorias */}
      {optimization.categoryBalance && optimization.categoryBalance.length > 0 && (
        <div>
          <h4 className="font-semibold text-gray-900 dark:text-white mb-3">Balanceamento de Categorias</h4>
          <div className="space-y-2">
            {optimization.categoryBalance.map((cat: any, idx: number) => (
              <div
                key={idx}
                className={`p-3 rounded-lg border ${
                  cat.status === 'balanced'
                    ? 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800'
                    : 'bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <h5 className="font-medium text-gray-900 dark:text-white">{cat.category}</h5>
                  <span className={`text-xs px-2 py-1 rounded ${
                    cat.status === 'balanced'
                      ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300'
                      : 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300'
                  }`}>
                    {cat.status === 'balanced' ? 'Balanceada' : cat.status === 'too_many' ? 'Muitos Produtos' : 'Poucos Produtos'}
                  </span>
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400">{cat.recommendation}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Melhorias */}
      {optimization.improvements && optimization.improvements.length > 0 && (
        <div>
          <h4 className="font-semibold text-gray-900 dark:text-white mb-3">Melhorias Prioritárias</h4>
          <ul className="space-y-2">
            {optimization.improvements.map((improvement: string, idx: number) => (
              <li key={idx} className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-400">
                <span className="text-blue-500 mt-1">•</span>
                <span>{improvement}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

