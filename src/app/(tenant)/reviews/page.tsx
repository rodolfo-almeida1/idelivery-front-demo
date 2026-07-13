'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'
import { Star, MessageSquare, User } from 'lucide-react'
import { ptBR } from 'date-fns/locale'
import { formatInTimeZone } from 'date-fns-tz'
import { APP_TIME_ZONE } from '@/lib/utils/brazil-time'
import { SentimentAnalysis } from '@/components/ai/SentimentAnalysis'
import { ReviewFollowUpSettings } from '@/components/tenant/reviews/ReviewFollowUpSettings'

interface Review {
  id: string
  rating: number
  comment: string | null
  createdAt: string
  user: {
    name: string | null
    avatar: string | null
  } | null
  order: {
    orderNumber: string
    customerName: string | null
  } | null
}

export default function ReviewsPage() {
  const [reviews, setReviews] = useState<Review[]>([])
  const [averageRating, setAverageRating] = useState(0)
  const [totalReviews, setTotalReviews] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchReviews() {
      try {
        const response = await fetch('/api/tenant/reviews')
        if (response.ok) {
          const data = await response.json()
          setReviews(data.reviews)
          setAverageRating(data.averageRating)
          setTotalReviews(data.totalReviews)
        }
      } catch (error) {
        console.error('Erro ao buscar avaliações:', error)
      } finally {
        setLoading(false)
      }
    }

    fetchReviews()
  }, [])

  const renderStars = (rating: number) => {
    return (
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={`w-5 h-5 ${
              star <= rating
                ? 'fill-yellow-400 text-yellow-400'
                : 'fill-gray-200 text-gray-200'
            }`}
          />
        ))}
      </div>
    )
  }

  if (loading) {
    return (
      <div className="w-full">
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
          <p className="text-gray-500 dark:text-gray-400">Carregando avaliações...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full">
      <div className="mb-4 md:mb-6 mobile-title-padding">
        <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 dark:text-white">Avaliações</h1>
        <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1">Veja o que seus clientes estão dizendo</p>
      </div>

      <ReviewFollowUpSettings />

      {/* Análise de Sentimento com IA */}
      <div className="mb-6">
        <SentimentAnalysis />
      </div>

      {/* Resumo */}
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 mb-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
                {averageRating.toFixed(1)}
              </h2>
              <div className="flex items-center gap-2 mb-2">
                {renderStars(Math.round(averageRating))}
              </div>
              <p className="text-gray-600 dark:text-gray-400">
                Baseado em {totalReviews} {totalReviews === 1 ? 'avaliação' : 'avaliações'}
              </p>
            </div>
            <div className="text-right">
              <div className="text-4xl font-bold text-blue-600">
                {totalReviews}
              </div>
              <p className="text-gray-600 dark:text-gray-400">Total de avaliações</p>
            </div>
          </div>
        </div>

        {/* Lista de avaliações */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow">
          {reviews.length === 0 ? (
            <div className="p-12 text-center">
              <MessageSquare className="w-16 h-16 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
                Nenhuma avaliação ainda
              </h3>
              <p className="text-gray-600 dark:text-gray-400">
                Quando seus clientes avaliarem os pedidos, elas aparecerão aqui.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-200 dark:divide-gray-700">
              {reviews.map((review) => (
                <div key={review.id} className="p-6">
                  <div className="flex items-start gap-4">
                    <div className="flex-shrink-0">
                      {review.user?.avatar ? (
                        <Image
                          src={review.user.avatar}
                          alt={review.user.name || 'Cliente'}
                          width={48}
                          height={48}
                          className="w-12 h-12 rounded-full object-cover"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-900/20 flex items-center justify-center">
                          <User className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <h3 className="font-semibold text-gray-900 dark:text-white">
                            {review.user?.name || review.order?.customerName || 'Cliente'}
                          </h3>
                          {review.order && (
                            <p className="text-sm text-gray-500 dark:text-gray-400">
                              Pedido #{review.order.orderNumber}
                            </p>
                          )}
                        </div>
                        <div className="text-right">
                          {renderStars(review.rating)}
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                            {formatInTimeZone(
                              new Date(review.createdAt),
                              APP_TIME_ZONE,
                              "dd 'de' MMM 'de' yyyy",
                              { locale: ptBR }
                            )}
                          </p>
                        </div>
                      </div>
                      {review.comment && (
                        <p className="text-gray-700 dark:text-gray-300 mt-2">{review.comment}</p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
    </div>
  )
}

