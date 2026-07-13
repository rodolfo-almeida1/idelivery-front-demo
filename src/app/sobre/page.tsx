import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, Heart, Rocket, Store } from 'lucide-react'
import { Logo } from '@/components/shared/Logo'

export const metadata: Metadata = {
  title: 'Sobre a iDelivery',
  description: 'Conheça a história da iDelivery e a missão de fortalecer lojistas locais.',
}

export default function SobrePage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-gray-950 via-gray-900 to-gray-950 text-gray-100">
      <div className="max-w-4xl mx-auto px-6 py-10 sm:py-14">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-lg border border-gray-700 px-3 py-2 text-sm text-gray-300 hover:bg-gray-800 hover:text-white transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar para a landing
          </Link>
          <Logo size="md" showText onDarkBackground />
        </div>

        <header className="mt-10">
          <p className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-blue-300">
            <Heart className="h-3.5 w-3.5" />
            Nossa história
          </p>
          <h1 className="mt-4 text-3xl sm:text-4xl font-bold text-white">Sobre a iDelivery</h1>
          <p className="mt-4 text-base sm:text-lg leading-relaxed text-gray-300 max-w-3xl">
            A iDelivery nasceu com um objetivo simples e poderoso: ajudar pequenos e médios negócios
            a vender mais, organizar melhor a operação e crescer com tecnologia de verdade.
          </p>
        </header>

        <section className="mt-10 space-y-5 text-gray-300 leading-relaxed">
          <p>
            Tudo começou quando vimos de perto a rotina intensa de quem toca um restaurante, lanchonete,
            pizzaria ou mercado local. Enquanto os pedidos aumentavam, também aumentava o caos:
            mensagens perdidas, atraso na cozinha, dificuldade para acompanhar entregas e pouca clareza
            sobre os números do dia.
          </p>
          <p>
            Foi nesse cenário que decidimos construir a iDelivery: uma plataforma pensada para quem está
            no balcão, no caixa, no celular e na correria do atendimento. Criamos um sistema que une
            cardápio digital, gestão de pedidos, operação de entrega, controle financeiro e automações
            inteligentes em um só lugar.
          </p>
          <p>
            Mais do que software, queremos ser um parceiro de crescimento. Cada funcionalidade foi
            desenhada para poupar tempo, reduzir erros e dar ao lojista o que mais importa: previsibilidade,
            tranquilidade e liberdade para focar no cliente.
          </p>
        </section>

        <section className="mt-10 grid gap-4 sm:grid-cols-3">
          <article className="rounded-2xl border border-gray-800 bg-gray-900/60 p-5">
            <Store className="h-5 w-5 text-emerald-400" />
            <h2 className="mt-3 font-semibold text-white">Lojista no centro</h2>
            <p className="mt-2 text-sm text-gray-400">
              Construímos cada detalhe pensando na operação real de quem vende todos os dias.
            </p>
          </article>
          <article className="rounded-2xl border border-gray-800 bg-gray-900/60 p-5">
            <Rocket className="h-5 w-5 text-blue-400" />
            <h2 className="mt-3 font-semibold text-white">Tecnologia prática</h2>
            <p className="mt-2 text-sm text-gray-400">
              Soluções modernas sem complicação, para gerar resultado rápido e sustentável.
            </p>
          </article>
          <article className="rounded-2xl border border-gray-800 bg-gray-900/60 p-5">
            <Heart className="h-5 w-5 text-rose-400" />
            <h2 className="mt-3 font-semibold text-white">Compromisso humano</h2>
            <p className="mt-2 text-sm text-gray-400">
              Crescimento com proximidade, suporte de verdade e respeito à história de cada negócio.
            </p>
          </article>
        </section>

        <section className="mt-12 rounded-2xl border border-blue-500/30 bg-blue-500/10 p-6 sm:p-8">
          <h2 className="text-xl font-bold text-white">Nosso propósito</h2>
          <p className="mt-3 text-gray-200 leading-relaxed">
            Queremos que o comerciante local tenha as mesmas ferramentas de gestão e vendas que grandes
            redes utilizam, sem perder sua identidade. Acreditamos que tecnologia boa é aquela que
            simplifica, aproxima pessoas e transforma esforço em crescimento.
          </p>
        </section>
      </div>
    </main>
  )
}
