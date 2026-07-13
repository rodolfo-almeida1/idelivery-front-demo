'use client'

import { useState } from 'react'
import Image from 'next/image'
import { UtensilsCrossed } from 'lucide-react'
import { isWaiterNativeSurface, useSalaoSurface } from '@/contexts/SalaoSurfaceContext'
import { resolveProductImageUrl } from '@/lib/presencial/product-image-url'
import { cn } from '@/lib/utils'

type Props = {
  src: string | null | undefined
  alt: string
  className?: string
  /** Prioridade no app nativo (grade do cardápio). */
  eager?: boolean
}

export function SalaoCatalogProductImage({ src, alt, className, eager = false }: Props) {
  const surface = useSalaoSurface()
  const native = isWaiterNativeSurface(surface)
  const [failed, setFailed] = useState(false)
  const url = resolveProductImageUrl(src)

  if (!url || failed) {
    return (
      <div
        className={cn(
          'flex h-full w-full items-center justify-center bg-gray-200 dark:bg-gray-800',
          className
        )}
        aria-hidden
      >
        <UtensilsCrossed className="h-10 w-10 opacity-35 text-gray-400 dark:text-gray-600" />
      </div>
    )
  }

  if (native) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- WebView: <img> evita wrapper do Next Image que quebra layout
      <img
        src={url}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        className={cn('absolute inset-0 h-full w-full object-cover', className)}
        onError={() => setFailed(true)}
      />
    )
  }

  return (
    <Image
      src={url}
      alt={alt}
      fill
      sizes="(max-width: 768px) 40vw, 200px"
      className={cn('object-cover', className)}
      unoptimized
      onError={() => setFailed(true)}
    />
  )
}
