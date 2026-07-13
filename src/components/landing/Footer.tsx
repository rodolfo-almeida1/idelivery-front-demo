'use client'

import { useEffect, useMemo, useState } from 'react'
import { Logo } from '@/components/shared/Logo'
import Link from 'next/link'
import { Instagram, MessageCircle } from 'lucide-react'
import { goToLandingSection } from '@/components/landing/landing-scroll'

const INSTAGRAM_URL = 'https://www.instagram.com/ideliverybrasil/'
const WHATSAPP_SUPPORT_URL =
  'https://wa.me/5587991597808?text=Ol%C3%A1%2C%20preciso%20de%20suporte%20na%20iDelivery.'

const COMPANY_LEGAL_NAME = 'R S SOLUCOES TECNOLOGICAS LTDA'
const COMPANY_CNPJ = '65.180.729/0001-32'

export function Footer() {
  const [openLegal, setOpenLegal] = useState<'terms' | 'privacy' | null>(null)

  useEffect(() => {
    if (!openLegal) return
    const previousOverflow = document.body.style.overflow
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenLegal(null)
    }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [openLegal])

  const legalContent = useMemo(() => {
    if (openLegal === 'terms') {
      return {
        title: 'Termos de Uso',
        sections: [
          {
            heading: '1. Aceitação dos Termos',
            text: 'Ao utilizar o iDelivery, o usuário declara que leu e concorda com estes termos. O uso continuado da plataforma representa aceitação integral das regras aqui descritas.',
          },
          {
            heading: '2. Uso da Plataforma',
            text: 'O lojista é responsável pelas informações publicadas, preços, cardápio, promoções e cumprimento das obrigações legais do seu negócio. É proibido usar o sistema para atividades ilícitas.',
          },
          {
            heading: '3. Planos e Pagamentos',
            text: 'Recursos da plataforma podem variar conforme o plano contratado. Em caso de inadimplência, serviços podem ser limitados até regularização financeira.',
          },
          {
            heading: '4. Limitação de Responsabilidade',
            text: 'O iDelivery atua como plataforma de gestão e intermediação tecnológica, não sendo responsável direto por produtos, entregas ou relacionamento comercial entre lojista e consumidor final.',
          },
          {
            heading: '5. Alterações',
            text: 'Os termos podem ser atualizados periodicamente. Recomendamos revisão regular desta página. Alterações relevantes poderão ser comunicadas por canais oficiais.',
          },
        ],
      }
    }

    return {
      title: 'Política de Privacidade',
      sections: [
        {
          heading: '1. Dados Coletados',
          text: 'Coletamos dados cadastrais, informações operacionais da loja e dados necessários para autenticação, faturamento e suporte da plataforma.',
        },
        {
          heading: '2. Finalidade do Tratamento',
          text: 'Os dados são utilizados para operação do sistema, melhoria contínua, segurança, prevenção de fraude, atendimento e cumprimento de obrigações legais.',
        },
        {
          heading: '3. Compartilhamento',
          text: 'Poderemos compartilhar dados com provedores de infraestrutura e parceiros estritamente necessários para execução dos serviços, sempre com proteção adequada.',
        },
        {
          heading: '4. Segurança da Informação',
          text: 'Adotamos medidas técnicas e organizacionais para proteger os dados contra acessos não autorizados, perda, alteração ou vazamento.',
        },
        {
          heading: '5. Direitos do Titular',
          text: 'O titular pode solicitar acesso, correção ou exclusão de dados, observadas as hipóteses legais aplicáveis. Solicitações podem ser feitas pelos canais de suporte.',
        },
      ],
    }
  }, [openLegal])

  return (
    <>
      <footer className="relative overflow-hidden border-t border-zinc-800 bg-[#030509] py-16 text-zinc-400">
        {/* Background decoration */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute top-0 left-0 w-72 h-72 bg-blue-500/5 rounded-full filter blur-3xl"></div>
          <div className="absolute bottom-0 right-0 w-72 h-72 bg-blue-500/5 rounded-full filter blur-3xl"></div>
        </div>

        <div className="relative z-10 mx-auto max-w-7xl px-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-12">
            <div>
              <Logo size="md" showText={true} onDarkBackground className="mb-6" />
              <p className="text-sm text-gray-400 leading-relaxed">
                A plataforma completa de delivery e gestão para estabelecimentos comerciais. Moderno, intuitivo e feito especialmente para comerciantes brasileiros.
              </p>
            </div>

            <div>
              <h3 className="text-white font-bold text-lg mb-6">Produto</h3>
              <ul className="space-y-3 text-sm">
                <li>
                  <button
                    type="button"
                    onClick={() => goToLandingSection('plataforma')}
                    className="flex w-full items-center gap-2 text-left font-medium text-gray-400 transition-colors hover:text-blue-400 group"
                  >
                    <span className="h-1 w-1 rounded-full bg-blue-500 opacity-0 transition-opacity group-hover:opacity-100" />
                    Plataforma
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => goToLandingSection('studio')}
                    className="group flex w-full items-center gap-2 text-left font-medium text-gray-400 transition-colors hover:text-blue-400"
                  >
                    <span className="h-1 w-1 rounded-full bg-blue-500 opacity-0 transition-opacity group-hover:opacity-100" />
                    Studio AI
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => goToLandingSection('cadastro')}
                    className="group flex w-full items-center gap-2 text-left font-medium text-gray-400 transition-colors hover:text-blue-400"
                  >
                    <span className="h-1 w-1 rounded-full bg-blue-500 opacity-0 transition-opacity group-hover:opacity-100" />
                    Cadastro
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => goToLandingSection('planos')}
                    className="flex w-full items-center gap-2 text-left font-medium text-gray-400 transition-colors hover:text-blue-400 group"
                  >
                    <span className="h-1 w-1 rounded-full bg-blue-500 opacity-0 transition-opacity group-hover:opacity-100" />
                    Planos
                  </button>
                </li>
                <li>
                  <Link href="https://painel.idelivery.app/login" className="hover:text-blue-400 transition-colors font-medium flex items-center gap-2 group">
                    <span className="w-1 h-1 bg-blue-500 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"></span>
                    Área do Lojista
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-white font-bold text-lg mb-6">Empresa</h3>
              <ul className="space-y-3 text-sm">
                <li>
                  <Link href="/sobre" className="hover:text-blue-400 transition-colors font-medium flex items-center gap-2 group">
                    <span className="w-1 h-1 bg-blue-500 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"></span>
                    Sobre
                  </Link>
                </li>
                <li>
                  <a
                    href={WHATSAPP_SUPPORT_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-blue-400 transition-colors font-medium flex items-center gap-2 group"
                  >
                    <span className="w-1 h-1 bg-blue-500 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"></span>
                    Suporte
                  </a>
                </li>
                <li>
                  <Link href="/afiliados" className="hover:text-blue-400 transition-colors font-medium flex items-center gap-2 group">
                    <span className="w-1 h-1 bg-blue-500 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"></span>
                    Afiliados
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-white font-bold text-lg mb-6">Legal</h3>
              <ul className="space-y-3 text-sm">
                <li>
                  <button
                    type="button"
                    onClick={() => setOpenLegal('terms')}
                    className="hover:text-blue-400 transition-colors font-medium flex items-center gap-2 group"
                  >
                    <span className="w-1 h-1 bg-blue-500 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"></span>
                    Termos de Uso
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setOpenLegal('privacy')}
                    className="hover:text-blue-400 transition-colors font-medium flex items-center gap-2 group"
                  >
                    <span className="w-1 h-1 bg-blue-500 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"></span>
                    Política de Privacidade
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="border-t border-gray-700 pt-8 text-center">
            <p className="text-sm text-gray-400">
              &copy; {new Date().getFullYear()} iDelivery. Todos os direitos reservados.
            </p>
            <p className="mt-4 text-xs leading-relaxed text-zinc-500">
              <span className="block font-medium text-zinc-400">{COMPANY_LEGAL_NAME}</span>
              <span className="mt-1 block tabular-nums">CNPJ {COMPANY_CNPJ}</span>
            </p>
          </div>
        </div>
      </footer>

      {openLegal ? (
        <div
          className="fixed inset-0 z-[200] bg-black/70 p-4 sm:p-6 flex items-center justify-center"
          onClick={() => setOpenLegal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="legal-modal-title"
            className="w-full max-w-3xl max-h-[85vh] overflow-hidden rounded-2xl border border-gray-700 bg-gray-900 text-gray-100 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-gray-800 px-5 py-4">
              <h2 id="legal-modal-title" className="text-lg font-semibold text-white">
                {legalContent.title}
              </h2>
              <button
                type="button"
                onClick={() => setOpenLegal(null)}
                className="rounded-lg border border-gray-700 px-3 py-1.5 text-sm hover:bg-gray-800"
              >
                Fechar
              </button>
            </div>

            <div className="overflow-y-auto max-h-[calc(85vh-72px)] px-5 py-4 space-y-4">
              <p className="text-sm text-gray-300 leading-relaxed">
                Este documento apresenta diretrizes gerais para uso do iDelivery. Para solicitações legais formais, entre em contato com nosso suporte oficial.
              </p>
              {legalContent.sections.map((section) => (
                <section key={section.heading}>
                  <h3 className="text-sm font-semibold text-white mb-1">{section.heading}</h3>
                  <p className="text-sm text-gray-300 leading-relaxed">{section.text}</p>
                </section>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      <div className="fixed bottom-5 right-4 sm:right-6 z-[90] flex flex-col gap-3">
        <a
          href={INSTAGRAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Abrir Instagram da iDelivery"
          title="Instagram"
          className="h-11 w-11 rounded-full bg-gradient-to-tr from-pink-500 via-red-500 to-yellow-500 text-white shadow-lg hover:scale-105 transition-transform flex items-center justify-center"
        >
          <Instagram className="h-5 w-5" />
        </a>
        <a
          href={WHATSAPP_SUPPORT_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Falar no WhatsApp com suporte iDelivery"
          title="Suporte WhatsApp"
          className="h-11 w-11 rounded-full bg-[#25D366] text-white shadow-lg hover:scale-105 transition-transform flex items-center justify-center"
        >
          <MessageCircle className="h-5 w-5" />
        </a>
      </div>
    </>
  )
}
