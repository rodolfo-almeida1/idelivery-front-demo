import type { Metadata } from 'next'
import Link from 'next/link'
import { CheckCircle2, Megaphone, Users, Wallet } from 'lucide-react'
import { AffiliatePublicLeadForm } from '@/components/affiliate/AffiliatePublicLeadForm'

export const metadata: Metadata = {
  title: 'Programa de Afiliados iDelivery',
  description: 'Indique lojas para iDelivery e ganhe comissão recorrente com nosso programa de afiliados.',
}

const highlights = [
  {
    icon: Megaphone,
    title: 'Indique com seu conteúdo',
    text: 'Compartilhe a iDelivery com sua audiência e gere oportunidades para negócios locais.',
  },
  {
    icon: Wallet,
    title: 'Comissão recorrente',
    text: 'Afiliados aprovados recebem comissão sobre ciclos de assinatura conforme regras vigentes.',
  },
  {
    icon: Users,
    title: 'Acompanhamento próximo',
    text: 'Nossa equipe entra em contato para alinhamento comercial e início da parceria.',
  },
]

export default function AfiliadosLandingPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-white">
      <div className="max-w-6xl mx-auto px-6 py-12 sm:py-16">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          >
            Voltar para a landing
          </Link>
          <span className="text-xs sm:text-sm text-slate-400">Programa de Parceiros iDelivery</span>
        </div>

        <section className="mt-10 grid grid-cols-1 lg:grid-cols-2 gap-10 items-start">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-blue-500/40 bg-blue-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-blue-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Seja afiliado
            </p>
            <h1 className="mt-4 text-3xl sm:text-4xl font-bold leading-tight">
              Transforme sua audiência em renda com o programa de afiliados da iDelivery
            </h1>
            <p className="mt-4 text-slate-300 leading-relaxed">
              Se você trabalha com conteúdo, marketing local, consultoria comercial ou já ajuda negócios a
              vender mais, a iDelivery quer crescer junto com você. Indique nossa plataforma e participe
              dos resultados das lojas que você trouxer.
            </p>

            <div className="mt-8 space-y-4">
              {highlights.map((item) => (
                <article
                  key={item.title}
                  className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5"
                >
                  <div className="flex items-start gap-3">
                    <div className="rounded-xl bg-blue-500/15 p-2.5 text-blue-300">
                      <item.icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="font-semibold text-white">{item.title}</h2>
                      <p className="text-sm text-slate-400 mt-1 leading-relaxed">{item.text}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>

          <AffiliatePublicLeadForm />
        </section>
      </div>
    </main>
  )
}
