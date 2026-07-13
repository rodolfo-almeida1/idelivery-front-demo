'use client'

import { useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { CreditCard, Wallet, ExternalLink, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/hooks/useToast'

interface TenantPayment {
  paymentMode: string
  platformCommission: number | null
  directPixKey?: string | null
  cardPaymentAtDelivery?: boolean | null
  manualPixSendKeyViaWhatsApp?: boolean | null
}

export default function PaymentsPage() {
  const searchParams = useSearchParams()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [settings, setSettings] = useState<TenantPayment | null>(null)
  const [paymentMode, setPaymentMode] = useState('CENTRALIZED')
  const [directPixKey, setDirectPixKey] = useState('')
  const [manualPixSendKeyViaWhatsApp, setManualPixSendKeyViaWhatsApp] = useState(true)
  const [cardAcceptanceMode, setCardAcceptanceMode] = useState<'BOTH' | 'ONLINE_ONLY' | 'DELIVERY_ONLY'>('BOTH')

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/tenant/settings')
        if (!res.ok) throw new Error('Erro ao carregar')
        const data = await res.json()
        setSettings({
          paymentMode: data.paymentMode || 'CENTRALIZED',
          platformCommission: data.platformCommission ?? 0.05,
          directPixKey: data.directPixKey,
          cardPaymentAtDelivery: data.cardPaymentAtDelivery ?? null,
          manualPixSendKeyViaWhatsApp: data.manualPixSendKeyViaWhatsApp !== false,
        })
        setPaymentMode(data.paymentMode || 'CENTRALIZED')
        setDirectPixKey(data.directPixKey || '')
        setManualPixSendKeyViaWhatsApp(data.manualPixSendKeyViaWhatsApp !== false)
        setCardAcceptanceMode(
          data.cardPaymentAtDelivery === true
            ? 'DELIVERY_ONLY'
            : data.cardPaymentAtDelivery === false
            ? 'ONLINE_ONLY'
            : 'BOTH'
        )
      } catch {
        setSettings({ paymentMode: 'CENTRALIZED', platformCommission: 0.05 })
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const handleSaveConfig = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/tenant/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentMode,
          directPixKey: directPixKey.trim() || null,
          manualPixSendKeyViaWhatsApp,
          cardPaymentAtDelivery:
            cardAcceptanceMode === 'DELIVERY_ONLY'
              ? true
              : cardAcceptanceMode === 'ONLINE_ONLY'
              ? false
              : null,
        }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Erro ao salvar')
      }
      setSettings((prev) =>
        prev
          ? {
              ...prev,
              paymentMode,
              directPixKey: directPixKey.trim() || null,
              manualPixSendKeyViaWhatsApp,
              cardPaymentAtDelivery:
                cardAcceptanceMode === 'DELIVERY_ONLY'
                  ? true
                  : cardAcceptanceMode === 'ONLINE_ONLY'
                  ? false
                  : null,
            }
          : prev
      )
      toast({ title: 'Configurações salvas!', variant: 'success' })
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro ao salvar', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  const paymentModeLabel =
    settings?.paymentMode === 'OWN_CREDENTIALS'
      ? 'Direto (credenciais do lojista, liberação automática)'
      : settings?.paymentMode === 'MANUAL'
      ? 'Direto (manual)'
      : 'Centralizado'
  const commissionPercent = settings?.platformCommission != null
    ? (settings.platformCommission * 100).toFixed(1)
    : '5,0'
  const upgrade = (searchParams.get('upgrade') || '').toLowerCase()
  const upgradeLabel =
    upgrade === 'annual'
      ? 'Plano Anual'
      : upgrade === 'quarterly'
      ? 'Plano Trimestral'
      : upgrade === 'monthly'
      ? 'Plano Mensal'
      : null

  return (
    <div className="w-full">
      <div className="mb-4 md:mb-6 mobile-title-padding">
        <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 dark:text-white">Pagamentos</h1>
        <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1">
          Gerencie configurações de pagamento e saques
        </p>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-12 text-center">
          <div className="animate-pulse h-8 bg-gray-200 dark:bg-gray-700 rounded w-1/3 mx-auto mb-4" />
          <div className="animate-pulse h-4 bg-gray-200 dark:bg-gray-700 rounded w-2/3 mx-auto" />
        </div>
      ) : (
        <div className="space-y-6">
          {upgradeLabel ? (
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-900/60 dark:bg-blue-950/20">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-blue-700 dark:text-blue-300">
                    Upgrade selecionado: {upgradeLabel}
                  </p>
                  <p className="text-xs text-blue-700/80 dark:text-blue-300/90">
                    Fluxo pronto para produção: configure gateway ativo e prossiga com ativação comercial/checkout.
                  </p>
                </div>
                <Link
                  href="/payments/gateways"
                  className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Continuar ativação
                </Link>
              </div>
            </div>
          ) : null}

          {/* Configurações de pagamento */}
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-100 dark:border-gray-700 p-6">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Configurações de pagamento</h2>
            <div className="space-y-4">
              <div>
                <Label htmlFor="paymentMode">Modo de pagamento</Label>
                <select
                  id="paymentMode"
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="mt-2 flex h-10 w-full rounded-md border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm"
                >
                  <option value="CENTRALIZED">Centralizado (plataforma recebe e repassa automaticamente)</option>
                  <option value="OWN_CREDENTIALS">Direto com credenciais do lojista (liberação automática pela plataforma)</option>
                  <option value="MANUAL">Direto manual (você confere o comprovante e aceita o pedido)</option>
                </select>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  {paymentMode === 'CENTRALIZED'
                    ? `Plataforma recebe os pagamentos. Comissão: ${commissionPercent}%. Você solicita saques quando quiser.`
                    : paymentMode === 'OWN_CREDENTIALS'
                    ? 'Lojista configura as credenciais dele. O recebimento ocorre direto na conta do lojista e a plataforma libera o pedido automaticamente.'
                    : 'Lojista recebe direto e confere o comprovante manualmente no painel antes de liberar o pedido.'}
                </p>
              </div>
              <div className={paymentMode === 'MANUAL' ? 'space-y-4' : 'hidden'}>
                <Label>PIX no WhatsApp (pedido + assistente)</Label>
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
                  Define se o sistema envia a chave PIX automaticamente ou se o cliente é avisado que pagará com
                  maquineta na entrega.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setManualPixSendKeyViaWhatsApp(true)}
                    className={`rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition ${
                      manualPixSendKeyViaWhatsApp
                        ? 'border-blue-500 bg-blue-50 text-blue-800 dark:border-blue-600 dark:bg-blue-950/30 dark:text-blue-200'
                        : 'border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300'
                    }`}
                  >
                    <span className="block font-semibold">Enviar chave PIX no WhatsApp</span>
                    <span className="mt-1 block text-xs font-normal opacity-90">
                      Ao fechar o pedido (e se pedirem PIX no chat), enviamos a chave cadastrada abaixo.
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setManualPixSendKeyViaWhatsApp(false)}
                    className={`rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition ${
                      !manualPixSendKeyViaWhatsApp
                        ? 'border-blue-500 bg-blue-50 text-blue-800 dark:border-blue-600 dark:bg-blue-950/30 dark:text-blue-200'
                        : 'border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300'
                    }`}
                  >
                    <span className="block font-semibold">Maquineta na entrega</span>
                    <span className="mt-1 block text-xs font-normal opacity-90">
                      Não enviamos chave PIX; o cliente é avisado que o entregador leva a maquineta.
                    </span>
                  </button>
                </div>
                <div className={manualPixSendKeyViaWhatsApp ? '' : 'opacity-60'}>
                  <Label htmlFor="directPixKey" className="mt-4 block">
                    Chave PIX para recebimento {manualPixSendKeyViaWhatsApp ? '' : '(opcional)'}
                  </Label>
                  <Input
                    id="directPixKey"
                    type="text"
                    value={directPixKey}
                    onChange={(e) => setDirectPixKey(e.target.value)}
                    placeholder="E-mail, telefone, CPF/CNPJ ou chave aleatória"
                    className="mt-2"
                  />
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    {manualPixSendKeyViaWhatsApp ? (
                      <>
                        Quando o cliente escolher PIX no checkout, receberá esta chave no WhatsApp e você confere o
                        comprovante no painel. O assistente também pode repetir a chave se o cliente pedir PIX na
                        conversa.
                      </>
                    ) : (
                      <>
                        Com maquineta na entrega, a chave <strong>não é enviada</strong> no WhatsApp. Você pode
                        manter a chave cadastrada só para controle interno, se quiser.
                      </>
                    )}
                  </p>
                </div>
              </div>
              <div>
                <Label>Cartão no checkout do cliente</Label>
                <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { value: 'BOTH', label: 'Aceitar os dois' },
                    { value: 'ONLINE_ONLY', label: 'Somente cartão online' },
                    { value: 'DELIVERY_ONLY', label: 'Somente cartão na entrega' },
                  ].map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setCardAcceptanceMode(option.value as typeof cardAcceptanceMode)}
                      className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                        cardAcceptanceMode === option.value
                          ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-700 dark:bg-blue-950/20 dark:text-blue-300'
                          : 'border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Essa opção define se o cliente verá cartão online, cartão presencial na entrega, ou ambos.
                </p>
              </div>
              <Button onClick={handleSaveConfig} disabled={saving} className="bg-blue-600 hover:bg-blue-700">
                <Save className="h-4 w-4 mr-2" />
                {saving ? 'Salvando...' : 'Salvar configurações'}
              </Button>
            </div>
          </div>

          {/* Resumo */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-100 dark:border-gray-700 p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 bg-blue-100 dark:bg-blue-900/30 rounded-lg">
                  <CreditCard className="h-6 w-6 text-blue-600 dark:text-blue-400" />
                </div>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Modo atual</h2>
              </div>
              <p className="text-gray-700 dark:text-gray-300 mb-1">
                <strong>{paymentModeLabel}</strong>
              </p>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {settings?.paymentMode === 'CENTRALIZED'
                  ? `Comissão: ${commissionPercent}%. Você solicita saques quando quiser.`
                  : settings?.paymentMode === 'MANUAL'
                  ? settings?.manualPixSendKeyViaWhatsApp === false
                    ? 'Pagamento com maquineta na entrega; o WhatsApp não envia chave PIX. Você aceita o pedido no painel.'
                    : 'Cliente paga na sua chave PIX (enviada no WhatsApp). Você confere o comprovante e confirma no painel.'
                  : 'Valores vão direto para sua conta com credenciais do gateway configuradas.'}
              </p>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-100 dark:border-gray-700 p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 bg-green-100 dark:bg-green-900/30 rounded-lg">
                  <Wallet className="h-6 w-6 text-green-600 dark:text-green-400" />
                </div>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Saques</h2>
              </div>
              <p className="text-gray-600 dark:text-gray-400 mb-4">
                {settings?.paymentMode === 'CENTRALIZED'
                  ? 'Solicite saques para sua conta PIX quando tiver saldo disponível.'
                  : 'Com PIX direto, os valores vão para sua chave. Saques não se aplicam.'}
              </p>
              <Link
                href="/withdrawals"
                className="inline-flex items-center gap-2 text-blue-600 dark:text-blue-400 hover:underline font-medium"
              >
                <ExternalLink className="h-4 w-4" />
                Ir para Saques
              </Link>
            </div>
          </div>

          {/* Ações */}
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-100 dark:border-gray-700 p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex gap-3">
                <CreditCard className="h-6 w-6 text-gray-500 dark:text-gray-400" />
                <div>
                  <h3 className="font-semibold text-gray-900 dark:text-white">Gateways de pagamento</h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    Configure Stripe ou Mercado Pago para receber PIX e cartão
                  </p>
                </div>
              </div>
              <Link
                href="/payments/gateways"
                className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
              >
                Configurar gateways
              </Link>
            </div>
          </div>

        </div>
      )}
    </div>
  )
}
