'use client'

import { useState } from 'react'
import { Loader2, Ban, RotateCcw, CalendarPlus, MessageCircle, Settings2, X } from 'lucide-react'
import { toast } from 'sonner'
import { manageTenantSubscription, sendTrialExpiredWhatsAppForTenant } from '@/server/actions/admin'
import {
  TenantStatus,
  SubscriptionPlan,
  SubscriptionTier,
  SubscriptionBillingCycle,
} from '@prisma/client'
import { TIER_LABELS, BILLING_CYCLE_LABELS } from '@/lib/subscriptions/plan-capabilities'

type QuickAction = 'RENEW_7' | 'RENEW_30' | 'RENEW_90' | 'SUSPEND' | 'REACTIVATE'

const PLAN_OPTIONS: { value: SubscriptionPlan; label: string }[] = [
  { value: 'FREE', label: 'Gratuito' },
  { value: 'BASIC', label: 'Básico' },
  { value: 'PREMIUM', label: 'Premium' },
  { value: 'ENTERPRISE', label: 'Empresarial' },
]

const TIER_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Legado (sem bloqueio)' },
  { value: 'STARTER', label: TIER_LABELS.STARTER },
  { value: 'GROWTH', label: TIER_LABELS.GROWTH },
  { value: 'MASTER', label: TIER_LABELS.MASTER },
]

const BILLING_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Não definido' },
  { value: 'MONTHLY', label: BILLING_CYCLE_LABELS.MONTHLY },
  { value: 'QUARTERLY', label: BILLING_CYCLE_LABELS.QUARTERLY },
  { value: 'ANNUAL', label: BILLING_CYCLE_LABELS.ANNUAL },
]

export function TenantSubscriptionActions({
  tenantId,
  tenantName,
  status,
  currentPlan,
  currentTier,
  currentBillingCycle,
  currentExpiry,
}: {
  tenantId: string
  tenantName: string
  status: TenantStatus
  currentPlan?: SubscriptionPlan
  currentTier?: SubscriptionTier | null
  currentBillingCycle?: SubscriptionBillingCycle | null
  currentExpiry?: Date | string | null
}) {
  const [loadingAction, setLoadingAction] = useState<QuickAction | null>(null)
  const [sendingTrialNotice, setSendingTrialNotice] = useState(false)
  const [openManager, setOpenManager] = useState(false)

  const handleQuickAction = async (action: QuickAction) => {
    const labels: Record<QuickAction, string> = {
      RENEW_7: 'renovar por 7 dias',
      RENEW_30: 'renovar por 30 dias',
      RENEW_90: 'renovar por 90 dias',
      SUSPEND: 'suspender a assinatura',
      REACTIVATE: 'reativar a assinatura',
    }

    if (!confirm(`Deseja ${labels[action]} da loja ${tenantName}?`)) return

    setLoadingAction(action)
    try {
      const result = await manageTenantSubscription(tenantId, action)
      if (!result.success) {
        toast.error(result.error || 'Erro ao atualizar assinatura')
        return
      }

      const successText: Record<QuickAction, string> = {
        RENEW_7: 'Assinatura renovada por 7 dias.',
        RENEW_30: 'Assinatura renovada por 30 dias.',
        RENEW_90: 'Assinatura renovada por 90 dias.',
        SUSPEND: 'Assinatura suspensa com sucesso.',
        REACTIVATE: 'Assinatura reativada com sucesso.',
      }

      toast.success(successText[action])
    } catch {
      toast.error('Erro de conexão ao atualizar assinatura.')
    } finally {
      setLoadingAction(null)
    }
  }

  const isSuspended = status === 'SUSPENDED' || status === 'INACTIVE' || status === 'BLOCKED'
  const isFree = currentPlan === 'FREE'

  const handleSendTrialNotice = async () => {
    if (!confirm(`Enviar aviso de trial expirado por WhatsApp para a loja ${tenantName}?`)) return
    setSendingTrialNotice(true)
    try {
      const result = await sendTrialExpiredWhatsAppForTenant(tenantId)
      if (!result.success) {
        toast.error(result.error || 'Falha ao enviar aviso no WhatsApp.')
        return
      }
      toast.success('Aviso enviado no WhatsApp com sucesso.')
    } catch {
      toast.error('Erro de conexão ao enviar aviso no WhatsApp.')
    } finally {
      setSendingTrialNotice(false)
    }
  }

  return (
    <div className="flex items-center justify-end gap-1.5">
      <button
        onClick={() => setOpenManager(true)}
        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-blue-200 dark:border-blue-900/50 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 inline-flex items-center gap-1"
        title="Gerenciar plano e vencimento"
      >
        <Settings2 className="h-3.5 w-3.5" />
        Plano
      </button>

      <button
        onClick={() => handleQuickAction('RENEW_7')}
        disabled={!!loadingAction}
        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 inline-flex items-center gap-1"
        title="Renovar por 7 dias"
      >
        {loadingAction === 'RENEW_7' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CalendarPlus className="h-3.5 w-3.5" />}
        +7d
      </button>

      <button
        onClick={() => handleQuickAction('RENEW_30')}
        disabled={!!loadingAction}
        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 inline-flex items-center gap-1"
        title="Renovar por 30 dias (mantém plano atual)"
      >
        {loadingAction === 'RENEW_30' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CalendarPlus className="h-3.5 w-3.5" />}
        +30d
      </button>

      <button
        onClick={() => handleQuickAction('RENEW_90')}
        disabled={!!loadingAction}
        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
        title="Renovar por 90 dias (mantém plano atual)"
      >
        {loadingAction === 'RENEW_90' ? <Loader2 className="h-3.5 w-3.5 animate-spin inline" /> : '+90d'}
      </button>

      <button
        onClick={() => void handleSendTrialNotice()}
        disabled={sendingTrialNotice || !isFree}
        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-amber-200 dark:border-amber-900/50 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-900/20 disabled:opacity-50 inline-flex items-center gap-1"
        title={isFree ? 'Enviar aviso de fim do trial no WhatsApp' : 'Disponível para lojas FREE'}
      >
        {sendingTrialNotice ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageCircle className="h-3.5 w-3.5" />}
        Avisar trial
      </button>

      {isSuspended ? (
        <button
          onClick={() => handleQuickAction('REACTIVATE')}
          disabled={!!loadingAction}
          className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-green-600 border border-green-200 dark:border-green-900/50 hover:bg-green-50 dark:hover:bg-green-900/20 disabled:opacity-50 inline-flex items-center gap-1"
          title="Reativar assinatura"
        >
          {loadingAction === 'REACTIVATE' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
          Reativar
        </button>
      ) : (
        <button
          onClick={() => handleQuickAction('SUSPEND')}
          disabled={!!loadingAction}
          className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-amber-600 border border-amber-200 dark:border-amber-900/50 hover:bg-amber-50 dark:hover:bg-amber-900/20 disabled:opacity-50 inline-flex items-center gap-1"
          title="Suspender assinatura"
        >
          {loadingAction === 'SUSPEND' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Ban className="h-3.5 w-3.5" />}
          Suspender
        </button>
      )}

      {openManager && (
        <SubscriptionManagerModal
          tenantId={tenantId}
          tenantName={tenantName}
          currentPlan={currentPlan ?? 'FREE'}
          currentTier={currentTier ?? null}
          currentBillingCycle={currentBillingCycle ?? null}
          currentExpiry={currentExpiry ?? null}
          onClose={() => setOpenManager(false)}
        />
      )}
    </div>
  )
}

function SubscriptionManagerModal({
  tenantId,
  tenantName,
  currentPlan,
  currentTier,
  currentBillingCycle,
  currentExpiry,
  onClose,
}: {
  tenantId: string
  tenantName: string
  currentPlan: SubscriptionPlan
  currentTier: SubscriptionTier | null
  currentBillingCycle: SubscriptionBillingCycle | null
  currentExpiry: Date | string | null
  onClose: () => void
}) {
  const [plan, setPlan] = useState<SubscriptionPlan>(currentPlan)
  const [tier, setTier] = useState<string>(currentTier ?? '')
  const [billingCycle, setBillingCycle] = useState<string>(currentBillingCycle ?? '')
  const [days, setDays] = useState<string>('')
  const [expiryDate, setExpiryDate] = useState<string>(() => {
    if (!currentExpiry) return ''
    try {
      const d = new Date(currentExpiry)
      const yyyy = d.getFullYear()
      const mm = String(d.getMonth() + 1).padStart(2, '0')
      const dd = String(d.getDate()).padStart(2, '0')
      return `${yyyy}-${mm}-${dd}`
    } catch {
      return ''
    }
  })
  const [busy, setBusy] = useState<null | 'plan' | 'tier' | 'days' | 'expiry'>(null)

  const handleChangePlan = async () => {
    if (plan === currentPlan) {
      toast.info('O plano selecionado já é o atual.')
      return
    }
    if (!confirm(`Alterar plano da loja ${tenantName} para ${plan}?`)) return
    setBusy('plan')
    try {
      const r = await manageTenantSubscription(tenantId, 'CHANGE_PLAN', { plan })
      if (!r.success) {
        toast.error(r.error || 'Falha ao alterar plano.')
        return
      }
      toast.success(`Plano atualizado para ${plan}.`)
      onClose()
    } catch {
      toast.error('Erro de conexão ao alterar plano.')
    } finally {
      setBusy(null)
    }
  }

  const handleChangeTier = async () => {
    const nextTier = tier === '' ? null : (tier as SubscriptionTier)
    const nextCycle = billingCycle === '' ? null : (billingCycle as SubscriptionBillingCycle)
    const tierLabel =
      nextTier == null ? 'Legado (sem bloqueio)' : TIER_LABELS[nextTier]
    if (nextTier === currentTier && nextCycle === currentBillingCycle) {
      toast.info('Tier e ciclo já são os atuais.')
      return
    }
    if (!confirm(`Alterar pacote da loja ${tenantName} para ${tierLabel}?`)) return
    setBusy('tier')
    try {
      const r = await manageTenantSubscription(tenantId, 'CHANGE_TIER', {
        tier: nextTier,
        billingCycle: nextCycle,
      })
      if (!r.success) {
        toast.error(r.error || 'Falha ao alterar tier.')
        return
      }
      toast.success(`Pacote atualizado para ${tierLabel}.`)
      onClose()
    } catch {
      toast.error('Erro de conexão ao alterar tier.')
    } finally {
      setBusy(null)
    }
  }

  const handleAddDays = async () => {
    const n = Math.floor(Number(days))
    if (!Number.isFinite(n) || n < 1) {
      toast.error('Informe um número de dias válido (mínimo 1).')
      return
    }
    if (!confirm(`Adicionar ${n} dia(s) à assinatura da loja ${tenantName}?`)) return
    setBusy('days')
    try {
      const r = await manageTenantSubscription(tenantId, 'RENEW_CUSTOM', { days: n })
      if (!r.success) {
        toast.error(r.error || 'Falha ao adicionar dias.')
        return
      }
      toast.success(`Assinatura renovada por ${n} dia(s).`)
      onClose()
    } catch {
      toast.error('Erro de conexão ao adicionar dias.')
    } finally {
      setBusy(null)
    }
  }

  const handleSetExpiry = async () => {
    if (!expiryDate) {
      toast.error('Informe a nova data de vencimento.')
      return
    }
    if (!confirm(`Definir vencimento de ${tenantName} para ${expiryDate}?`)) return
    setBusy('expiry')
    try {
      const r = await manageTenantSubscription(tenantId, 'SET_EXPIRY', { expiryDate })
      if (!r.success) {
        toast.error(r.error || 'Falha ao definir vencimento.')
        return
      }
      toast.success(`Vencimento atualizado para ${expiryDate}.`)
      onClose()
    } catch {
      toast.error('Erro de conexão ao definir vencimento.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between p-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Gerenciar assinatura</h3>
            <p className="text-xs text-slate-500 mt-0.5">{tenantName}</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-left">
          <section className="space-y-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Pacote de funcionalidades (tier)
            </label>
            <div className="grid grid-cols-1 gap-2">
              <select
                value={tier}
                onChange={(e) => setTier(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none"
              >
                {TIER_OPTIONS.map((t) => (
                  <option key={t.value || 'legacy'} value={t.value}>
                    {t.label} {t.value === (currentTier ?? '') ? '(atual)' : ''}
                  </option>
                ))}
              </select>
              <select
                value={billingCycle}
                onChange={(e) => setBillingCycle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none"
              >
                {BILLING_OPTIONS.map((c) => (
                  <option key={c.value || 'none'} value={c.value}>
                    Ciclo: {c.label}
                  </option>
                ))}
              </select>
              <button
                onClick={handleChangeTier}
                disabled={busy !== null}
                className="w-full px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
              >
                {busy === 'tier' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Aplicar tier
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Legado = lojas antigas sem bloqueio. Novos cadastros usam tier Básico por padrão.
            </p>
          </section>

          <section className="space-y-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Plano legado (faturamento)
            </label>
            <div className="flex items-center gap-2">
              <select
                value={plan}
                onChange={(e) => setPlan(e.target.value as SubscriptionPlan)}
                className="flex-1 px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none"
              >
                {PLAN_OPTIONS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label} {p.value === currentPlan ? '(atual)' : ''}
                  </option>
                ))}
              </select>
              <button
                onClick={handleChangePlan}
                disabled={busy !== null}
                className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {busy === 'plan' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Aplicar plano
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Enum legado (FREE/BASIC/PREMIUM). O tier controla o que a loja pode usar.
            </p>
          </section>

          <section className="space-y-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Adicionar dias ao vencimento
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={3650}
                value={days}
                onChange={(e) => setDays(e.target.value)}
                placeholder="Ex.: 15"
                className="flex-1 px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none"
              />
              <button
                onClick={handleAddDays}
                disabled={busy !== null}
                className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {busy === 'days' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Renovar
              </button>
            </div>
          </section>

          <section className="space-y-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Definir data exata de vencimento
            </label>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none"
              />
              <button
                onClick={handleSetExpiry}
                disabled={busy !== null}
                className="px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {busy === 'expiry' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Salvar data
              </button>
            </div>
          </section>
        </div>

        <div className="px-5 py-3 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  )
}
