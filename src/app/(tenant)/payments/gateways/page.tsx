'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { ArrowLeft, Copy, CreditCard, Wallet, CheckCircle, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/hooks/useToast'

const GATEWAY_LABELS: Record<string, string> = {
  STRIPE: 'Stripe',
  MERCADO_PAGO: 'Mercado Pago',
  PAGSEGURO: 'PagSeguro',
  ASAAS: 'Asaas',
}

export default function PaymentGatewaysPage() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [configs, setConfigs] = useState<Record<string, any>>({})
  const [siteOrigin, setSiteOrigin] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [form, setForm] = useState({
    apiKey: '',
    apiSecret: '',
    publicKey: '',
    webhookSecret: '',
    clientSecret: '',
    isActive: false,
    receivingMode: 'TENANT_OWN_MP',
  })

  const loadConfigs = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/payment-gateways')
      if (!res.ok) throw new Error('Erro ao carregar')
      const data = await res.json()
      const map: Record<string, any> = {}
      for (const c of data.configs || []) map[c.gateway] = c
      setConfigs(map)
    } catch {
      toast({ title: 'Erro ao carregar configurações', variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadConfigs()
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    setSiteOrigin(window.location.origin.replace(/\/$/, ''))
  }, [])

  const mercadoPagoWebhookUrl =
    siteOrigin ? `${siteOrigin}/api/payment/webhook` : ''

  const copyMercadoPagoWebhookUrl = async () => {
    if (!mercadoPagoWebhookUrl) return
    try {
      await navigator.clipboard.writeText(mercadoPagoWebhookUrl)
      toast({ title: 'URL do webhook copiada.', variant: 'success' })
    } catch {
      toast({ title: 'Não foi possível copiar. Copie manualmente.', variant: 'destructive' })
    }
  }

  const handleSave = async (gateway: string) => {
    setSaving(true)
    try {
      const res = await fetch('/api/payment-gateways', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gateway,
          isActive: form.isActive,
          apiKey: form.apiKey.trim() || undefined,
          apiSecret: form.apiSecret.trim() || undefined,
          publicKey: form.publicKey.trim() || undefined,
          webhookSecret: form.webhookSecret.trim() || undefined,
          config: gateway === 'MERCADO_PAGO'
            ? {
                receivingMode: form.receivingMode,
                ...(form.clientSecret.trim() ? { clientSecret: form.clientSecret.trim() } : {}),
              }
            : undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar')
      toast({ title: 'Configuração salva!', variant: 'success' })
      setEditing(null)
      setForm({ apiKey: '', apiSecret: '', publicKey: '', webhookSecret: '', clientSecret: '', isActive: false, receivingMode: 'TENANT_OWN_MP' })
      loadConfigs()
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro ao salvar', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  const startEdit = (gateway: string) => {
    setEditing(gateway)
    setForm({
      apiKey: '',
      apiSecret: '',
      publicKey: '',
      webhookSecret: '',
      clientSecret: '',
      isActive: configs[gateway]?.isActive ?? false,
      receivingMode: configs[gateway]?.config?.receivingMode === 'PLATFORM_MASTER_MP' ? 'PLATFORM_MASTER_MP' : 'TENANT_OWN_MP',
    })
  }

  const gateways = ['STRIPE', 'MERCADO_PAGO']

  return (
    <div className="w-full">
      <div className="mb-4 md:mb-6 mobile-title-padding">
        <Link
          href="/payments"
          className="inline-flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 mb-4"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para Pagamentos
        </Link>
        <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 dark:text-white">
          Gateways de pagamento
        </h1>
        <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1">
          Configure Stripe ou Mercado Pago para receber pagamentos online
        </p>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-12 text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto" />
        </div>
      ) : (
        <div className="space-y-6">
          {gateways.map((gw) => {
            const cfg = configs[gw]
            const isEditing = editing === gw

            return (
              <div
                key={gw}
                className="bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-100 dark:border-gray-700 p-6"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-blue-100 dark:bg-blue-900/30 rounded-lg">
                      {gw === 'STRIPE' ? (
                        <CreditCard className="h-6 w-6 text-blue-600 dark:text-blue-400" />
                      ) : (
                        <Wallet className="h-6 w-6 text-green-600 dark:text-green-400" />
                      )}
                    </div>
                    <div>
                      <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                        {GATEWAY_LABELS[gw]}
                      </h2>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        {cfg?.isActive ? (
                          <span className="inline-flex items-center gap-1 text-green-600 dark:text-green-400">
                            <CheckCircle className="h-4 w-4" />
                            Configurado e ativo
                          </span>
                        ) : cfg?.hasApiKey ? (
                          <span className="text-amber-600 dark:text-amber-400">Configurado (inativo)</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-gray-500">
                            <XCircle className="h-4 w-4" />
                            Não configurado
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  {!isEditing && (
                    <Button variant="outline" onClick={() => startEdit(gw)}>
                      {cfg ? 'Editar' : 'Configurar'}
                    </Button>
                  )}
                </div>

                {gw === 'MERCADO_PAGO' && !isEditing && mercadoPagoWebhookUrl && (
                  <div className="mb-0 mt-4 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 px-4 py-3 text-sm text-amber-950 dark:text-amber-100">
                    <p className="font-medium mb-2">Webhook do Mercado Pago</p>
                    <p className="text-amber-900/90 dark:text-amber-200/90 mb-2">
                      Cadastre esta URL nas notificações do aplicativo (<strong>Suas integrações → Webhooks</strong>),
                      tema <strong>payment</strong>, para o pedido ser confirmado aqui quando o pagamento for aprovado.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                      <code className="flex-1 break-all rounded bg-white/80 dark:bg-gray-900/80 px-2 py-1.5 text-xs text-gray-900 dark:text-gray-100 border border-amber-200/60 dark:border-amber-900/40">
                        {mercadoPagoWebhookUrl}
                      </code>
                      <Button type="button" variant="outline" size="sm" onClick={copyMercadoPagoWebhookUrl}>
                        <Copy className="h-4 w-4 mr-1.5 shrink-0" />
                        Copiar
                      </Button>
                    </div>
                  </div>
                )}

                {isEditing && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      handleSave(gw)
                    }}
                    className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700 space-y-4"
                  >
                    {gw === 'MERCADO_PAGO' && form.receivingMode === 'PLATFORM_MASTER_MP' && (
                      <div className="rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20 p-3 text-sm text-blue-800 dark:text-blue-300">
                        No modo conta master, as credenciais são gerenciadas no painel admin master. Aqui você só escolhe o modo e ativa.
                      </div>
                    )}

                    {gw === 'MERCADO_PAGO' && form.receivingMode === 'TENANT_OWN_MP' && (
                      <div className="rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20 p-3 text-sm text-blue-800 dark:text-blue-300">
                        Use os dados do Mercado Pago: <strong>Public Key</strong>, <strong>Access Token</strong>,{' '}
                        <strong>Client ID</strong> e <strong>Client Secret</strong>.
                      </div>
                    )}

                    {gw === 'MERCADO_PAGO' && mercadoPagoWebhookUrl && (
                      <div className="rounded-md border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-4 text-sm text-amber-950 dark:text-amber-100 space-y-2">
                        <p className="font-semibold">URL do webhook (obrigatório para confirmar pagamentos)</p>
                        <p className="text-amber-900/95 dark:text-amber-200/90">
                          No aplicativo Mercado Pago vá em{' '}
                          <strong>Suas integrações → Webhooks → Configurar notificações</strong> e informe esta URL com
                          o tema de notificação <strong>Pagamentos</strong> ou <strong>payment</strong>. Sem isso o
                          pagamento pode ser aprovado no MP, mas o pedido continua pendente aqui.
                        </p>
                        <div className="flex flex-col sm:flex-row gap-2 sm:items-stretch">
                          <Input
                            readOnly
                            value={mercadoPagoWebhookUrl}
                            className="font-mono text-xs sm:text-sm bg-white/90 dark:bg-gray-900/80"
                            onFocus={(e) => e.target.select()}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            className="shrink-0 border-amber-300 dark:border-amber-800"
                            onClick={copyMercadoPagoWebhookUrl}
                          >
                            <Copy className="h-4 w-4 mr-2 shrink-0" />
                            Copiar URL
                          </Button>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="apiKey">{gw === 'MERCADO_PAGO' ? 'Access Token' : 'API Key / Secret Key'}</Label>
                        <Input
                          id="apiKey"
                          type="password"
                          value={form.apiKey}
                          onChange={(e) => setForm((f) => ({ ...f, apiKey: e.target.value }))}
                          placeholder={gw === 'STRIPE' ? 'sk_live_...' : 'APP_USR-...'}
                          autoComplete="off"
                        />
                      </div>
                      <div>
                        <Label htmlFor="publicKey">{gw === 'MERCADO_PAGO' ? 'Public Key' : 'Chave pública / Publishable Key'}</Label>
                        <Input
                          id="publicKey"
                          type="text"
                          value={form.publicKey}
                          onChange={(e) => setForm((f) => ({ ...f, publicKey: e.target.value }))}
                          placeholder={gw === 'STRIPE' ? 'pk_live_...' : 'Public Key'}
                          autoComplete="off"
                        />
                      </div>
                      <div>
                        <Label htmlFor="apiSecret">{gw === 'MERCADO_PAGO' ? 'Client ID (opcional)' : 'API Secret (opcional)'}</Label>
                        <Input
                          id="apiSecret"
                          type={gw === 'MERCADO_PAGO' ? 'text' : 'password'}
                          value={form.apiSecret}
                          onChange={(e) => setForm((f) => ({ ...f, apiSecret: e.target.value }))}
                          placeholder={gw === 'MERCADO_PAGO' ? 'Ex.: 1234567890' : '••••••••'}
                          autoComplete="off"
                        />
                      </div>
                      {gw === 'MERCADO_PAGO' ? (
                        <div>
                          <Label htmlFor="clientSecret">Client Secret (opcional)</Label>
                          <Input
                            id="clientSecret"
                            type="password"
                            value={form.clientSecret}
                            onChange={(e) => setForm((f) => ({ ...f, clientSecret: e.target.value }))}
                            placeholder="Client Secret"
                            autoComplete="off"
                          />
                        </div>
                      ) : (
                        <div>
                          <Label htmlFor="webhookSecret">Webhook Secret (opcional)</Label>
                          <Input
                            id="webhookSecret"
                            type="password"
                            value={form.webhookSecret}
                            onChange={(e) => setForm((f) => ({ ...f, webhookSecret: e.target.value }))}
                            placeholder="whsec_..."
                            autoComplete="off"
                          />
                        </div>
                      )}
                      {gw === 'MERCADO_PAGO' && (
                        <div className="md:col-span-2">
                          <Label htmlFor="webhookSecret">
                            Assinatura Secreta do Webhook{' '}
                            <span className="font-normal text-gray-500">(opcional, mas recomendado)</span>
                          </Label>
                          <Input
                            id="webhookSecret"
                            type="password"
                            value={form.webhookSecret}
                            onChange={(e) => setForm((f) => ({ ...f, webhookSecret: e.target.value }))}
                            placeholder="Gerada ao configurar a URL do webhook em Suas Integrações → Webhooks"
                            autoComplete="off"
                          />
                          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                            Encontre em <strong>Suas Integrações → Webhooks</strong> após cadastrar a URL acima. Garante que só o MP possa acionar confirmações.
                          </p>
                        </div>
                      )}
                      {gw === 'MERCADO_PAGO' && (
                        <div className="md:col-span-2">
                          <Label htmlFor="receivingMode">Conta de recebimento</Label>
                          <select
                            id="receivingMode"
                            value={form.receivingMode}
                            onChange={(e) => setForm((f) => ({ ...f, receivingMode: e.target.value }))}
                            className="mt-1 w-full h-10 rounded-md border border-input bg-background dark:bg-gray-700 dark:text-white dark:border-gray-600 px-3 py-2 text-sm"
                          >
                            <option value="TENANT_OWN_MP">Conta do lojista (credenciais deste tenant)</option>
                            <option value="PLATFORM_MASTER_MP">Conta master da plataforma</option>
                          </select>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="isActive"
                        checked={form.isActive}
                        onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                        className="rounded border-gray-300 dark:border-gray-600"
                      />
                      <Label htmlFor="isActive">Ativar este gateway</Label>
                    </div>
                    <div className="flex gap-2">
                      <Button type="submit" disabled={saving}>
                        {saving ? 'Salvando...' : 'Salvar'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setEditing(null)
                          setForm({ apiKey: '', apiSecret: '', publicKey: '', webhookSecret: '', clientSecret: '', isActive: false, receivingMode: 'TENANT_OWN_MP' })
                        }}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
