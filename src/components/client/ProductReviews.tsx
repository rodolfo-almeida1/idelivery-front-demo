'use client'

import { Star } from 'lucide-react'

interface ProductReviewsProps {
  averageRating: number
  totalReviews: number
  size?: 'sm' | 'md'
}

export function ProductReviews({ averageRating, totalReviews, size = 'sm' }: ProductReviewsProps) {
  if (totalReviews === 0) {
    return null
  }

  const starSize = size === 'sm' ? 'w-3 h-3' : 'w-4 h-4'
  const textSize = size === 'sm' ? 'text-xs' : 'text-sm'

  return (
    <div className="flex items-center gap-1">
      <div className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={`${starSize} ${
              star <= Math.round(averageRating)
                ? 'fill-yellow-400 text-yellow-400'
                : 'fill-gray-200 text-gray-200'
            }`}
          />
        ))}
      </div>
      <span className={`${textSize} text-gray-600`}>
        ({totalReviews})
      </span>
    </div>
  )
}


