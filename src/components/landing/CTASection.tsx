'use client'

import Link from 'next/link'
import { goToLandingSection } from '@/components/landing/landing-scroll'

export function CTASection() {
  return (
    <section className="relative overflow-hidden border-t border-zinc-800/80 bg-[#05080f] py-16 md:py-20">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute bottom-0 left-1/2 h-40 w-[min(90%,480px)] -translate-x-1/2 rounded-full bg-sky-500/10 blur-3xl" />
      </div>

      <div className="animate-fade-in-up relative mx-auto flex max-w-3xl flex-col items-center gap-5 px-5 text-center">
        <h2 className="text-xl font-bold text-white md:text-2xl">Quer ver na sua loja?</h2>
        <p className="text-sm text-zinc-500">7 dias grátis · configure em minutos</p>
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => goToLandingSection('cadastro')}
            className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-10 py-3.5 text-sm font-semibold text-white shadow-lg shadow-sky-900/30 transition-transform hover:from-sky-400 hover:to-blue-500 active:scale-[0.97]"
          >
            Abrir cadastro
          </button>
          <button
            type="button"
            onClick={() => goToLandingSection('planos')}
            className="rounded-xl border border-zinc-600 px-8 py-3.5 text-sm font-semibold text-zinc-200 transition hover:border-zinc-500 hover:bg-white/5"
          >
            Ver planos
          </button>
        </div>
        <Link
          href="https://painel.idelivery.app/login"
          className="text-sm font-medium text-zinc-500 underline-offset-4 transition hover:text-zinc-300 hover:underline"
        >
          Já tenho conta — entrar no painel
        </Link>
      </div>
    </section>
  )
}
