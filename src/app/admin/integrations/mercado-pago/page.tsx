import { Wallet, AlertTriangle } from 'lucide-react'
import { prisma } from '@/lib/prisma/client'
import { MercadoPagoIntegrationsForm } from '@/components/admin/MercadoPagoIntegrationsForm'
import { getPlatformMercadoPagoIntegrationsForAdmin } from '@/server/actions/admin'
import { IntegrationStatusBadge } from '@/app/admin/integrations/_components/integration-status-badge'

export default async function AdminIntegrationsMercadoPagoPage() {
  const mp = await getPlatformMercadoPagoIntegrationsForAdmin()
  const d = mp.success ? mp.data : null

  const mpPlatformTokenConfigured = d?.effectiveTokenConfigured ?? false
  const mpPlatformPublicKeyConfigured = d?.effectivePublicKeyConfigured ?? false
  const mpWebhookSecretConfigured = d?.effectiveWebhookConfigured ?? false
  const mpSubsTokenConfigured = d?.effectiveSubscriptionTokenConfigured ?? false
  const mpSubsPublicKeyConfigured = d?.effectiveSubscriptionPublicKeyConfigured ?? false
  const mpSubsWebhookConfigured = d?.effectiveSubscriptionWebhookConfigured ?? false

  const [centralizedCount, ownCredentialsCount, manualCount] = await Promise.all([
    prisma.tenant.count({ where: { paymentMode: 'CENTRALIZED' } }),
    prisma.tenant.count({ where: { paymentMode: 'OWN_CREDENTIALS' } }),
    prisma.tenant.count({ where: { paymentMode: 'MANUAL' } }),
  ])

  return (
    <div className="space-y-6">
      {/* Alerta de segurança: webhook secret ausente */}
      {(!mpWebhookSecretConfigured || !mpSubsWebhookConfigured) && (
        <div className="flex gap-3 items-start p-4 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
          <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-red-700 dark:text-red-300 text-sm">Risco de segurança: Webhook Secret não configurado</p>
            <p className="text-red-600 dark:text-red-400 text-xs mt-1">
              Sem o <strong>Webhook Secret</strong> configurado, qualquer pessoa pode forjar uma notificação de pagamento aprovado para o seu sistema.
              Configure o secret no painel do Mercado Pago (Configurações → Webhooks) e cole-o abaixo nas credenciais
              {!mpWebhookSecretConfigured ? ' da conta plataforma' : ''}
              {!mpSubsWebhookConfigured ? (!mpWebhookSecretConfigured ? ' e de assinaturas' : ' de assinaturas') : ''}.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Lojistas no modo plataforma</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{centralizedCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Lojistas com credenciais próprias</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{ownCredentialsCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Lojistas em modo manual</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{manualCount}</p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <Wallet className="h-5 w-5 text-blue-600" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Mercado Pago — conta master da plataforma</h2>
        </div>
        <div className="p-6 space-y-6">
          <div className="flex flex-wrap gap-2">
            {IntegrationStatusBadge(mpPlatformTokenConfigured, 'Access token disponível', 'Access token ausente')}
            {IntegrationStatusBadge(mpPlatformPublicKeyConfigured, 'Public key disponível', 'Public key ausente')}
            {IntegrationStatusBadge(mpWebhookSecretConfigured, 'Webhook secret disponível', 'Webhook secret ausente')}
            {IntegrationStatusBadge(
              d?.effectivePayoutAccessConfigured ?? false,
              'Token para payout (ou plataforma) disponível',
              'Token para payout ausente'
            )}
            {IntegrationStatusBadge(
              d?.effectivePayoutSigningConfigured ?? false,
              'Chave PEM Payouts (assinatura) configurada',
              'Chave PEM Payouts ausente — saque automático falha em produção'
            )}
            {IntegrationStatusBadge(mpSubsTokenConfigured, 'Token assinaturas disponível', 'Token assinaturas ausente')}
            {IntegrationStatusBadge(mpSubsPublicKeyConfigured, 'Public key assinaturas disponível', 'Public key assinaturas ausente')}
            {IntegrationStatusBadge(mpSubsWebhookConfigured, 'Webhook assinaturas disponível', 'Webhook assinaturas ausente')}
          </div>
          {d && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Origem: variáveis de ambiente têm prioridade. Token:{' '}
              {d.hasAccessTokenEnv ? 'env ' : ''}
              {d.hasAccessTokenDb ? 'painel ' : ''}
              {!d.hasAccessTokenEnv && !d.hasAccessTokenDb ? 'nenhuma' : ''}
              · Public key: {d.hasPublicKeyEnv ? 'env ' : ''}
              {d.hasPublicKeyDb ? 'painel ' : ''}
              {!d.hasPublicKeyEnv && !d.hasPublicKeyDb ? 'nenhuma' : ''}
              · Webhook: {d.hasWebhookEnv ? 'env ' : ''}
              {d.hasWebhookSecretDb ? 'painel ' : ''}
              {!d.hasWebhookEnv && !d.hasWebhookSecretDb ? 'nenhuma' : ''}
              {' '}· Token assinaturas: {d.hasSubscriptionAccessTokenEnv ? 'env ' : ''}
              {d.hasSubscriptionAccessTokenDb ? 'painel ' : ''}
              {!d.hasSubscriptionAccessTokenEnv && !d.hasSubscriptionAccessTokenDb ? 'nenhuma' : ''}
              {' '}· Public key assinaturas: {d.hasSubscriptionPublicKeyEnv ? 'env ' : ''}
              {d.hasSubscriptionPublicKeyDb ? 'painel ' : ''}
              {!d.hasSubscriptionPublicKeyEnv && !d.hasSubscriptionPublicKeyDb ? 'nenhuma' : ''}
              {' '}· Webhook assinaturas: {d.hasSubscriptionWebhookEnv ? 'env ' : ''}
              {d.hasSubscriptionWebhookSecretDb ? 'painel ' : ''}
              {!d.hasSubscriptionWebhookEnv && !d.hasSubscriptionWebhookSecretDb ? 'nenhuma' : ''}
              {' '}· Payout: token dedicado {d.hasPayoutAccessTokenEnv ? 'env ' : ''}
              {d.hasPayoutAccessTokenDb ? 'painel ' : ''}
              {!d.hasPayoutAccessTokenEnv && !d.hasPayoutAccessTokenDb ? 'usa plataforma ' : ''}
              · URL notif. payout {d.hasPayoutNotificationUrlEnv ? 'env' : d.hasPayoutNotificationUrlDb ? 'painel' : '—'}
              {' '}· PEM assinatura payout {d.hasPayoutSigningPrivateKeyEnv ? 'env ' : ''}
              {d.hasPayoutSigningPrivateKeyDb ? 'painel ' : ''}
              {!d.hasPayoutSigningPrivateKeyEnv && !d.hasPayoutSigningPrivateKeyDb ? 'nenhuma' : ''}
            </p>
          )}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-4 text-sm text-slate-700 dark:text-slate-300">
            <p className="font-semibold mb-1">Como funciona</p>
            <p>
              Quando o lojista escolhe <strong>recebimento pela conta da plataforma</strong>, estes dados são usados para
              criar o checkout e validar webhooks. Guarde o segredo com cuidado; o banco armazena os valores do painel —
              prefira HTTPS e acesso restrito ao admin master.
            </p>
          </div>

          <details className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 text-sm text-slate-700 dark:text-slate-300">
            <summary className="font-semibold cursor-pointer text-slate-900 dark:text-white">
              Passo a passo: Money Out / saques PIX e chaves no Mercado Pago
            </summary>
            <ol className="list-decimal pl-5 mt-3 space-y-2">
              <li>
                No Mercado Pago, acesse{' '}
                <a
                  href="https://www.mercadopago.com.br/developers/panel/app"
                  className="text-blue-600 dark:text-blue-400 underline"
                  target="_blank"
                  rel="noreferrer"
                >
                  Suas integrações → Aplicação
                </a>{' '}
                e confira se o produto <strong>Money Out / Envio de dinheiro (Payouts)</strong> está habilitado para sua
                conta (pode exigir habilitação comercial).
              </li>
              <li>
                Em <strong>Credenciais de produção</strong> (ou teste), copie o{' '}
                <strong>Access Token</strong> da conta que receberá os pagamentos dos clientes e fará os envios PIX aos
                lojistas. Cole em &quot;Access token&quot; acima ou, se o MP indicar credencial exclusiva para envios,
                use o campo <strong>Access token só para payout</strong>.
              </li>
              <li>
                Se a documentação do MP pedir <strong>URL de notificação</strong> para transações de envio, use a URL
                padrão exibida no formulário (ou a que estiver em <code className="text-xs">APP_URL</code> na VPS +
                <code className="text-xs">/api/payment/payout-webhook</code>). Cadastre essa URL no painel do Mercado
                Pago em notificações / webhooks do produto de payouts, se disponível.
              </li>
              <li>
                Opcional no servidor: variáveis <code className="text-xs">MP_PAYOUT_ACCESS_TOKEN</code>,{' '}
                <code className="text-xs">MP_PAYOUT_NOTIFICATION_URL</code>,{' '}
                <code className="text-xs">MP_PAYOUT_AUTO_ON_APPROVE=true</code> (liga o automático sem marcar o
                checkbox) ou <code className="text-xs">=false</code> para forçar desligado.
              </li>
              <li>
                <strong>Assinatura Payouts (produção) — igual à doc &quot;Ir para produção&quot;:</strong> gere Ed25519
                (comando oficial do MP):{' '}
                <code className="text-xs block mt-1 whitespace-pre-wrap break-all">
                  {`openssl genpkey -algorithm ed25519 -out mpprivate.pem && openssl pkey -in mpprivate.pem -pubout -out mppublic.pem`}
                </code>
                A doc pede para <strong>enviar a chave pública ao time de Integrações</strong> do Mercado Pago e guardar a
                privada no seu sistema. Cole a privada em <code className="text-xs">MP_PAYOUT_SIGNING_PRIVATE_KEY</code> ou no
                campo PEM do painel. O iDelivery assina o JSON do POST com Ed25519 e envia em{' '}
                <code className="text-xs">X-Signature</code> (Base64), com <code className="text-xs">X-Enforce-Signature: true</code>.
                Se você ainda usa um par RSA antigo, defina <code className="text-xs">MP_PAYOUT_SIGNING_ALGORITHM=rsa-sha256</code>.
              </li>
              <li>
                Documentação geral:{' '}
                <a
                  href="https://www.mercadopago.com.br/developers/pt/docs/money-out/landing"
                  className="text-blue-600 dark:text-blue-400 underline"
                  target="_blank"
                  rel="noreferrer"
                >
                  Money Out — Mercado Pago Developers
                </a>
                .
              </li>
            </ol>
          </details>

          {d ? (
            <MercadoPagoIntegrationsForm
              initial={{
                platformPublicKey: d.platformPublicKey,
                clientId: d.clientId,
                hasAccessTokenDb: d.hasAccessTokenDb,
                hasWebhookSecretDb: d.hasWebhookSecretDb,
                hasClientSecretDb: d.hasClientSecretDb,
                payoutAutoPixOnWithdrawalApprove: d.payoutAutoPixOnWithdrawalApprove,
                hasPayoutAccessTokenDb: d.hasPayoutAccessTokenDb,
                hasPayoutWebhookSecretDb: d.hasPayoutWebhookSecretDb,
                hasPayoutSigningPrivateKeyDb: d.hasPayoutSigningPrivateKeyDb,
                payoutNotificationUrlOverride: d.payoutNotificationUrlOverride,
                defaultPayoutNotificationUrl: d.defaultPayoutNotificationUrl,
                subscriptionPublicKey: d.subscriptionPublicKey,
                subscriptionClientId: d.subscriptionClientId,
                hasSubscriptionAccessTokenDb: d.hasSubscriptionAccessTokenDb,
                hasSubscriptionWebhookSecretDb: d.hasSubscriptionWebhookSecretDb,
                hasSubscriptionClientSecretDb: d.hasSubscriptionClientSecretDb,
              }}
            />
          ) : (
            <p className="text-sm text-red-600">Não foi possível carregar os dados de integração.</p>
          )}
        </div>
      </div>
    </div>
  )
}
