'use client'

import { useState, useEffect } from 'react'
import { TrendingUp, DollarSign, Target, BarChart3 } from 'lucide-react'

export function ROIAnalysis() {
  const [roiData, setRoiData] = useState({
    totalInvestment: 0,
    totalRevenue: 0,
    roi: 0,
    cpa: 0,
    ltv: 0,
  })

  useEffect(() => {
    // Carregar dados de ROI
    const loadROI = async () => {
      try {
        const response = await fetch('/api/marketing/roi')
        if (response.ok) {
          const data = await response.json()
          setRoiData(data)
        }
      } catch (error) {
        console.error('Erro ao carregar ROI:', error)
      }
    }
    loadROI()
  }, [])

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">Análise de ROI</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Acompanhe o retorno sobre investimento das suas campanhas de marketing
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-900/20 dark:to-blue-800/20 p-6 rounded-lg border border-blue-200 dark:border-blue-800">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-gray-600 dark:text-gray-400">Investimento Total</h3>
            <DollarSign className="h-5 w-5 text-blue-500" />
          </div>
          <p className="text-3xl font-bold text-gray-900 dark:text-white">
            R$ {roiData.totalInvestment.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </p>
        </div>

        <div className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-900/20 dark:to-green-800/20 p-6 rounded-lg border border-green-200 dark:border-green-800">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-gray-600 dark:text-gray-400">Receita Gerada</h3>
            <TrendingUp className="h-5 w-5 text-green-500" />
          </div>
          <p className="text-3xl font-bold text-gray-900 dark:text-white">
            R$ {roiData.totalRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </p>
        </div>

        <div className="bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-900/20 dark:to-purple-800/20 p-6 rounded-lg border border-purple-200 dark:border-purple-800">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-gray-600 dark:text-gray-400">ROI</h3>
            <BarChart3 className="h-5 w-5 text-purple-500" />
          </div>
          <p className="text-3xl font-bold text-gray-900 dark:text-white">
            {roiData.roi.toFixed(1)}%
          </p>
        </div>

        <div className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-900/20 dark:to-blue-800/20 p-6 rounded-lg border border-blue-200 dark:border-blue-800">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-gray-600 dark:text-gray-400">CPA (Custo por Aquisição)</h3>
            <Target className="h-5 w-5 text-blue-500" />
          </div>
          <p className="text-3xl font-bold text-gray-900 dark:text-white">
            R$ {roiData.cpa.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </p>
        </div>
      </div>

      <div className="bg-gray-50 dark:bg-gray-900/50 p-6 rounded-lg border border-gray-200 dark:border-gray-700">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Recomendações</h3>
        <div className="space-y-2 text-sm text-gray-600 dark:text-gray-400">
          {roiData.roi > 300 ? (
            <p className="text-green-600 dark:text-green-400">
              ✅ Excelente ROI! Continue investindo neste canal.
            </p>
          ) : roiData.roi > 200 ? (
            <p className="text-blue-600 dark:text-blue-400">
              ⚡ Bom ROI. Considere aumentar o investimento.
            </p>
          ) : (
            <p className="text-blue-600 dark:text-blue-400">
              ⚠️ ROI abaixo do ideal. Revise suas campanhas e otimize.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}


