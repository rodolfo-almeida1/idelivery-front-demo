'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Gift, Loader2, Star, Wallet, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatCurrency } from '@/lib/utils/format'
import {
  customerPhoneStorageKey,
  menuDeviceIdKey,
  menuLoyaltySessionKey,
  menuRedeemLoyaltyFlagKey,
} from '@/lib/constants/customer-storage'
import { formatBrazilPhoneForInput, normalizeDigits } from '@/lib/utils/brazil-phone'

type WalletData = {
  phone: string
  hasAnyProgram: boolean
  cashback: {
    enabled: boolean
    balance: number
    percent: number
    minOrderValue: number
    expiresInDays: number | null
  }
  loyaltyCard: {
    enabled: boolean
    requiredOrders: number
    reward: string
    progressInCurrentCycle: number
    remainingOrders: number
    hasRewardAvailable: boolean
    completedRewards: number
  }
}

type Step = 'loading' | 'phone' | 'code' | 'wallet' | 'empty'

type CustomerPromosPanelProps = {
  open: boolean
  tenantSlug: string
  primaryColor: string
  cardBg: string
  textPrimary: string
  textSecondary: string
  borderColor: string
  isDark: boolean
  onClose: () => void
  onGoToCheckout: () => void
}

function getOrCreateDeviceId(slug: string): string {
  if (typeof window === 'undefined') return ''
  const key = menuDeviceIdKey(slug)
  let id = localStorage.getItem(key)?.trim()
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(key, id)
  }
  return id
}

export function CustomerPromosPanel({
  open,
  tenantSlug,
  primaryColor,
  cardBg,
  textPrimary,
  textSecondary,
  borderColor,
  isDark,
  onClose,
  onGoToCheckout,
}: CustomerPromosPanelProps) {
  const [step, setStep] = useState<Step>('loading')
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [wallet, setWallet] = useState<WalletData | null>(null)

  const fetchWallet = useCallback(
    async (sessionToken: string) => {
      const res = await fetch(
        `/api/menu/loyalty-wallet?tenantSlug=${encodeURIComponent(tenantSlug)}`,
        { headers: { Authorization: `Bearer ${sessionToken}` } }
      )
      if (res.status === 401) return null
      if (!res.ok) throw new Error('Não foi possível carregar seus benefícios.')
      return (await res.json()) as WalletData
    },
    [tenantSlug]
  )

  const bootstrap = useCallback(async () => {
    if (typeof window === 'undefined') return
    setError('')
    setStep('loading')

    const savedPhone =
      localStorage.getItem(customerPhoneStorageKey(tenantSlug))?.trim() ||
      ''
    if (savedPhone) setPhone(formatBrazilPhoneForInput(savedPhone))

    const sessionToken = localStorage.getItem(menuLoyaltySessionKey(tenantSlug))?.trim()
    if (!sessionToken) {
      setStep('phone')
      return
    }

    try {
      const data = await fetchWallet(sessionToken)
      if (!data) {
        localStorage.removeItem(menuLoyaltySessionKey(tenantSlug))
        setStep('phone')
        return
      }
      setWallet(data)
      setStep(data.hasAnyProgram ? 'wallet' : 'empty')
    } catch {
      setStep('phone')
    }
  }, [fetchWallet, tenantSlug])

  useEffect(() => {
    if (open) void bootstrap()
  }, [open, bootstrap])

  const handleSendCode = async (event: FormEvent) => {
    event.preventDefault()
    const formatted = formatBrazilPhoneForInput(phone)
    const digits = normalizeDigits(formatted)
    if (digits.length < 10) {
      setError('Informe um WhatsApp válido.')
      return
    }
    setSending(true)
    setError('')
    try {
      const deviceId = getOrCreateDeviceId(tenantSlug)
      const res = await fetch('/api/menu/verify-device/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantSlug, phone: formatted, deviceId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data?.error || 'Não foi possível enviar o código.')
        return
      }
      setPhone(formatted)
      setStep('code')
    } catch {
      setError('Erro de conexão. Tente novamente.')
    } finally {
      setSending(false)
    }
  }

  const handleConfirmCode = async (event: FormEvent) => {
    event.preventDefault()
    if (code.trim().length < 4) {
      setError('Informe o código recebido no WhatsApp.')
      return
    }
    setConfirming(true)
    setError('')
    try {
      const deviceId = getOrCreateDeviceId(tenantSlug)
      const res = await fetch('/api/menu/verify-device/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantSlug, phone, deviceId, code: code.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data?.error || 'Código inválido.')
        return
      }
      const sessionToken = String(data.sessionToken || '')
      if (!sessionToken) {
        setError('Sessão inválida. Tente novamente.')
        return
      }
      localStorage.setItem(menuLoyaltySessionKey(tenantSlug), sessionToken)
      localStorage.setItem(customerPhoneStorageKey(tenantSlug), phone)
      const walletData = await fetchWallet(sessionToken)
      if (!walletData) {
        setError('Verificado, mas não foi possível carregar o saldo.')
        setStep('phone')
        return
      }
      setWallet(walletData)
      setCode('')
      setStep(walletData.hasAnyProgram ? 'wallet' : 'empty')
    } catch {
      setError('Erro de conexão. Tente novamente.')
    } finally {
      setConfirming(false)
    }
  }

  if (!open) return null

  const inputStyle = {
    borderColor: borderColor,
    backgroundColor: isDark ? '#111827' : '#ffffff',
    color: textPrimary,
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div
        className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl shadow-2xl sm:rounded-3xl"
        style={{ backgroundColor: cardBg, color: textPrimary }}
      >
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4" style={{ borderColor }}>
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-2xl"
              style={{ backgroundColor: `${primaryColor}18`, color: primaryColor }}
            >
              <Gift className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-tight">Meus benefícios</h2>
              <p className="text-xs" style={{ color: textSecondary }}>
                Cashback e cartão fidelidade
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 opacity-60 transition hover:opacity-100"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          {step === 'loading' && (
            <div className="flex items-center justify-center gap-2 py-10 text-sm" style={{ color: textSecondary }}>
              <Loader2 className="h-5 w-5 animate-spin" />
              Carregando...
            </div>
          )}

          {step === 'phone' && (
            <form onSubmit={handleSendCode} className="space-y-4">
              <p className="text-sm leading-relaxed" style={{ color: textSecondary }}>
                Confirme seu WhatsApp para ver cashback e carimbos. Enviamos um código só na primeira vez neste
                aparelho.
              </p>
              <label className="block">
                <span className="mb-1.5 block text-sm font-bold">Seu WhatsApp</span>
                <input
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(formatBrazilPhoneForInput(e.target.value))}
                  placeholder="(__) _____-____"
                  className="h-12 w-full rounded-xl border px-4 text-base font-semibold outline-none"
                  style={inputStyle}
                />
              </label>
              {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>}
              <Button
                type="submit"
                disabled={sending}
                className="h-12 w-full rounded-xl text-base font-black text-white"
                style={{ backgroundColor: primaryColor }}
              >
                {sending ? 'Enviando...' : 'Enviar código no WhatsApp'}
              </Button>
            </form>
          )}

          {step === 'code' && (
            <form onSubmit={handleConfirmCode} className="space-y-4">
              <p className="text-sm leading-relaxed" style={{ color: textSecondary }}>
                Digite o código de 6 dígitos enviado para <strong>{phone}</strong>.
              </p>
              <label className="block">
                <span className="mb-1.5 block text-sm font-bold">Código</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="h-12 w-full rounded-xl border px-4 text-center text-2xl font-black tracking-[0.3em] outline-none"
                  style={inputStyle}
                  autoComplete="one-time-code"
                />
              </label>
              {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>}
              <Button
                type="submit"
                disabled={confirming}
                className="h-12 w-full rounded-xl text-base font-black text-white"
                style={{ backgroundColor: primaryColor }}
              >
                {confirming ? 'Verificando...' : 'Confirmar'}
              </Button>
              <button
                type="button"
                className="w-full text-center text-xs font-semibold underline"
                style={{ color: textSecondary }}
                onClick={() => {
                  setStep('phone')
                  setCode('')
                  setError('')
                }}
              >
                Reenviar código
              </button>
            </form>
          )}

          {step === 'empty' && (
            <div className="space-y-3 py-6 text-center">
              <p className="text-sm" style={{ color: textSecondary }}>
                Esta loja ainda não ativou cashback nem cartão fidelidade.
              </p>
            </div>
          )}

          {step === 'wallet' && wallet && (
            <div className="space-y-4">
              {wallet.cashback.enabled && (
                <div
                  className="rounded-2xl border p-4"
                  style={{ borderColor: `${primaryColor}33`, backgroundColor: `${primaryColor}0d` }}
                >
                  <div className="mb-2 flex items-center gap-2 text-sm font-bold" style={{ color: primaryColor }}>
                    <Wallet className="h-4 w-4" />
                    Cashback
                  </div>
                  <p className="text-3xl font-black">{formatCurrency(wallet.cashback.balance)}</p>
                  <p className="mt-2 text-xs leading-relaxed" style={{ color: textSecondary }}>
                    Ganhe {wallet.cashback.percent}% em pedidos elegíveis
                    {wallet.cashback.minOrderValue > 0
                      ? ` (mín. ${formatCurrency(wallet.cashback.minOrderValue)})`
                      : ''}
                    . Use no checkout da próxima compra.
                  </p>
                </div>
              )}

              {wallet.loyaltyCard.enabled && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 dark:border-amber-800 dark:bg-amber-900/20">
                  <div className="mb-2 flex items-center gap-2 text-sm font-bold text-amber-800 dark:text-amber-300">
                    <Star className="h-4 w-4" />
                    Cartão fidelidade
                  </div>
                  {wallet.loyaltyCard.hasRewardAvailable ? (
                    <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                      Recompensa disponível: {wallet.loyaltyCard.reward}
                    </p>
                  ) : (
                    <p className="text-sm text-amber-800 dark:text-amber-300">
                      {wallet.loyaltyCard.progressInCurrentCycle}/{wallet.loyaltyCard.requiredOrders} pedidos — faltam{' '}
                      {wallet.loyaltyCard.remainingOrders} para: {wallet.loyaltyCard.reward}
                    </p>
                  )}
                  <div className="mt-3 flex gap-1">
                    {Array.from({ length: wallet.loyaltyCard.requiredOrders }).map((_, i) => (
                      <div
                        key={i}
                        className="h-2 flex-1 rounded-full"
                        style={{
                          backgroundColor:
                            i < wallet.loyaltyCard.progressInCurrentCycle ? primaryColor : `${borderColor}`,
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}

              {wallet.loyaltyCard.hasRewardAvailable && (
                <Button
                  type="button"
                  onClick={() => {
                    if (typeof window !== 'undefined') {
                      sessionStorage.setItem(menuRedeemLoyaltyFlagKey(tenantSlug), '1')
                    }
                    onClose()
                    onGoToCheckout()
                  }}
                  className="h-12 w-full rounded-xl text-base font-black text-white"
                  style={{ backgroundColor: primaryColor }}
                >
                  Usar recompensa no pedido
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
