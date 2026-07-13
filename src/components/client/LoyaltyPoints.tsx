'use client'

import { useState, useEffect } from 'react'
import { Gift, Star, TrendingUp } from 'lucide-react'
import { formatDate } from '@/lib/utils/format'

interface LoyaltyPointsProps {
  tenantSlug: string
}

interface LoyaltyData {
  program: {
    name: string
    pointsPerReal: number
    pointsToDiscount: number
    discountPercentage: number
  } | null
  totalPoints: number
  history: Array<{
    id: string
    points: number
    type: string
    description: string
    createdAt: string
  }>
}

export function LoyaltyPoints({ tenantSlug }: LoyaltyPointsProps) {
  const [data, setData] = useState<LoyaltyData | null>(null)
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)

  useEffect(() => {
    async function fetchLoyalty() {
      try {
        const response = await fetch(`/api/loyalty/points?tenantSlug=${tenantSlug}`)
        if (response.ok) {
          const loyaltyData = await response.json()
          setData(loyaltyData)
        }
      } catch (error) {
        console.error('Erro ao buscar pontos de fidelidade:', error)
      } finally {
        setLoading(false)
      }
    }

    fetchLoyalty()
  }, [tenantSlug])

  if (loading || !data || !data.program) {
    return null
  }

  const discountValue = Math.floor(data.totalPoints / data.program.pointsToDiscount) * data.program.discountPercentage

  return (
    <>
      <button
        onClick={() => setShowModal(true)}
        className="fixed bottom-20 right-4 bg-gradient-to-r from-blue-500 to-blue-600 text-white p-4 rounded-full shadow-lg hover:shadow-xl transition-all z-40 flex items-center gap-2"
        title="Ver pontos de fidelidade"
      >
        <Gift className="w-5 h-5" />
        <span className="font-semibold">{data.totalPoints} pts</span>
      </button>

      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold text-gray-900">Programa de Fidelidade</h2>
                <button
                  onClick={() => setShowModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  ✕
                </button>
              </div>

              {/* Resumo */}
              <div className="bg-gradient-to-r from-blue-50 to-blue-100 rounded-lg p-6 mb-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <p className="text-sm text-gray-600 mb-1">Seus Pontos</p>
                    <p className="text-4xl font-bold text-blue-600">{data.totalPoints}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-gray-600 mb-1">Desconto Disponível</p>
                    <p className="text-2xl font-bold text-blue-600">{discountValue}%</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-sm text-gray-700">
                  <TrendingUp className="w-4 h-4" />
                  <span>
                    {data.program.pointsPerReal} ponto por R$ 1,00 gasto
                  </span>
                </div>
              </div>

              {/* Regras */}
              <div className="mb-6">
                <h3 className="font-semibold text-gray-900 mb-3">Como Funciona</h3>
                <ul className="space-y-2 text-sm text-gray-600">
                  <li className="flex items-start gap-2">
                    <Star className="w-4 h-4 text-blue-500 mt-0.5 flex-shrink-0" />
                    <span>Ganhe {data.program.pointsPerReal} ponto para cada R$ 1,00 gasto</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Star className="w-4 h-4 text-blue-500 mt-0.5 flex-shrink-0" />
                    <span>
                      A cada {data.program.pointsToDiscount} pontos, ganhe {data.program.discountPercentage}% de desconto
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Star className="w-4 h-4 text-blue-500 mt-0.5 flex-shrink-0" />
                    <span>Os pontos são aplicados automaticamente no próximo pedido</span>
                  </li>
                </ul>
              </div>

              {/* Histórico */}
              {data.history.length > 0 && (
                <div>
                  <h3 className="font-semibold text-gray-900 mb-3">Histórico</h3>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {data.history.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                      >
                        <div>
                          <p className="text-sm font-medium text-gray-900">{item.description}</p>
                          <p className="text-xs text-gray-500">
                            {formatDate(item.createdAt)}
                          </p>
                        </div>
                        <span
                          className={`text-sm font-semibold ${
                            item.type === 'EARNED' ? 'text-green-600' : 'text-red-600'
                          }`}
                        >
                          {item.type === 'EARNED' ? '+' : '-'}
                          {item.points} pts
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}


