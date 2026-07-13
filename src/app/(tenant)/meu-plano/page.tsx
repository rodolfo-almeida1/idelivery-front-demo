'use client'

import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { CalendarClock, CreditCard, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  getPlanOfferById,
  parsePlanOfferId,
  type PlanOfferId,
  type PublicBillingCycle,
} from '@/lib/constants/landing-pricing'
import { PUBLIC_BILLING_CYCLE_LABELS } from '@/lib/constants/subscription-pricing'
import { SubscriptionPaymentModal } from '@/components/tenant/SubscriptionPaymentModal'
import { SubscriptionTierPricingCards, tierLabel } from '@/components/subscriptions/SubscriptionTierPricingCards'
import { toast } from 'sonner'
import type { SubscriptionBillingCycle, SubscriptionTier } from '@prisma/client'

type TenantPlanSettings = {
  name: string
  subscriptionPlan: 'FREE' | 'BASIC' | 'PREMIUM' | 'ENTERPRISE'
  subscriptionTier: SubscriptionTier | null
  subscriptionBillingCycle: SubscriptionBillingCycle | null
  subscriptionEnds: string | null
  isBlocked: boolean
}

type RecurringInfo = {
  id: string | null
  status: string | null
  reason: string | null
  payerEmail: string | null
  nextPaymentDate: string | null
  amount: number | null
  currency: string | null
  frequency: number | null
  frequencyType: string | null
}

type PaymentStatementItem = {
  id: string | null
  status: string | null
  amount: number
  dateCreated: string | null
  description: string | null
  paymentMethodId: string | null
}

type PaymentStatement = {
  totalPaid: number
  approvedCount: number
  items: PaymentStatementItem[]
}

const PLAN_LABEL: Record<TenantPlanSettings['subscriptionPlan'], string> = {
  FREE: 'Teste grátis',
  BASIC: 'Faturamento legado — Básico',
  PREMIUM: 'Faturamento legado — Premium',
  ENTERPRISE: 'Faturamento legado — Enterprise',
}

export default function MeuPlanoPage() {
  const searchParams = useSearchParams()
  const [loading, setLoading] = useState(true)
  const [billingCycle, setBillingCycle] = useState<PublicBillingCycle>('monthly')
  const [selectedOffer, setSelectedOffer] = useState<PlanOfferId | null>(null)
  const [settings, setSettings] = useState<TenantPlanSettings | null>(null)
  const [error, setError] = useState('')
  const [manageOpen, setManageOpen] = useState(false)
  const [manageLoading, setManageLoading] = useState(false)
  const [manageError, setManageError] = useState('')
  const [cancelLoading, setCancelLoading] = useState(false)
  const [recurring, setRecurring] = useState<RecurringInfo | null>(null)
  const [statement, setStatement] = useState<PaymentStatement | null>(null)
  const [statementOpen, setStatementOpen] = useState(false)

  useEffect(() => {
    const checkout = searchParams.get('checkout')
    if (checkout === 'subscription') {
      toast.success('Pagamento recebido!', {
        description: 'Seu plano será ativado em alguns instantes após a confirmação do Mercado Pago.',
        duration: 8000,
      })
    }
  }, [searchParams])

  useEffect(() => {
    async function loadSettings() {
      try {
        const response = await fetch('/api/tenant/settings', { credentials: 'include' })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.error || 'Erro ao carregar plano')
        setSettings({
          name: data.name || 'Minha loja',
          subscriptionPlan: data.subscriptionPlan || 'FREE',
          subscriptionTier: data.subscriptionTier ?? null,
          subscriptionBillingCycle: data.subscriptionBillingCycle ?? null,
          subscriptionEnds: data.subscriptionEnds || null,
          isBlocked: Boolean(data.isBlocked),
        })
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar plano')
      } finally {
        setLoading(false)
      }
    }
    loadSettings()
  }, [])

  const renewalDateLabel = useMemo(() => {
    if (!settings?.subscriptionEnds) return 'Sem data definida'
    return new Date(settings.subscriptionEnds).toLocaleDateString('pt-BR')
  }, [settings?.subscriptionEnds])

  const currentPlanLabel = useMemo(() => {
    if (!settings) return ''
    if (settings.subscriptionTier) {
      const cycle = settings.subscriptionBillingCycle
        ? PUBLIC_BILLING_CYCLE_LABELS[
            settings.subscriptionBillingCycle === 'MONTHLY'
              ? 'monthly'
              : settings.subscriptionBillingCycle === 'QUARTERLY'
                ? 'quarterly'
                : 'annual'
          ]
        : null
      return cycle ? `${tierLabel(settings.subscriptionTier)} · ${cycle}` : tierLabel(settings.subscriptionTier)
    }
    return PLAN_LABEL[settings.subscriptionPlan]
  }, [settings])

  const selectedOfferResolved = selectedOffer ? getPlanOfferById(selectedOffer) : null
  const parsedOffer = selectedOffer ? parsePlanOfferId(selectedOffer) : null

  async function loadRecurring() {
    setManageLoading(true)
    setManageError('')
    try {
      const response = await fetch('/api/subscriptions/recurring', { credentials: 'include', cache: 'no-store' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Erro ao carregar recorrência')
      setRecurring(data.recurring || null)
      setStatement(data.statement || null)
    } catch (err) {
      setManageError(err instanceof Error ? err.message : 'Erro ao carregar recorrência')
    } finally {
      setManageLoading(false)
    }
  }

  async function handleOpenManagePayment() {
    setManageOpen(true)
    setStatementOpen(false)
    await loadRecurring()
  }

  async function handleCancelRecurring() {
    if (cancelLoading) return
    setCancelLoading(true)
    setManageError('')
    try {
      const response = await fetch('/api/subscriptions/recurring', {
        method: 'DELETE',
        credentials: 'include',
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Não foi possível cancelar recorrência')
      await loadRecurring()
    } catch (err) {
      setManageError(err instanceof Error ? err.message : 'Erro ao cancelar recorrência')
    } finally {
      setCancelLoading(false)
    }
  }

  function statusLabel(status: string | null): string {
    const normalized = String(status || '').toLowerCase()
    if (normalized === 'approved') return 'Aprovado'
    if (normalized === 'authorized') return 'Autorizado'
    if (normalized === 'pending') return 'Pendente'
    if (normalized === 'in_process') return 'Em análise'
    if (normalized === 'rejected') return 'Recusado'
    if (normalized === 'cancelled') return 'Cancelado'
    if (normalized === 'paused') return 'Pausado'
    if (normalized === 'refunded') return 'Estornado'
    if (normalized === 'charged_back') return 'Chargeback'
    return normalized || 'Indefinido'
  }

  async function reloadSettings() {
    setLoading(true)
    try {
      const response = await fetch('/api/tenant/settings', { credentials: 'include' })
      const data = await response.json().catch(() => ({}))
      if (response.ok) {
        setSettings({
          name: data.name || 'Minha loja',
          subscriptionPlan: data.subscriptionPlan || 'FREE',
          subscriptionTier: data.subscriptionTier ?? null,
          subscriptionBillingCycle: data.subscriptionBillingCycle ?? null,
          subscriptionEnds: data.subscriptionEnds || null,
          isBlocked: Boolean(data.isBlocked),
        })
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full space-y-6">
      <div className="mobile-title-padding">
        <h1 className="text-xl font-bold text-gray-900 dark:text-white sm:text-2xl md:text-3xl">Meu Plano</h1>
        <p className="mt-1 text-xs text-gray-600 dark:text-gray-400 sm:text-sm">
          Escolha Básico, Crescimento ou Master — mensal, trimestral (−10%) ou anual (−20%).
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-gray-200 bg-white p-6 shadow dark:border-gray-700 dark:bg-gray-800">
          <p className="text-sm text-gray-500 dark:text-gray-400">Carregando informações do plano...</p>
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-300">
          {error}
        </div>
      ) : settings ? (
        <>
          <div className="relative overflow-hidden rounded-2xl border border-slate-700/70 bg-slate-900 p-5 shadow-xl sm:p-6">
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-blue-500/15 blur-3xl" />
              <div className="absolute -bottom-20 -left-16 h-56 w-56 rounded-full bg-cyan-500/10 blur-3xl" />
            </div>
            <div className="relative grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-blue-300">Plano atual</p>
                <h2 className="mt-1 text-xl font-bold text-white sm:text-2xl">{currentPlanLabel}</h2>
                <p className="mt-2 text-sm text-slate-300">{settings.name}</p>
                {settings.subscriptionPlan === 'FREE' ? (
                  <p className="mt-2 text-xs text-emerald-300">
                    Trial ativo: você experimenta o pacote Crescimento por 7 dias.
                  </p>
                ) : null}
                <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarClock className="h-4 w-4" /> Renovação: {renewalDateLabel}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4" /> Upgrade disponível
                  </span>
                </div>
              </div>
              <div className="rounded-xl border border-slate-700 bg-slate-800/70 p-4">
                <p className="text-xs uppercase tracking-wide text-slate-400">Status da conta</p>
                <p
                  className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                    settings.isBlocked ? 'bg-red-500/20 text-red-300' : 'bg-green-500/20 text-green-300'
                  }`}
                >
                  {settings.isBlocked ? 'Atenção: bloqueado' : 'Ativo'}
                </p>
                <div className="mt-4 inline-flex w-full">
                  <Button className="w-full" onClick={() => void handleOpenManagePayment()}>
                    <CreditCard className="mr-2 h-4 w-4" />
                    Gerenciar pagamento
                  </Button>
                </div>
              </div>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-xl sm:p-6">
            <div className="relative">
              <h3 className="text-lg font-semibold text-white">Pacotes e ciclos</h3>
              <p className="mt-1 text-sm text-slate-300">
                Selecione o pacote e o ciclo de cobrança. O pagamento ativa na hora após confirmação.
              </p>
              <div className="mt-5">
                <SubscriptionTierPricingCards
                  variant="panel"
                  billingCycle={billingCycle}
                  onBillingCycleChange={setBillingCycle}
                  onSelectPlan={setSelectedOffer}
                  currentTier={settings.subscriptionTier}
                  currentBillingCycle={settings.subscriptionBillingCycle}
                  selectingOfferId={selectedOffer}
                />
              </div>
            </div>
          </div>
        </>
      ) : null}

      <SubscriptionPaymentModal
        open={selectedOffer !== null}
        cycle={parsedOffer?.cycle ?? null}
        tier={parsedOffer?.tier ?? null}
        title={selectedOfferResolved?.name || 'Assinatura'}
        amount={selectedOfferResolved?.priceBrl ?? 0}
        onClose={() => setSelectedOffer(null)}
        onPaid={async () => {
          setSelectedOffer(null)
          await reloadSettings()
        }}
      />

      {manageOpen ? (
        <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-2xl dark:bg-gray-900">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-gray-900 dark:text-white">Gerenciar pagamento</h3>
                <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
                  Consulte ou cancele a recorrência do cartão da sua assinatura.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManageOpen(false)}
                className="text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-300"
              >
                Fechar
              </button>
            </div>

            {manageError ? (
              <div className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-300">
                {manageError}
              </div>
            ) : null}

            {manageLoading ? (
              <div className="mt-4 rounded-lg border border-slate-200 p-4 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
                Carregando dados da recorrência...
              </div>
            ) : recurring ? (
              <div className="mt-4 space-y-3">
                <div className="rounded-lg border border-slate-200 p-4 text-sm dark:border-slate-700">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">Recorrência ativa encontrada</p>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">Status: {statusLabel(recurring.status)}</p>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">
                    Valor:{' '}
                    {recurring.amount != null ? `R$ ${Number(recurring.amount).toFixed(2).replace('.', ',')}` : '-'}
                  </p>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">ID: {recurring.id || '-'}</p>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">
                    Próxima cobrança:{' '}
                    {recurring.nextPaymentDate
                      ? new Date(recurring.nextPaymentDate).toLocaleDateString('pt-BR')
                      : '-'}
                  </p>
                </div>
                <Button
                  variant="destructive"
                  onClick={() => void handleCancelRecurring()}
                  disabled={cancelLoading}
                  className="w-full"
                >
                  {cancelLoading ? 'Cancelando recorrência...' : 'Cancelar recorrência do cartão'}
                </Button>
                <button
                  type="button"
                  onClick={() => setStatementOpen((prev) => !prev)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  {statementOpen ? 'Esconder extrato de pagamentos' : 'Ver extrato de pagamentos'}
                </button>
                {statementOpen ? (
                  <div className="rounded-lg border border-slate-200 p-4 text-sm dark:border-slate-700">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      Total pago: R$ {Number(statement?.totalPaid || 0).toFixed(2).replace('.', ',')}
                    </p>
                    <p className="mt-1 text-slate-600 dark:text-slate-300">
                      Cobranças aprovadas: {Number(statement?.approvedCount || 0)}
                    </p>
                    <div className="mt-3 max-h-52 space-y-2 overflow-y-auto pr-1">
                      {(statement?.items || []).length === 0 ? (
                        <p className="text-slate-600 dark:text-slate-300">Sem cobranças encontradas ainda.</p>
                      ) : (
                        statement?.items.map((item) => (
                          <div
                            key={item.id || `${item.dateCreated}-${item.amount}`}
                            className="rounded-md border border-slate-200 p-2 dark:border-slate-700"
                          >
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              R$ {Number(item.amount || 0).toFixed(2).replace('.', ',')} •{' '}
                              {statusLabel(item.status)}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-300">
                              {item.dateCreated
                                ? new Date(item.dateCreated).toLocaleString('pt-BR')
                                : 'Data indisponível'}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="rounded-lg border border-slate-200 p-4 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
                  Nenhuma recorrência ativa encontrada para esta loja.
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}
