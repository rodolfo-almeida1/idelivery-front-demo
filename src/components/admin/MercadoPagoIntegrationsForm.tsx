'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Save } from 'lucide-react'
import { toast } from 'sonner'
import { updatePlatformMercadoPagoIntegrations } from '@/server/actions/admin'

type Props = {
  initial: {
    platformPublicKey: string
    clientId: string
    hasAccessTokenDb: boolean
    hasWebhookSecretDb: boolean
    hasClientSecretDb: boolean
    payoutAutoPixOnWithdrawalApprove: boolean
    hasPayoutAccessTokenDb: boolean
    hasPayoutWebhookSecretDb: boolean
    hasPayoutSigningPrivateKeyDb: boolean
    payoutNotificationUrlOverride: string
    defaultPayoutNotificationUrl: string
    subscriptionPublicKey: string
    subscriptionClientId: string
    hasSubscriptionAccessTokenDb: boolean
    hasSubscriptionWebhookSecretDb: boolean
    hasSubscriptionClientSecretDb: boolean
  }
}

export function MercadoPagoIntegrationsForm({ initial }: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [platformPublicKey, setPlatformPublicKey] = useState(initial.platformPublicKey)
  const [clientId, setClientId] = useState(initial.clientId)
  const [platformAccessToken, setPlatformAccessToken] = useState('')
  const [webhookSecret, setWebhookSecret] = useState('')
  const [clientSecret, setClientSecret] = useState('')
  const [subscriptionPublicKey, setSubscriptionPublicKey] = useState(initial.subscriptionPublicKey)
  const [subscriptionClientId, setSubscriptionClientId] = useState(initial.subscriptionClientId)
  const [subscriptionAccessToken, setSubscriptionAccessToken] = useState('')
  const [subscriptionWebhookSecret, setSubscriptionWebhookSecret] = useState('')
  const [subscriptionClientSecret, setSubscriptionClientSecret] = useState('')
  const [payoutAutoPixOnWithdrawalApprove, setPayoutAutoPixOnWithdrawalApprove] = useState(
    initial.payoutAutoPixOnWithdrawalApprove
  )
  const [payoutAccessToken, setPayoutAccessToken] = useState('')
  const [payoutWebhookSecret, setPayoutWebhookSecret] = useState('')
  const [payoutNotificationUrlOverride, setPayoutNotificationUrlOverride] = useState(
    initial.payoutNotificationUrlOverride
  )
  const [payoutSigningPrivateKey, setPayoutSigningPrivateKey] = useState('')

  useEffect(() => {
    setPayoutAutoPixOnWithdrawalApprove(initial.payoutAutoPixOnWithdrawalApprove)
    setPayoutNotificationUrlOverride(initial.payoutNotificationUrlOverride)
  }, [initial.payoutAutoPixOnWithdrawalApprove, initial.payoutNotificationUrlOverride])

  const handleSave = async () => {
    setLoading(true)
    try {
      const result = await updatePlatformMercadoPagoIntegrations({
        platformPublicKey,
        clientId,
        platformAccessToken: platformAccessToken.trim() || undefined,
        webhookSecret: webhookSecret.trim() || undefined,
        clientSecret: clientSecret.trim() || undefined,
        payoutAutoPixOnWithdrawalApprove,
        payoutAccessToken: payoutAccessToken.trim() || undefined,
        payoutWebhookSecret: payoutWebhookSecret.trim() || undefined,
        payoutNotificationUrlOverride,
        payoutSigningPrivateKeyPem: payoutSigningPrivateKey.trim() || undefined,
        subscriptionPublicKey,
        subscriptionClientId,
        subscriptionAccessToken: subscriptionAccessToken.trim() || undefined,
        subscriptionWebhookSecret: subscriptionWebhookSecret.trim() || undefined,
        subscriptionClientSecret: subscriptionClientSecret.trim() || undefined,
      })
      if (result.success) {
        toast.success('Credenciais Mercado Pago salvas.')
        setPlatformAccessToken('')
        setWebhookSecret('')
        setClientSecret('')
        setPayoutAccessToken('')
        setPayoutWebhookSecret('')
        setPayoutSigningPrivateKey('')
        setSubscriptionAccessToken('')
        setSubscriptionWebhookSecret('')
        setSubscriptionClientSecret('')
        router.refresh()
      } else {
        toast.error(result.error || 'Erro ao salvar')
      }
    } catch {
      toast.error('Erro de conexão')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Variáveis de ambiente no servidor (<code className="text-[11px]">MP_PLATFORM_*</code>,{' '}
        <code className="text-[11px]">MP_WEBHOOK_SECRET</code>, <code className="text-[11px]">MP_PAYOUT_*</code>,{' '}
        <code className="text-[11px]">MP_PAYOUT_SIGNING_PRIVATE_KEY</code>) têm prioridade sobre os valores salvos aqui.
      </p>

      <div className="grid grid-cols-1 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-4">
          <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
            Recebimentos da plataforma (clientes - lojistas)
          </p>
        <div className="space-y-2">
          <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Public Key</label>
          <input
            type="text"
            value={platformPublicKey}
            onChange={(e) => setPlatformPublicKey(e.target.value)}
            autoComplete="off"
            className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all font-mono text-sm"
            placeholder="APP_USR-..."
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Access Token</label>
          <input
            type="password"
            value={platformAccessToken}
            onChange={(e) => setPlatformAccessToken(e.target.value)}
            autoComplete="new-password"
            className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all font-mono text-sm"
            placeholder={initial.hasAccessTokenDb ? '•••• salvo — digite para substituir' : 'Cole o access token'}
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Webhook secret (assinatura)</label>
          <input
            type="password"
            value={webhookSecret}
            onChange={(e) => setWebhookSecret(e.target.value)}
            autoComplete="new-password"
            className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all font-mono text-sm"
            placeholder={initial.hasWebhookSecretDb ? '•••• salvo — digite para substituir' : 'Secret do webhook no Mercado Pago'}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Client ID (opcional)</label>
            <input
              type="text"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              autoComplete="off"
              className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Client Secret (opcional)</label>
            <input
              type="password"
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
              autoComplete="new-password"
              className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all font-mono text-sm"
              placeholder={initial.hasClientSecretDb ? '•••• salvo — digite para substituir' : 'Opcional (OAuth / apps)'}
            />
          </div>
        </div>
        </div>

        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 p-4 space-y-4">
          <p className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
            Saques PIX automáticos (Money Out — conta master)
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Com a opção ativa, ao aprovar um saque no admin o sistema chama a API de envio PIX do Mercado Pago usando o
            mesmo saldo da conta da plataforma. É preciso ter o produto liberado na sua conta MP e saldo disponível para
            transferências. Em             <strong>produção</strong> é obrigatória a chave privada <strong>Ed25519</strong> (doc Payouts → Ir para
            produção) — veja o campo abaixo ou <code className="text-[11px]">MP_PAYOUT_SIGNING_PRIVATE_KEY</code> na VPS.
            Chave RSA antiga: defina <code className="text-[11px]">MP_PAYOUT_SIGNING_ALGORITHM=rsa-sha256</code>.
          </p>
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={payoutAutoPixOnWithdrawalApprove}
              onChange={(e) => setPayoutAutoPixOnWithdrawalApprove(e.target.checked)}
              className="mt-1 rounded border-slate-300"
            />
            <span className="text-sm text-slate-700 dark:text-slate-300">
              Enviar PIX automaticamente ao aprovar saque (usa token da plataforma abaixo ou token dedicado de payout)
            </span>
          </label>
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Access token só para payout (opcional)
            </label>
            <input
              type="password"
              value={payoutAccessToken}
              onChange={(e) => setPayoutAccessToken(e.target.value)}
              autoComplete="new-password"
              className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all font-mono text-sm"
              placeholder={
                initial.hasPayoutAccessTokenDb
                  ? '•••• salvo — digite para substituir'
                  : 'Deixe vazio para usar o token de recebimentos da plataforma'
              }
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Chave privada PEM — Payouts (Ed25519, doc MP)
            </label>
            <textarea
              value={payoutSigningPrivateKey}
              onChange={(e) => setPayoutSigningPrivateKey(e.target.value)}
              rows={5}
              spellCheck={false}
              autoComplete="off"
              className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none font-mono text-xs"
              placeholder={
                initial.hasPayoutSigningPrivateKeyDb
                  ? '•••• PEM salvo — cole uma nova chave para substituir (recomendamos usar só env na VPS)'
                  : '-----BEGIN PRIVATE KEY----- ... Ed25519 (openssl genpkey -algorithm ed25519). Envie a .pub ao MP (equipe Integrações, doc).'
              }
            />
            <p className="text-xs text-amber-700 dark:text-amber-300">
              Trate como segredo absoluto. Preferível <code className="text-[11px]">MP_PAYOUT_SIGNING_PRIVATE_KEY</code>{' '}
              na VPS. Se ainda tiver par RSA antigo: <code className="text-[11px]">MP_PAYOUT_SIGNING_ALGORITHM=rsa-sha256</code>.
            </p>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              URL de notificação de payout (opcional)
            </label>
            <input
              type="text"
              value={payoutNotificationUrlOverride}
              onChange={(e) => setPayoutNotificationUrlOverride(e.target.value)}
              autoComplete="off"
              className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all font-mono text-sm"
              placeholder={initial.defaultPayoutNotificationUrl}
            />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Padrão se vazio: <code className="text-[11px]">{initial.defaultPayoutNotificationUrl}</code> — cadastre
              esta URL nos webhooks / notificações de Money Out no painel MP, se solicitado.
            </p>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Secret do webhook de payout (opcional)
            </label>
            <input
              type="password"
              value={payoutWebhookSecret}
              onChange={(e) => setPayoutWebhookSecret(e.target.value)}
              autoComplete="new-password"
              className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all font-mono text-sm"
              placeholder={
                initial.hasPayoutWebhookSecretDb
                  ? '•••• salvo — digite para substituir'
                  : 'Guarde aqui se quiser documentar o secret configurado no MP'
              }
            />
          </div>
        </div>

        <div className="rounded-xl border border-violet-200 dark:border-violet-900/50 p-4 space-y-4">
          <p className="text-sm font-bold text-violet-800 dark:text-violet-300">
            Assinaturas dos lojistas (SaaS iDelivery)
          </p>

          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Public Key (Assinaturas)</label>
            <input
              type="text"
              value={subscriptionPublicKey}
              onChange={(e) => setSubscriptionPublicKey(e.target.value)}
              autoComplete="off"
              className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-violet-500 outline-none transition-all font-mono text-sm"
              placeholder="APP_USR-..."
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Access Token (Assinaturas)</label>
            <input
              type="password"
              value={subscriptionAccessToken}
              onChange={(e) => setSubscriptionAccessToken(e.target.value)}
              autoComplete="new-password"
              className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-violet-500 outline-none transition-all font-mono text-sm"
              placeholder={
                initial.hasSubscriptionAccessTokenDb ? '•••• salvo — digite para substituir' : 'Cole o access token'
              }
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Webhook secret (Assinaturas)
            </label>
            <input
              type="password"
              value={subscriptionWebhookSecret}
              onChange={(e) => setSubscriptionWebhookSecret(e.target.value)}
              autoComplete="new-password"
              className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-violet-500 outline-none transition-all font-mono text-sm"
              placeholder={
                initial.hasSubscriptionWebhookSecretDb
                  ? '•••• salvo — digite para substituir'
                  : 'Secret do webhook no Mercado Pago'
              }
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Client ID (Assinaturas, opcional)
              </label>
              <input
                type="text"
                value={subscriptionClientId}
                onChange={(e) => setSubscriptionClientId(e.target.value)}
                autoComplete="off"
                className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-violet-500 outline-none transition-all text-sm"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Client Secret (Assinaturas, opcional)
              </label>
              <input
                type="password"
                value={subscriptionClientSecret}
                onChange={(e) => setSubscriptionClientSecret(e.target.value)}
                autoComplete="new-password"
                className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-violet-500 outline-none transition-all font-mono text-sm"
                placeholder={
                  initial.hasSubscriptionClientSecretDb
                    ? '•••• salvo — digite para substituir'
                    : 'Opcional (OAuth / apps)'
                }
              />
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <button
          type="button"
          onClick={handleSave}
          disabled={loading}
          className="inline-flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-lg shadow-blue-900/20 transition-all disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Salvar credenciais
        </button>
        <ClearSecretsButton />
      </div>
    </div>
  )
}

function ClearSecretsButton() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const clear = async (
    which:
      | 'token'
      | 'webhook'
      | 'clientSecret'
      | 'payoutToken'
      | 'payoutWebhook'
      | 'payoutSigningKey'
      | 'subscriptionToken'
      | 'subscriptionWebhook'
      | 'subscriptionClientSecret'
  ) => {
    setLoading(true)
    try {
      const result = await updatePlatformMercadoPagoIntegrations({
        clearPlatformAccessToken: which === 'token',
        clearWebhookSecret: which === 'webhook',
        clearClientSecret: which === 'clientSecret',
        clearPayoutAccessToken: which === 'payoutToken',
        clearPayoutWebhookSecret: which === 'payoutWebhook',
        clearPayoutSigningPrivateKey: which === 'payoutSigningKey',
        clearSubscriptionAccessToken: which === 'subscriptionToken',
        clearSubscriptionWebhookSecret: which === 'subscriptionWebhook',
        clearSubscriptionClientSecret: which === 'subscriptionClientSecret',
      })
      if (result.success) {
        toast.success('Campo removido do armazenamento.')
        router.refresh()
      } else {
        toast.error(result.error || 'Erro')
      }
    } finally {
      setLoading(false)
    }
  }
  return (
    <div className="flex flex-wrap gap-2 text-xs">
      <button
        type="button"
        disabled={loading}
        onClick={() => clear('token')}
        className="text-amber-700 dark:text-amber-300 underline-offset-2 hover:underline disabled:opacity-50"
      >
        Limpar token salvo
      </button>
      <span className="text-slate-300 dark:text-slate-600">|</span>
      <button
        type="button"
        disabled={loading}
        onClick={() => clear('webhook')}
        className="text-amber-700 dark:text-amber-300 underline-offset-2 hover:underline disabled:opacity-50"
      >
        Limpar webhook secret
      </button>
      <span className="text-slate-300 dark:text-slate-600">|</span>
      <button
        type="button"
        disabled={loading}
        onClick={() => clear('clientSecret')}
        className="text-amber-700 dark:text-amber-300 underline-offset-2 hover:underline disabled:opacity-50"
      >
        Limpar client secret
      </button>
      <span className="text-slate-300 dark:text-slate-600">|</span>
      <button
        type="button"
        disabled={loading}
        onClick={() => clear('payoutToken')}
        className="text-emerald-700 dark:text-emerald-300 underline-offset-2 hover:underline disabled:opacity-50"
      >
        Limpar token payout
      </button>
      <span className="text-slate-300 dark:text-slate-600">|</span>
      <button
        type="button"
        disabled={loading}
        onClick={() => clear('payoutWebhook')}
        className="text-emerald-700 dark:text-emerald-300 underline-offset-2 hover:underline disabled:opacity-50"
      >
        Limpar secret webhook payout
      </button>
      <span className="text-slate-300 dark:text-slate-600">|</span>
      <button
        type="button"
        disabled={loading}
        onClick={() => clear('payoutSigningKey')}
        className="text-emerald-700 dark:text-emerald-300 underline-offset-2 hover:underline disabled:opacity-50"
      >
        Limpar PEM assinatura payout
      </button>
      <span className="text-slate-300 dark:text-slate-600">|</span>
      <button
        type="button"
        disabled={loading}
        onClick={() => clear('subscriptionToken')}
        className="text-violet-700 dark:text-violet-300 underline-offset-2 hover:underline disabled:opacity-50"
      >
        Limpar token assinatura
      </button>
      <span className="text-slate-300 dark:text-slate-600">|</span>
      <button
        type="button"
        disabled={loading}
        onClick={() => clear('subscriptionWebhook')}
        className="text-violet-700 dark:text-violet-300 underline-offset-2 hover:underline disabled:opacity-50"
      >
        Limpar webhook assinatura
      </button>
      <span className="text-slate-300 dark:text-slate-600">|</span>
      <button
        type="button"
        disabled={loading}
        onClick={() => clear('subscriptionClientSecret')}
        className="text-violet-700 dark:text-violet-300 underline-offset-2 hover:underline disabled:opacity-50"
      >
        Limpar client secret assinatura
      </button>
    </div>
  )
}
