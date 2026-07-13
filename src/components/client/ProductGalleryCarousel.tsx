'use client'

import Image from 'next/image'
import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

type Props = {
  images: string[]
  alt: string
  className?: string
  imageClassName?: string
  overlayClassName?: string
}

export function ProductGalleryCarousel({
  images,
  alt,
  className,
  imageClassName = 'h-52 sm:h-60',
  overlayClassName,
}: Props) {
  const slides = images.filter(Boolean)
  const [index, setIndex] = useState(0)

  useEffect(() => {
    setIndex(0)
  }, [images.join('|')])

  const go = useCallback(
    (delta: number) => {
      if (slides.length <= 1) return
      setIndex((prev) => (prev + delta + slides.length) % slides.length)
    },
    [slides.length]
  )

  if (slides.length === 0) return null

  const current = slides[index] ?? slides[0]

  return (
    <div className={cn('relative w-full overflow-hidden bg-slate-100', imageClassName, className)}>
      <div className="absolute inset-0 animate-pulse bg-slate-200" />
      <Image
        key={current}
        src={current}
        alt={alt}
        fill
        sizes="100vw"
        className="object-cover"
        priority={index === 0}
      />
      {overlayClassName ? <div className={cn('absolute inset-0', overlayClassName)} /> : null}

      {slides.length > 1 ? (
        <>
          <button
            type="button"
            onClick={() => go(-1)}
            className="absolute left-3 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition hover:bg-black/60"
            aria-label="Foto anterior"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => go(1)}
            className="absolute right-3 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition hover:bg-black/60"
            aria-label="Próxima foto"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
          <div className="absolute bottom-3 left-0 right-0 z-10 flex justify-center gap-1.5">
            {slides.map((slide, i) => (
              <button
                key={`${slide}-${i}`}
                type="button"
                onClick={() => setIndex(i)}
                className={cn(
                  'h-1.5 rounded-full transition-all',
                  i === index ? 'w-5 bg-white' : 'w-1.5 bg-white/50'
                )}
                aria-label={`Foto ${i + 1}`}
              />
            ))}
          </div>
        </>
      ) : null}
    </div>
  )
}
