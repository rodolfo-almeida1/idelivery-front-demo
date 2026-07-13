'use client'

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { SignupForm } from './SignupForm'
import { LandingHeroVisual } from '@/components/landing/LandingHeroVisual'
import { goToLandingSection } from '@/components/landing/landing-scroll'
import { Check } from 'lucide-react'

export function HeroSection() {
  const searchParams = useSearchParams()
  const referralRef = searchParams.get('ref')
  const [showSignup, setShowSignup] = useState(false)
  const [initialData, setInitialData] = useState<{
    name?: string
    storeName?: string
    email?: string
    phone?: string
  } | null>(null)

  const bullets = [
    'Link próprio do cardápio — cliente pede pelo celular',
    'Checkout com PIX e Mercado Pago, do jeito que você configurar',
    'Agente inteligente no WhatsApp: conhece sua loja e avisa status do pedido',
    'Integração com iFood e Quero Delivery — pedidos dos marketplaces entram no mesmo fluxo do seu painel',
  ]

  return (
    <div className="bg-[#05080f] text-white">
      <section id="inicio" className="relative scroll-mt-24 overflow-x-hidden">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(100%_60%_at_50%_-10%,rgba(14,165,233,0.2),transparent)]" />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(15,23,42,0)_0%,#05080f_88%)]" />

        <div className="relative z-10 mx-auto max-w-6xl px-5 pb-16 pt-28 sm:pt-32 lg:pb-24 lg:pt-36">
          {/* Mobile: margem extra abaixo da lista para o mockup em camadas não encostar no texto; desktop inalterado */}
          <div className="grid grid-cols-1 items-center gap-x-12 gap-y-5 max-lg:gap-y-4 lg:grid-cols-2 lg:gap-y-16 lg:gap-x-16">
            <div className="relative z-20 min-w-0 text-center max-lg:mb-32 lg:text-left">
              <p className="animate-fade-in-up text-sm font-semibold tracking-wide text-sky-400/90">iDelivery</p>
              <h1 className="animate-fade-in-up-delay mt-2 text-4xl font-bold leading-[1.12] tracking-tight sm:text-5xl lg:text-[3.25rem]">
                <span className="block text-white">Menos ferramenta espalhada.</span>
                <span className="mt-2 block text-zinc-400">Mais pedido fechado.</span>
              </h1>
              <p className="animate-fade-in-up-delay-2 mx-auto mt-6 max-w-lg text-lg text-zinc-400 lg:mx-0">
                Tudo o que o dono de delivery precisa num fluxo só: cardápio, checkout e conversa no WhatsApp com
                contexto da sua operação.
              </p>
              <ul className="animate-fade-in-up-delay-3 mx-auto mt-8 max-w-lg space-y-3 text-left text-zinc-300 lg:mx-0">
                {bullets.map((line) => (
                  <li key={line} className="flex gap-3 text-sm sm:text-base">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-sky-400">
                      <Check className="h-3 w-3" strokeWidth={3} />
                    </span>
                    {line}
                  </li>
                ))}
              </ul>
              <div className="animate-fade-in-up-delay-3 mt-10 hidden flex-wrap justify-center gap-3 lg:flex lg:justify-start">
                <button
                  type="button"
                  onClick={() => goToLandingSection('cadastro')}
                  className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-sky-900/30 transition-transform hover:from-sky-400 hover:to-blue-500 active:scale-[0.98] sm:text-base"
                >
                  Criar minha loja
                </button>
                <button
                  type="button"
                  onClick={() => goToLandingSection('plataforma')}
                  className="rounded-xl border border-zinc-600 px-6 py-3 text-sm font-semibold text-zinc-200 transition-transform hover:border-zinc-500 hover:bg-white/5 active:scale-[0.98] sm:text-base"
                >
                  Ver a plataforma
                </button>
              </div>
            </div>

            <div className="relative z-0 flex min-h-[260px] justify-center pb-2 sm:min-h-[300px] lg:min-h-0 lg:justify-end lg:pb-0">
              <LandingHeroVisual className="lg:mr-[-0.5rem]" />
            </div>
          </div>
          <div className="mt-8 flex flex-wrap justify-center gap-3 lg:hidden">
            <button
              type="button"
              onClick={() => goToLandingSection('cadastro')}
              className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-sky-900/30 transition-transform hover:from-sky-400 hover:to-blue-500 active:scale-[0.98] sm:text-base"
            >
              Criar minha loja
            </button>
            <button
              type="button"
              onClick={() => goToLandingSection('plataforma')}
              className="rounded-xl border border-zinc-600 px-6 py-3 text-sm font-semibold text-zinc-200 transition-transform hover:border-zinc-500 hover:bg-white/5 active:scale-[0.98] sm:text-base"
            >
              Ver a plataforma
            </button>
          </div>
        </div>
      </section>

      <section id="cadastro" className="scroll-mt-24 border-t border-white/5 bg-black/20 py-16 md:py-20">
        <div className="animate-fade-in-up mx-auto max-w-lg px-5">
          <div className="rounded-2xl border border-white/[0.08] bg-zinc-900/40 p-6 shadow-[0_24px_80px_-24px_rgba(0,0,0,0.55)] backdrop-blur-md md:p-8">
            <h2 className="text-center text-2xl font-bold text-white md:text-3xl">Comece com 7 dias grátis</h2>
            <p className="mt-2 text-center text-sm text-zinc-500">
              Nome, loja, e-mail e WhatsApp — depois você confirma senha, endereço e dados do negócio em poucos passos.
            </p>
            <form
              className="mt-8 space-y-4"
              onSubmit={(e) => {
                e.preventDefault()
                const formData = new FormData(e.currentTarget)
                setInitialData({
                  name: String(formData.get('name') || ''),
                  email: String(formData.get('email') || ''),
                  storeName: String(formData.get('storeName') || ''),
                  phone: String(formData.get('phone') || ''),
                })
                setShowSignup(true)
              }}
            >
              <input
                name="name"
                required
                placeholder="Seu nome"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-900/80 px-4 py-3 text-white placeholder-zinc-500 outline-none ring-sky-500/30 focus:border-sky-500 focus:ring-2"
              />
              <input
                name="storeName"
                required
                placeholder="Nome da loja"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-900/80 px-4 py-3 text-white placeholder-zinc-500 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30"
              />
              <input
                name="email"
                type="email"
                required
                placeholder="E-mail"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-900/80 px-4 py-3 text-white placeholder-zinc-500 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30"
              />
              <input
                name="phone"
                type="tel"
                required
                placeholder="WhatsApp"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-900/80 px-4 py-3 text-white placeholder-zinc-500 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 py-3.5 text-base font-bold text-white transition hover:from-sky-400 hover:to-blue-500"
              >
                Continuar
              </button>
              <p className="text-center text-xs text-zinc-600">Sem cartão nesta etapa · cancele quando quiser</p>
            </form>
          </div>
        </div>
      </section>

      {showSignup ? (
        <SignupForm
          variant="trial"
          initialPlan="GROWTH_monthly"
          initialData={initialData ?? undefined}
          referralCodeFromUrl={referralRef}
          onClose={() => {
            setShowSignup(false)
            setInitialData(null)
          }}
        />
      ) : null}
    </div>
  )
}
