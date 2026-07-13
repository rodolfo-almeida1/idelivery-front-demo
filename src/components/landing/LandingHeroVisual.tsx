'use client'

import Image from 'next/image'
import { Printer } from 'lucide-react'
import { LandingPhoneMockup } from '@/components/landing/LandingPhoneMockup'
import { cn } from '@/lib/utils'

const PAINEL = '/landing/hero-painel-lojista.png'
const CARDAPIO = '/landing/hero-cardapio-mobile.png'

export function LandingHeroVisual({ className }: { className?: string }) {
  return (
    <div className={cn('relative mx-auto w-full max-w-[min(100%,560px)] lg:max-w-none', className)}>
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-8 rounded-[2rem] bg-[radial-gradient(ellipse_at_50%_40%,rgba(56,189,248,0.14),transparent_55%)] blur-sm"
      />

      {/* Laptop + painel */}
      <div className="motion-safe:animate-[landing-float_5.2s_ease-in-out_infinite] relative z-[1] origin-center [perspective:1200px] sm:rotate-[-1.5deg]">
        <div className="relative rounded-[0.65rem] border border-zinc-700/80 bg-gradient-to-b from-zinc-800 to-zinc-950 p-[0.45rem] shadow-[0_40px_100px_-30px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.06)] ring-1 ring-white/5 sm:rounded-[0.75rem] sm:p-[0.55rem]">
          <div className="relative overflow-hidden rounded-md bg-black shadow-inner ring-1 ring-black/60 sm:rounded-[0.55rem]">
            <div className="relative aspect-[16/10] w-full">
              <Image
                src={PAINEL}
                alt="Painel do lojista iDelivery com PDV em colunas de pedidos"
                fill
                priority
                className="object-cover object-top"
                sizes="(max-width: 1024px) 90vw, 520px"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-white/[0.04]" />
            </div>
          </div>
          {/* Base do laptop */}
          <div className="mx-auto mt-1 h-2 w-[108%] max-w-[calc(100%+1.5rem)] rounded-b-md bg-gradient-to-b from-zinc-700 to-zinc-900 shadow-[0_12px_24px_-8px_rgba(0,0,0,0.5)] sm:h-2.5" />
        </div>
      </div>

      {/* Celular — cardápio público (composição original; espaço em relação ao texto vem do HeroSection) */}
      <div
        className="motion-safe:animate-[landing-float_5.2s_ease-in-out_infinite] absolute -right-1 bottom-[6%] z-20 w-[min(42%,200px)] drop-shadow-[0_28px_50px_rgba(0,0,0,0.55)] sm:-right-2 sm:bottom-[8%] sm:w-[min(38%,220px)] lg:right-[-4%] lg:w-[min(36%,240px)]"
        style={{ animationDelay: '0.35s' }}
      >
        <LandingPhoneMockup
          src={CARDAPIO}
          alt="Cardápio digital público no celular, com categorias e itens"
          priority
          className="max-w-none"
        />
      </div>

      {/* Impressora térmica + talão */}
      <div
        className="motion-safe:animate-[landing-float_5.2s_ease-in-out_infinite] absolute bottom-0 left-0 z-10 w-[min(34%,150px)] sm:left-1 sm:w-[min(32%,170px)] lg:left-[-2%]"
        style={{ animationDelay: '0.7s' }}
      >
        <div className="flex flex-col items-center">
          <div className="relative z-0 mb-[-2px] flex w-[88%] justify-center motion-reduce:animate-none motion-safe:animate-[landing-receipt-feed_3s_ease-in-out_infinite]">
            <div className="w-full rounded-t-sm border border-zinc-200/80 bg-white px-2.5 pb-3 pt-2 shadow-lg shadow-black/25">
              <p className="font-mono text-[7px] font-bold leading-tight text-zinc-900 sm:text-[8px]">PEDIDO #0029</p>
              <p className="mt-1 font-mono text-[6px] leading-snug text-zinc-600 sm:text-[7px]">
                1x Pizza Tradicional
                <br />
                Maria · Delivery
                <br />
                12:34
              </p>
              <div className="mt-2 h-px w-full bg-zinc-200" />
              <p className="mt-1.5 text-center font-mono text-[7px] font-semibold text-zinc-800 sm:text-[8px]">R$ 30,00</p>
            </div>
          </div>
          <div className="relative z-10 w-full rounded-lg border border-zinc-600/90 bg-gradient-to-b from-zinc-700 to-zinc-900 px-2 pb-2 pt-1.5 shadow-[0_16px_32px_-12px_rgba(0,0,0,0.65)] ring-1 ring-white/10">
            <div className="mx-auto h-1 w-[72%] rounded-full bg-black/70 shadow-inner" />
            <div className="mt-1.5 flex items-center justify-center gap-1 text-zinc-400">
              <Printer className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={2} aria-hidden />
              <span className="font-mono text-[8px] uppercase tracking-wider text-zinc-500">cozinha</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
