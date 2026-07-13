import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Exclusão de Dados | iDelivery',
  description: 'Saiba como solicitar a exclusão dos seus dados pessoais no iDelivery.',
}

const EMAIL_CONTACT = 'suporte@idelivery.app'
const SITE = 'https://idelivery.app'

export default function ExclusaoDeDadosPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-gray-950 via-gray-900 to-gray-950 text-gray-100">
      <header className="border-b border-gray-800 bg-gray-950/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center gap-3">
          <Link href={SITE} className="text-xl font-bold text-white tracking-tight">
            iDelivery
          </Link>
          <span className="text-gray-500 text-sm">/ Exclusão de Dados</span>
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-6 py-14 space-y-10">
        <div>
          <h1 className="text-3xl font-bold text-white mb-3">Exclusão de Dados Pessoais</h1>
          <p className="text-gray-400 text-sm">
            Em conformidade com a Lei Geral de Proteção de Dados (LGPD) e com as políticas de
            privacidade da Meta.
          </p>
        </div>

        <section className="bg-gray-800/50 rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-semibold text-white">Como solicitar a exclusão dos seus dados</h2>
          <p className="text-gray-300 text-sm leading-relaxed">
            Você pode solicitar a exclusão de todos os dados pessoais coletados pelo iDelivery a
            qualquer momento. Para isso, envie um e-mail para o endereço abaixo com o assunto{' '}
            <span className="font-semibold text-white">&ldquo;Solicitação de Exclusão de Dados&rdquo;</span> e
            inclua:
          </p>
          <ul className="list-disc list-inside text-gray-300 text-sm space-y-1 ml-2">
            <li>Seu nome completo</li>
            <li>O e-mail ou número de telefone vinculado à sua conta</li>
            <li>Descrição dos dados que deseja excluir (conta completa, histórico de pedidos, etc.)</li>
          </ul>
          <a
            href={`mailto:${EMAIL_CONTACT}?subject=Solicitação de Exclusão de Dados`}
            className="inline-block mt-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg transition-colors"
          >
            Enviar solicitação por e-mail
          </a>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-white">Dados conectados via Instagram (Meta)</h2>
          <p className="text-gray-300 text-sm leading-relaxed">
            Se você interagiu com o iDelivery por meio do Instagram Direct, os dados dessa
            conversa (nome de usuário, conteúdo das mensagens e metadados) podem ter sido
            processados pelo nosso sistema. Ao solicitar a exclusão, removeremos todos esses
            registros de nossos servidores em até <strong className="text-white">30 dias úteis</strong>.
          </p>
          <p className="text-gray-300 text-sm leading-relaxed">
            Para revogar o acesso do iDelivery à sua conta do Instagram, acesse as{' '}
            <a
              href="https://www.instagram.com/accounts/privacy_and_security/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-400 hover:underline"
            >
              configurações de privacidade do Instagram
            </a>{' '}
            e remova o aplicativo iDelivery da lista de apps autorizados.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-white">Prazo de resposta</h2>
          <p className="text-gray-300 text-sm leading-relaxed">
            Responderemos sua solicitação em até <strong className="text-white">15 dias úteis</strong>{' '}
            e concluiremos a exclusão em até <strong className="text-white">30 dias úteis</strong> após
            a confirmação da sua identidade.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-white">Contato</h2>
          <p className="text-gray-300 text-sm">
            E-mail:{' '}
            <a href={`mailto:${EMAIL_CONTACT}`} className="text-indigo-400 hover:underline">
              {EMAIL_CONTACT}
            </a>
          </p>
          <p className="text-gray-300 text-sm">
            Política de Privacidade completa:{' '}
            <Link href="/privacidade" className="text-indigo-400 hover:underline">
              {SITE}/privacidade
            </Link>
          </p>
        </section>
      </div>
    </main>
  )
}
