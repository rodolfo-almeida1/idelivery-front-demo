'use client'

import Image from 'next/image'
import { Sparkles, ImageIcon, Wand2, Wallet } from 'lucide-react'
import { LandingPhoneMockup } from '@/components/landing/LandingPhoneMockup'
import { goToLandingSection } from '@/components/landing/landing-scroll'
import { cn } from '@/lib/utils'

const STUDIO_DESKTOP = '/landing/studio-desktop.png'
const STUDIO_MOBILE = '/landing/studio-mobile.png'

const highlights = [
  {
    icon: Wand2,
    title: 'Assistente que conhece seu cardápio',
    text: 'Sugestões e artes alinhadas aos produtos, preços e identidade da sua loja — sem retrabalho.',
  },
  {
    icon: ImageIcon,
    title: 'Imagens para promoções e redes',
    text: 'Criativos profissionais a partir do que você já vende: destaque ofertas e campanhas em poucos cliques.',
  },
  {
    icon: Wallet,
    title: 'Menos custo, mais agilidade',
    text: 'Reduza dependência de designer e fotógrafo para peças do dia a dia; você gera quando precisar, direto no painel.',
  },
]

export function StudioSection({ className }: { className?: string }) {
  return (
    <section
      id="studio"
      className={cn(
        'relative scroll-mt-24 overflow-hidden border-t border-zinc-800/80 bg-[#05080f] py-20 md:py-28',
        className
      )}
    >
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute right-0 top-1/4 h-80 w-80 rounded-full bg-violet-600/15 blur-3xl" />
        <div className="absolute bottom-0 left-1/4 h-72 w-72 rounded-full bg-fuchsia-600/10 blur-3xl" />
      </div>

      <div className="relative z-10 mx-auto max-w-6xl px-5">
        <div className="grid items-center gap-10 max-lg:gap-y-12 lg:grid-cols-2 lg:gap-16 lg:gap-y-14">
          <div className="relative z-20 order-1 min-w-0 text-center max-lg:pb-2 lg:text-left">
            <p className="inline-flex items-center gap-2 text-sm font-semibold tracking-wide text-violet-300/95">
              <Sparkles className="h-4 w-4 shrink-0 text-violet-400" aria-hidden />
              Novo no painel
            </p>
            <h2 className="mt-3 text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl lg:text-[2.35rem]">
              <span className="bg-gradient-to-r from-violet-200 via-white to-fuchsia-200 bg-clip-text text-transparent">
                Studio AI
              </span>
              <span className="mt-2 block text-zinc-400">Artes e criativos sem sair do iDelivery</span>
            </h2>
            <p className="mx-auto mt-5 max-w-lg text-base leading-relaxed text-zinc-400 lg:mx-0 lg:text-lg">
              Ferramenta integrada ao seu painel: um assistente que já entende seu cardápio e gera imagens para
              promoções, produtos e campanhas — com a cara da sua marca e sem perder tempo com briefing do zero.
            </p>

            <ul className="mx-auto mt-8 max-w-lg space-y-5 text-left lg:mx-0">
              {highlights.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex gap-4">
                  <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-500/25 bg-violet-500/10 text-violet-300">
                    <Icon className="h-5 w-5" strokeWidth={2} aria-hidden />
                  </span>
                  <span>
                    <span className="block font-semibold text-zinc-100">{title}</span>
                    <span className="mt-1 block text-sm leading-relaxed text-zinc-500">{text}</span>
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-10 flex flex-wrap justify-center gap-3 lg:justify-start">
              <button
                type="button"
                onClick={() => goToLandingSection('cadastro')}
                className="rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-950/40 transition hover:from-violet-400 hover:to-fuchsia-500 active:scale-[0.98] sm:text-base"
              >
                Começar com teste grátis
              </button>
              <button
                type="button"
                onClick={() => goToLandingSection('plataforma')}
                className="rounded-xl border border-zinc-600 px-6 py-3 text-sm font-semibold text-zinc-200 transition hover:border-zinc-500 hover:bg-white/5 active:scale-[0.98] sm:text-base"
              >
                Ver a plataforma
              </button>
            </div>
            <p className="mt-4 hidden text-xs text-zinc-600 lg:block lg:text-left">
              Studio disponível após login no painel do lojista, conforme seu plano.
            </p>
          </div>

          <div className="relative z-10 order-2 flex justify-center max-lg:mt-12 max-lg:pb-14 sm:max-lg:mt-14 sm:max-lg:pb-16">
            <div className="relative w-full max-w-[min(100%,520px)] max-lg:pb-8 sm:max-lg:pb-10">
              <div
                aria-hidden
                className="pointer-events-none absolute -inset-6 rounded-[2rem] bg-[radial-gradient(ellipse_at_50%_35%,rgba(167,139,250,0.2),transparent_60%)] blur-sm"
              />

              <div className="motion-safe:animate-[landing-float_5.4s_ease-in-out_infinite] relative z-[1] sm:rotate-[-1deg]">
                <div className="relative rounded-[0.65rem] border border-zinc-700/80 bg-gradient-to-b from-zinc-800 to-zinc-950 p-[0.45rem] shadow-[0_40px_100px_-28px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.06)] ring-1 ring-violet-500/15 sm:rounded-[0.75rem] sm:p-[0.5rem]">
                  <div className="relative overflow-hidden rounded-md bg-black shadow-inner ring-1 ring-black/60 sm:rounded-[0.5rem]">
                    <div className="relative aspect-[16/10] w-full">
                      <Image
                        src={STUDIO_DESKTOP}
                        alt="Studio by iDelivery no computador: lista de projetos e artes geradas por IA"
                        fill
                        className="object-cover object-top"
                        sizes="(max-width: 1024px) 92vw, 520px"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-violet-500/[0.06]" />
                    </div>
                  </div>
                  <div className="mx-auto mt-1 h-2 w-[106%] max-w-[calc(100%+1.25rem)] rounded-b-md bg-gradient-to-b from-zinc-700 to-zinc-900 shadow-[0_14px_28px_-10px_rgba(0,0,0,0.55)] sm:h-2.5" />
                </div>
              </div>

              <div
                className="motion-safe:animate-[landing-float_5.4s_ease-in-out_infinite] absolute -right-1 z-20 w-[min(44%,210px)] drop-shadow-[0_28px_48px_rgba(0,0,0,0.6)] max-lg:bottom-1 sm:-right-2 sm:max-lg:bottom-2 sm:w-[min(40%,230px)] lg:-bottom-2 lg:-right-[2%]"
                style={{ animationDelay: '0.4s' }}
              >
                <LandingPhoneMockup
                  src={STUDIO_MOBILE}
                  alt="Studio AI no celular: feed de artes e criativos no painel iDelivery"
                  className="max-w-none"
                />
              </div>
            </div>
          </div>

          <p className="order-3 mt-3 text-center text-xs text-zinc-600 lg:hidden">
            Studio disponível após login no painel do lojista, conforme seu plano.
          </p>
        </div>
      </div>
    </section>
  )
}
