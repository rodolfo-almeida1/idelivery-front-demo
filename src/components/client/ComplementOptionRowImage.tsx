'use client'

import Image from 'next/image'
import { cn } from '@/lib/utils'

type Props = {
  imageUrl?: string | null
  /** Tamanho do thumb na linha da opção (padrão 40px). */
  size?: 'sm' | 'md'
  className?: string
}

const sizeClass = {
  sm: 'h-10 w-10',
  md: 'h-12 w-12',
} as const

/** Só renderiza quando há URL — sem placeholder de “sem foto”. */
export function ComplementOptionRowImage({ imageUrl, size = 'sm', className }: Props) {
  const src = imageUrl?.trim()
  if (!src) return null

  return (
    <div
      className={cn(
        'relative shrink-0 overflow-hidden rounded-lg',
        sizeClass[size],
        className
      )}
    >
      <Image
        src={src}
        alt=""
        fill
        className="object-cover"
        sizes={size === 'md' ? '48px' : '40px'}
      />
    </div>
  )
}
