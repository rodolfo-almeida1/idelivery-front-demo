import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, Shield } from 'lucide-react'

export const metadata: Metadata = {
  title: 'Política de Privacidade — iDelivery',
  description:
    'Saiba como a iDelivery coleta, usa e protege seus dados pessoais.',
}

const LAST_UPDATED = '7 de junho de 2026'
const COMPANY = 'iDelivery'
const EMAIL_CONTACT = 'suporte@idelivery.app'
const SITE = 'https://idelivery.app'

export default function PrivacidadePage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-gray-950 via-gray-900 to-gray-950 text-gray-100">
      <div className="max-w-3xl mx-auto px-6 py-10 sm:py-14">
        {/* Nav */}
        <div className="mb-8 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-lg border border-gray-700 px-3 py-2 text-sm text-gray-300 hover:bg-gray-800 hover:text-white transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Início
          </Link>
          <span className="text-xs text-gray-500">Atualizado em {LAST_UPDATED}</span>
        </div>

        {/* Header */}
        <div className="mb-10 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600/20 ring-1 ring-indigo-500/40">
            <Shield className="h-7 w-7 text-indigo-400" />
          </div>
          <h1 className="text-3xl font-bold text-white sm:text-4xl">Política de Privacidade</h1>
          <p className="mt-3 text-gray-400">
            Esta política descreve como o <strong className="text-white">{COMPANY}</strong> coleta,
            usa, armazena e protege suas informações pessoais.
          </p>
        </div>

        {/* Content */}
        <div className="space-y-10 text-sm text-gray-300 leading-relaxed">

          <Section title="1. Quem somos">
            <p>
              O <strong className="text-white">{COMPANY}</strong> é uma plataforma de gestão de
              cardápio digital, pedidos online e atendimento via WhatsApp voltada para restaurantes,
              deliverys e lojistas locais. Operado por pessoa jurídica brasileira, acessível em{' '}
              <a href={SITE} className="text-indigo-400 hover:underline">{SITE}</a>.
            </p>
          </Section>

          <Section title="2. Dados que coletamos">
            <ul className="list-disc pl-5 space-y-1.5">
              <li><strong className="text-white">Dados de cadastro:</strong> nome, e-mail, telefone e informações do estabelecimento fornecidos ao criar uma conta.</li>
              <li><strong className="text-white">Dados de pedidos:</strong> itens, endereço de entrega, valor e histórico de pedidos realizados pelo cardápio digital.</li>
              <li><strong className="text-white">Mensagens de WhatsApp e Instagram:</strong> textos trocados com o assistente digital da loja para fins de atendimento ao cliente e qualificação de interesse comercial. Apenas mensagens iniciadas pelo próprio usuário são processadas.</li>
              <li><strong className="text-white">Dados de navegação:</strong> endereço IP, tipo de dispositivo, páginas visitadas e tempo de sessão, coletados via cookies e logs de servidor para fins de diagnóstico e melhoria do serviço.</li>
              <li><strong className="text-white">Dados financeiros:</strong> não armazenamos dados de cartão de crédito — pagamentos são processados por gateways certificados (ex.: Mercado Pago, Stripe).</li>
              <li>
                <strong className="text-white">App garçom (salão):</strong> nome e telefone do garçom
                cadastrado pela loja, PIN de acesso (armazenado de forma criptografada), token de
                notificação push do aparelho, itens e comandas lançados no salão e vínculo opcional
                entre mesa e garçom responsável.
              </li>
            </ul>
          </Section>

          <Section title="3. App garçom e notificações push">
            <p>
              O aplicativo móvel <strong className="text-white">iDelivery Garçom</strong> (iOS e
              Android) é usado pelos funcionários do estabelecimento para registrar pedidos no salão.
              A loja cadastra garçons com telefone e PIN; o login ocorre diretamente no app.
            </p>
            <ul className="list-disc pl-5 mt-2 space-y-1.5">
              <li>
                <strong className="text-white">Notificações push:</strong> com sua autorização no
                aparelho, enviamos alertas operacionais (ex.: itens prontos na cozinha, pedido via
                QR na mesa). O token do dispositivo é associado ao garçom logado e removido ao sair
                do app.
              </li>
              <li>
                <strong className="text-white">Escopo dos avisos:</strong> a loja pode configurar se
                todos os garçons recebem push ou apenas o responsável pela mesa.
              </li>
              <li>
                Não rastreamos localização GPS nem acessamos câmera/microfone no app garçom.
              </li>
            </ul>
          </Section>

          <Section title="4. Como usamos seus dados">
            <ul className="list-disc pl-5 space-y-1.5">
              <li>Operar e melhorar a plataforma de pedidos e gestão.</li>
              <li>Responder mensagens enviadas ao assistente digital das lojas via WhatsApp ou Instagram.</li>
              <li>Qualificar interesse comercial de leads que entram em contato pelo Instagram do {COMPANY} para apresentação de planos e serviços.</li>
              <li>Enviar comunicações transacionais (confirmação de pedidos, alertas de status e push operacionais no app garçom).</li>
              <li>Cumprir obrigações legais e responder a solicitações de autoridades competentes.</li>
            </ul>
          </Section>

          <Section title="5. Integração com Meta (Facebook / Instagram)">
            <p>
              O {COMPANY} utiliza a API do Instagram Messaging (Meta) para permitir que lojistas
              recebam e respondam mensagens enviadas ao Direct de seus perfis comerciais. Além disso,
              o {COMPANY} pode usar a mesma tecnologia para responder mensagens recebidas no Direct
              do perfil oficial do {COMPANY} no Instagram, com o objetivo de apresentar o serviço a
              interessados.
            </p>
            <p className="mt-2">
              Apenas mensagens iniciadas pelo próprio usuário são lidas e respondidas
              automaticamente. Não acessamos grupos, comunidades, status ou qualquer conversa não
              iniciada pelo usuário. O uso dos dados é exclusivo para atendimento e qualificação
              comercial, nunca para anúncios de terceiros.
            </p>
            <p className="mt-2">
              Para mais informações sobre como a Meta trata dados, consulte a{' '}
              <a
                href="https://www.facebook.com/privacy/policy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-indigo-400 hover:underline"
              >
                Política de Privacidade da Meta
              </a>
              .
            </p>
          </Section>

          <Section title="6. Compartilhamento de dados">
            <p>
              Não vendemos nem alugamos seus dados pessoais. Podemos compartilhá-los apenas com:
            </p>
            <ul className="list-disc pl-5 mt-2 space-y-1.5">
              <li>Prestadores de serviço essenciais (hospedagem, banco de dados, gateway de pagamento) sob contrato de confidencialidade.</li>
              <li>Autoridades legais, quando exigido por lei.</li>
              <li>O lojista cujo cardápio ou assistente você utilizou (seus pedidos e conversas são vinculados à loja correspondente).</li>
            </ul>
          </Section>

          <Section title="7. Armazenamento e segurança">
            <p>
              Os dados são armazenados em servidores seguros com criptografia em trânsito (TLS) e em
              repouso. Adotamos controles de acesso, autenticação e monitoramento contínuo para
              proteger suas informações. Em caso de incidente de segurança, notificaremos os
              afetados conforme exigido pela LGPD e demais normas aplicáveis.
            </p>
          </Section>

          <Section title="8. Retenção de dados">
            <p>
              Mantemos seus dados pelo tempo necessário para as finalidades descritas nesta política
              ou enquanto sua conta estiver ativa. Após o encerramento, os dados são anonimizados ou
              excluídos em até 90 dias, salvo obrigação legal de retenção mais longa.
            </p>
          </Section>

          <Section title="9. Seus direitos (LGPD)">
            <p>Conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018), você tem direito a:</p>
            <ul className="list-disc pl-5 mt-2 space-y-1.5">
              <li>Confirmar a existência de tratamento dos seus dados.</li>
              <li>Acessar seus dados pessoais.</li>
              <li>Corrigir dados incompletos, inexatos ou desatualizados.</li>
              <li>Solicitar a anonimização, bloqueio ou eliminação dos dados.</li>
              <li>Revogar o consentimento a qualquer momento.</li>
              <li>Solicitar a portabilidade dos dados.</li>
            </ul>
            <p className="mt-2">
              Para exercer qualquer desses direitos, entre em contato pelo e-mail{' '}
              <a href={`mailto:${EMAIL_CONTACT}`} className="text-indigo-400 hover:underline">
                {EMAIL_CONTACT}
              </a>
              .
            </p>
          </Section>

          <Section title="10. Cookies">
            <p>
              Utilizamos cookies estritamente necessários para autenticação e sessão, além de cookies
              analíticos (opcionais) para entender o uso da plataforma. Você pode desativar cookies
              analíticos nas configurações do navegador sem prejuízo ao funcionamento essencial do
              serviço.
            </p>
          </Section>

          <Section title="11. Alterações nesta política">
            <p>
              Podemos atualizar esta política periodicamente. Notificaremos sobre mudanças relevantes
              por e-mail ou aviso na plataforma. O uso continuado após a notificação implica
              aceitação das alterações.
            </p>
          </Section>

          <Section title="12. Contato">
            <p>
              Dúvidas, solicitações ou reclamações sobre privacidade devem ser enviadas para:{' '}
              <a href={`mailto:${EMAIL_CONTACT}`} className="text-indigo-400 hover:underline">
                {EMAIL_CONTACT}
              </a>
            </p>
          </Section>
        </div>

        <div className="mt-12 border-t border-gray-800 pt-8 text-center text-xs text-gray-600">
          © {new Date().getFullYear()} {COMPANY} · Todos os direitos reservados ·{' '}
          <Link href="/sobre" className="hover:text-gray-400 transition-colors">
            Sobre
          </Link>
        </div>
      </div>
    </main>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-base font-bold text-white">{title}</h2>
      <div className="space-y-2">{children}</div>
    </section>
  )
}
