import Image from 'next/image'
import { cn } from '@/lib/utils'

type Props = {
  src: string
  alt: string
  priority?: boolean
  className?: string
}

export function LandingPhoneMockup({ src, alt, priority, className = '' }: Props) {
  return (
    <div className={cn('relative mx-auto w-full max-w-[min(100%,280px)]', className)}>
      <div
        className="relative overflow-hidden rounded-[2.25rem] border-[10px] border-slate-950 bg-slate-950 shadow-[0_32px_100px_-20px_rgba(15,23,42,0.85)] ring-1 ring-sky-400/25"
        style={{ aspectRatio: '390 / 844' }}
      >
        <Image
          src={src}
          alt={alt}
          fill
          priority={priority}
          className="object-cover object-top"
          sizes="(max-width: 768px) 85vw, 280px"
        />
      </div>
    </div>
  )
}
