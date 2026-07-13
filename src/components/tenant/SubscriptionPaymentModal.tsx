'use client'

import { useEffect, useMemo, useState } from 'react'
import type { SubscriptionTier } from '@prisma/client'
import { toast } from '@/hooks/useToast'

type Cycle = 'monthly' | 'quarterly' | 'annual'

type Props = {
  open: boolean
  cycle: Cycle | null
  tier: SubscriptionTier | null
  title: string
  amount: number
  onClose: () => void
  onPaid: () => void
}

type CardBrand = 'visa' | 'mastercard' | 'elo' | 'hipercard' | 'unknown'
type PaymentMethod = 'pix' | 'card'

function onlyDigits(value: string): string {
  return value.replace(/\D/g, '')
}

function formatCardNumber(value: string): string {
  const digits = onlyDigits(value).slice(0, 19)
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ').trim()
}

function formatExpiryMonth(value: string): string {
  return onlyDigits(value).slice(0, 2)
}

function formatExpiryYear(value: string): string {
  return onlyDigits(value).slice(0, 2)
}

function formatCvv(value: string): string {
  return onlyDigits(value).slice(0, 4)
}

function formatCpf(value: string): string {
  const digits = onlyDigits(value).slice(0, 11)
  if (digits.length <= 3) return digits
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}

function detectCardBrand(cardNumber: string): CardBrand {
  const digits = onlyDigits(cardNumber)
  if (digits.startsWith('4')) return 'visa'
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'mastercard'
  if (/^(4011|4312|4389|4514|4576|5041|6277|6362|6363|6504|6505|6509|6516|6550)/.test(digits)) return 'elo'
  if (/^(3841|6062|6370|6375|6376|6374)/.test(digits)) return 'hipercard'
  return 'unknown'
}

function isValidLuhn(cardNumber: string): boolean {
  const digits = onlyDigits(cardNumber)
  if (digits.length < 13) return false
  let sum = 0
  let shouldDouble = false
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i])
    if (shouldDouble) {
      digit *= 2
      if (digit > 9) digit -= 9
    }
    sum += digit
    shouldDouble = !shouldDouble
  }
  return sum % 10 === 0
}

function addMonthsLabel(cycle: Cycle): string {
  const next = new Date()
  const months = cycle === 'monthly' ? 1 : cycle === 'quarterly' ? 3 : 12
  next.setMonth(next.getMonth() + months)
  return next.toLocaleDateString('pt-BR')
}

function CardBrandLogo({ brand, active }: { brand: Exclude<CardBrand, 'unknown'>; active: boolean }) {
  const baseClass = `inline-flex min-w-[78px] items-center justify-center rounded-md border px-2 py-1 text-[11px] font-bold transition ${
    active
      ? 'ring-2 ring-blue-400/70'
      : 'opacity-85'
  }`
  if (brand === 'visa') {
    return (
      <span className={`${baseClass} border-blue-500/70 bg-white text-blue-700`}>
        VISA
      </span>
    )
  }
  if (brand === 'mastercard') {
    return (
      <span className={`${baseClass} border-slate-300 bg-white text-slate-700`}>
        <span className="relative mr-1.5 inline-flex h-3.5 w-5 items-center">
          <span className="absolute left-0 h-3.5 w-3.5 rounded-full bg-red-500" />
          <span className="absolute right-0 h-3.5 w-3.5 rounded-full bg-yellow-400/95" />
        </span>
        Mastercard
      </span>
    )
  }
  if (brand === 'elo') {
    return (
      <span className={`${baseClass} border-zinc-700/70 bg-zinc-900 text-white`}>
        <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-yellow-300" />
        ELO
      </span>
    )
  }
  return (
    <span className={`${baseClass} border-red-500/70 bg-white text-red-600`}>
      Hipercard
    </span>
  )
}

export function SubscriptionPaymentModal({
  open,
  cycle,
  tier,
  title,
  amount,
  onClose,
  onPaid,
}: Props) {
  const [publicKey, setPublicKey] = useState('')
  const [loading, setLoading] = useState(false)
  const [pixLoading, setPixLoading] = useState(false)
  const [cardLoading, setCardLoading] = useState(false)
  const [pixCode, setPixCode] = useState<string | null>(null)
  const [pixQrBase64, setPixQrBase64] = useState<string | null>(null)
  const [pixTicketUrl, setPixTicketUrl] = useState<string | null>(null)
  const [pixPaymentId, setPixPaymentId] = useState<string | null>(null)
  const [pixStatus, setPixStatus] = useState<string | null>(null)
  const [cardNumber, setCardNumber] = useState('')
  const [cardHolder, setCardHolder] = useState('')
  const [cardExpMonth, setCardExpMonth] = useState('')
  const [cardExpYear, setCardExpYear] = useState('')
  const [cardCvv, setCardCvv] = useState('')
  const [payerEmail, setPayerEmail] = useState('')
  const [payerCpf, setPayerCpf] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod | null>(null)
  const [summaryAmount, setSummaryAmount] = useState<number | null>(null)
  const [summaryRecurring, setSummaryRecurring] = useState<number | null>(null)

  const cardBrand = useMemo(() => detectCardBrand(cardNumber), [cardNumber])
  const cardDigits = useMemo(() => onlyDigits(cardNumber), [cardNumber])
  const normalizedCpf = useMemo(() => onlyDigits(payerCpf), [payerCpf])
  const monthNumber = useMemo(() => Number(cardExpMonth), [cardExpMonth])
  const yearNumber = useMemo(() => Number(cardExpYear), [cardExpYear])
  const cardNumberLooksValid = useMemo(() => isValidLuhn(cardNumber), [cardNumber])
  const cardHolderValid = cardHolder.trim().length >= 5
  const monthValid = Number.isFinite(monthNumber) && monthNumber >= 1 && monthNumber <= 12
  const yearValid = Number.isFinite(yearNumber) && yearNumber >= 24
  const cvvValid = cardCvv.trim().length >= 3
  const emailValid = isValidEmail(payerEmail)
  const cpfValid = normalizedCpf.length === 11

  const cardFormValid =
    cardNumberLooksValid && cardHolderValid && monthValid && yearValid && cvvValid && emailValid && cpfValid

  const cycleLabel = cycle === 'monthly' ? 'Mensal' : cycle === 'quarterly' ? 'Trimestral' : 'Anual'
  const nextBillingLabel = cycle ? addMonthsLabel(cycle) : ''
  const displayCharge = summaryAmount ?? amount

  useEffect(() => {
    if (!open || !cycle) return
    let active = true
    setLoading(true)
    setError(null)
    setSummaryAmount(null)
    setSummaryRecurring(null)
    ;(async () => {
      try {
        const tierQuery = tier ? `&tier=${encodeURIComponent(tier)}` : ''
        const res = await fetch(`/api/subscriptions/payment-config?cycle=${cycle}${tierQuery}`, {
          credentials: 'include',
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || 'Falha ao carregar configurações de pagamento')
        if (!active) return
        setPublicKey(String(data.publicKey || ''))
        setSummaryAmount(typeof data.amount === 'number' ? data.amount : null)
        setSummaryRecurring(typeof data.recurringAmount === 'number' ? data.recurringAmount : null)
        setPixCode(null)
        setPixQrBase64(null)
        setPixTicketUrl(null)
        setPixPaymentId(null)
        setPixStatus(null)
      } catch (e) {
        if (!active) return
        setError(e instanceof Error ? e.message : 'Erro ao carregar checkout')
        setSummaryAmount(null)
        setSummaryRecurring(null)
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [open, cycle, tier])

  useEffect(() => {
    if (!open) return
    setSelectedMethod(null)
  }, [open, cycle, tier])

  const handleGeneratePix = async () => {
    if (!cycle || pixLoading) return
    setPixLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/subscriptions/process-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          cycle,
          tier: tier ?? undefined,
          formData: { payment_method_id: 'pix' },
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Não foi possível gerar PIX agora.')

      const nextAction = data?.nextAction || {}
      const code = typeof nextAction.qrCode === 'string' ? nextAction.qrCode : null
      const qrB64 = typeof nextAction.qrCodeBase64 === 'string' ? nextAction.qrCodeBase64 : null
      const ticket = typeof nextAction.ticketUrl === 'string' ? nextAction.ticketUrl : null
      const paymentId = data?.paymentId ? String(data.paymentId) : null
      if (!code) throw new Error('PIX retornou sem código copia e cola.')

      setPixCode(code)
      setPixQrBase64(qrB64)
      setPixTicketUrl(ticket)
      setPixPaymentId(paymentId)
      setPixStatus(String(data?.status || 'pending').toLowerCase())
      toast({
        title: 'PIX gerado com sucesso',
        description: 'Use o QR Code ou o copia e cola abaixo.',
        variant: 'success',
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao gerar PIX')
    } finally {
      setPixLoading(false)
    }
  }

  const handlePayCardRecurring = async () => {
    if (cardLoading || !cycle) return
    setCardLoading(true)
    setError(null)
    try {
      const normalizedNumber = cardNumber.replace(/\s+/g, '').replace(/\D/g, '')
      const mm = Number(cardExpMonth)
      const yy = Number(cardExpYear)
      if (!publicKey) throw new Error('Chave pública do Mercado Pago indisponível.')
      if (!isValidLuhn(normalizedNumber)) throw new Error('Número do cartão inválido.')
      if (!cardHolder.trim()) throw new Error('Informe o nome impresso no cartão.')
      if (!Number.isFinite(mm) || mm < 1 || mm > 12) throw new Error('Mês de validade inválido.')
      if (!Number.isFinite(yy) || yy < 24) throw new Error('Ano de validade inválido.')
      if (cardCvv.trim().length < 3) throw new Error('CVV inválido.')
      if (!payerEmail.trim()) throw new Error('Informe o e-mail do pagador.')
      if (!isValidEmail(payerEmail)) throw new Error('E-mail do pagador inválido.')
      if (normalizedCpf.length !== 11) throw new Error('Informe um CPF válido com 11 dígitos.')

      const tokenResponse = await fetch(
        `https://api.mercadopago.com/v1/card_tokens?public_key=${encodeURIComponent(publicKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            card_number: normalizedNumber,
            expiration_month: mm,
            expiration_year: 2000 + yy,
            security_code: cardCvv.trim(),
            cardholder: {
              name: cardHolder.trim(),
              identification: {
                type: 'CPF',
                number: normalizedCpf,
              },
            },
          }),
        }
      )

      const tokenData = await tokenResponse.json().catch(() => ({}))
      if (!tokenResponse.ok || !tokenData?.id) {
        throw new Error(tokenData?.message || 'Não foi possível tokenizar o cartão.')
      }

      const recurringTokenResponse = await fetch(
        `https://api.mercadopago.com/v1/card_tokens?public_key=${encodeURIComponent(publicKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            card_number: normalizedNumber,
            expiration_month: mm,
            expiration_year: 2000 + yy,
            security_code: cardCvv.trim(),
            cardholder: {
              name: cardHolder.trim(),
              identification: {
                type: 'CPF',
                number: normalizedCpf,
              },
            },
          }),
        }
      )
      const recurringTokenData = await recurringTokenResponse.json().catch(() => ({}))
      if (!recurringTokenResponse.ok || !recurringTokenData?.id) {
        throw new Error(recurringTokenData?.message || 'Não foi possível preparar token da recorrência.')
      }

      const res = await fetch('/api/subscriptions/process-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          cycle,
          tier: tier ?? undefined,
          formData: {
            mode: 'recurring_card',
            immediateCardToken: tokenData.id,
            recurringCardToken: recurringTokenData.id,
            paymentMethodId: tokenData.payment_method_id || recurringTokenData.payment_method_id || 'visa',
            payerEmail: payerEmail.trim(),
          },
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Não foi possível criar assinatura recorrente.')

      if (typeof data?.warning === 'string' && data.warning.trim()) {
        toast({
          title: 'Pagamento aprovado com observação',
          description: data.warning,
          variant: 'default',
        })
      }

      const status = String(data.status || '').toLowerCase()
      if (status === 'approved') {
        toast({ title: 'Assinatura recorrente ativada!', variant: 'success' })
        onPaid()
        onClose()
      } else {
        toast({
          title: 'Assinatura criada',
          description: 'Estamos aguardando confirmação da operadora.',
          variant: 'default',
        })
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao processar cartão')
    } finally {
      setCardLoading(false)
    }
  }

  const handleCopyPixCode = async () => {
    if (!pixCode) return
    try {
      await navigator.clipboard.writeText(pixCode)
      toast({ title: 'Código PIX copiado', variant: 'success' })
    } catch {
      toast({ title: 'Não foi possível copiar o código PIX', variant: 'destructive' })
    }
  }

  useEffect(() => {
    if (!open || !cycle || selectedMethod !== 'pix' || !pixPaymentId) return
    let stopped = false
    const poll = async () => {
      try {
        const res = await fetch(
          `/api/subscriptions/payment-status?paymentId=${encodeURIComponent(pixPaymentId)}&cycle=${encodeURIComponent(cycle)}`,
          { credentials: 'include', cache: 'no-store' }
        )
        const data = await res.json().catch(() => ({}))
        if (!res.ok || stopped) return
        const status = String(data?.status || '').toLowerCase()
        setPixStatus(status)
        if (data?.activated || status === 'approved') {
          toast({
            title: 'Pagamento confirmado!',
            description: 'Assinatura ativada com sucesso.',
            variant: 'success',
          })
          onPaid()
          onClose()
        }
      } catch {
        // Ignora erro transitório de polling e tenta no próximo ciclo.
      }
    }

    void poll()
    const timer = window.setInterval(() => {
      void poll()
    }, 4000)
    return () => {
      stopped = true
      window.clearInterval(timer)
    }
  }, [open, cycle, selectedMethod, pixPaymentId, onPaid, onClose])

  if (!open || !cycle) return null

  return (
    <div className="fixed inset-0 z-[80] bg-black/60 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-gray-900 p-5 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">{title}</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
              Finalize sem sair do painel. Pagamento seguro via Mercado Pago.
            </p>
          </div>
          <button onClick={onClose} className="text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-300">
            Fechar
          </button>
        </div>

        {error ? (
          <div className="rounded-lg bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 p-3 text-sm">
            <p>{error}</p>
          </div>
        ) : null}

        {loading ? (
          <div className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">Carregando opções de pagamento...</div>
        ) : null}

        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/60 dark:bg-blue-950/25">
          <p className="text-xs font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">Resumo do plano</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            <div>
              <p className="text-[11px] text-blue-700/80 dark:text-blue-300/80">Valor</p>
              <p className="text-sm font-bold text-blue-900 dark:text-blue-100">
                R$ {displayCharge.toFixed(2).replace('.', ',')}
              </p>
              {summaryRecurring != null ? (
                <p className="mt-1 text-[11px] font-medium leading-snug text-blue-800/90 dark:text-blue-200/90">
                  Próximas cobranças no cartão (recorrência): R$ {summaryRecurring.toFixed(2).replace('.', ',')} / mês
                </p>
              ) : null}
            </div>
            <div>
              <p className="text-[11px] text-blue-700/80 dark:text-blue-300/80">Ciclo</p>
              <p className="text-sm font-bold text-blue-900 dark:text-blue-100">{cycleLabel}</p>
            </div>
            <div>
              <p className="text-[11px] text-blue-700/80 dark:text-blue-300/80">Próxima cobrança</p>
              <p className="text-sm font-bold text-blue-900 dark:text-blue-100">{nextBillingLabel}</p>
            </div>
          </div>
        </div>

        {!selectedMethod ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setSelectedMethod('pix')}
              className="rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-blue-400 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-700 dark:hover:bg-blue-950/20"
            >
              <p className="text-sm font-semibold text-gray-900 dark:text-white">PIX</p>
              <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">
                Pagamento instantaneo com QR Code e copia e cola.
              </p>
              <span className="mt-3 inline-flex rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white">
                Escolher PIX
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedMethod('card')}
              className="rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-violet-400 hover:bg-violet-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-violet-700 dark:hover:bg-violet-950/20"
            >
              <p className="text-sm font-semibold text-gray-900 dark:text-white">Cartao recorrente</p>
              <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">
                Assinatura automatica com debito mensal no cartao.
              </p>
              <span className="mt-3 inline-flex rounded-md bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white">
                Escolher cartao
              </span>
            </button>
          </div>
        ) : null}

        {selectedMethod === 'pix' ? (
          <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-gray-900 dark:text-white">Pagamento via PIX</p>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  Gere o QR Code e o copia e cola aqui mesmo, sem redirecionar.
                </p>
                {pixPaymentId ? (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1">
                    Status atual: {pixStatus || 'aguardando confirmação'}
                  </p>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedMethod(null)}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  onClick={() => void handleGeneratePix()}
                  disabled={pixLoading}
                  className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {pixLoading ? 'Gerando PIX...' : 'Gerar PIX agora'}
                </button>
              </div>
            </div>

            {pixQrBase64 || pixCode ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-[160px_1fr] sm:items-start">
                <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
                  {pixQrBase64 ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`data:image/png;base64,${pixQrBase64}`}
                      alt="QR Code PIX"
                      className="h-[140px] w-[140px] mx-auto"
                    />
                  ) : (
                    <div className="h-[140px] w-[140px] mx-auto grid place-items-center text-xs text-slate-500">
                      QR indisponível
                    </div>
                  )}
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Codigo copia e cola</p>
                  <textarea
                    readOnly
                    value={pixCode || ''}
                    className="min-h-[90px] w-full rounded-md border border-slate-300 bg-slate-50 p-2 text-xs text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyPixCode()}
                      className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                    >
                      Copiar codigo PIX
                    </button>
                    {pixTicketUrl ? (
                      <a
                        href={pixTicketUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                      >
                        Abrir comprovante PIX
                      </a>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {selectedMethod === 'card' ? (
          <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-gray-900 dark:text-white">Cartao recorrente</p>
                <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                  Ative a assinatura recorrente com cartao, sem sair do painel.
                </p>
                <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">
                  Voce pode cancelar a assinatura quando quiser, sem fidelidade.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMethod(null)}
                className="inline-flex items-center justify-center rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Voltar
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {(['visa', 'mastercard', 'elo', 'hipercard'] as const).map((brand) => (
                <CardBrandLogo key={brand} brand={brand} active={cardBrand === brand} />
              ))}
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <input
              value={cardNumber}
              onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
              placeholder="Número do cartão"
              className={`h-10 rounded-md border bg-white px-3 text-sm dark:bg-slate-800 dark:text-slate-100 ${
                cardDigits.length === 0
                  ? 'border-slate-300 dark:border-slate-600'
                  : cardNumberLooksValid
                  ? 'border-emerald-500'
                  : 'border-red-500'
              }`}
              inputMode="numeric"
              autoComplete="cc-number"
            />
            <input
              value={cardHolder}
              onChange={(e) => setCardHolder(e.target.value)}
              placeholder="Nome impresso no cartão"
              className={`h-10 rounded-md border bg-white px-3 text-sm dark:bg-slate-800 dark:text-slate-100 ${
                cardHolder.length === 0
                  ? 'border-slate-300 dark:border-slate-600'
                  : cardHolderValid
                  ? 'border-emerald-500'
                  : 'border-red-500'
              }`}
              autoComplete="cc-name"
            />
            <input
              value={cardExpMonth}
              onChange={(e) => setCardExpMonth(formatExpiryMonth(e.target.value))}
              placeholder="Mês (MM)"
              className={`h-10 rounded-md border bg-white px-3 text-sm dark:bg-slate-800 dark:text-slate-100 ${
                cardExpMonth.length === 0
                  ? 'border-slate-300 dark:border-slate-600'
                  : monthValid
                  ? 'border-emerald-500'
                  : 'border-red-500'
              }`}
              inputMode="numeric"
              autoComplete="cc-exp-month"
            />
            <input
              value={cardExpYear}
              onChange={(e) => setCardExpYear(formatExpiryYear(e.target.value))}
              placeholder="Ano (YY)"
              className={`h-10 rounded-md border bg-white px-3 text-sm dark:bg-slate-800 dark:text-slate-100 ${
                cardExpYear.length === 0
                  ? 'border-slate-300 dark:border-slate-600'
                  : yearValid
                  ? 'border-emerald-500'
                  : 'border-red-500'
              }`}
              inputMode="numeric"
              autoComplete="cc-exp-year"
            />
            <input
              value={cardCvv}
              onChange={(e) => setCardCvv(formatCvv(e.target.value))}
              placeholder="CVV"
              className={`h-10 rounded-md border bg-white px-3 text-sm dark:bg-slate-800 dark:text-slate-100 ${
                cardCvv.length === 0
                  ? 'border-slate-300 dark:border-slate-600'
                  : cvvValid
                  ? 'border-emerald-500'
                  : 'border-red-500'
              }`}
              inputMode="numeric"
              autoComplete="cc-csc"
            />
            <input
              value={payerCpf}
              onChange={(e) => setPayerCpf(formatCpf(e.target.value))}
              placeholder="CPF do pagador"
              className={`h-10 rounded-md border bg-white px-3 text-sm dark:bg-slate-800 dark:text-slate-100 ${
                payerCpf.length === 0
                  ? 'border-slate-300 dark:border-slate-600'
                  : cpfValid
                  ? 'border-emerald-500'
                  : 'border-red-500'
              }`}
              inputMode="numeric"
            />
          </div>
          {cardDigits.length > 0 && !cardNumberLooksValid ? (
            <p className="mt-2 text-xs text-red-500">Número do cartão inválido (checagem Luhn).</p>
          ) : null}
          <input
            value={payerEmail}
            onChange={(e) => setPayerEmail(e.target.value)}
            placeholder="E-mail do pagador"
            className={`mt-2 h-10 w-full rounded-md border bg-white px-3 text-sm dark:bg-slate-800 dark:text-slate-100 ${
              payerEmail.length === 0
                ? 'border-slate-300 dark:border-slate-600'
                : emailValid
                ? 'border-emerald-500'
                : 'border-red-500'
            }`}
            inputMode="email"
            autoComplete="email"
          />
          {payerEmail.length > 0 && !emailValid ? (
            <p className="mt-2 text-xs text-red-500">Informe um e-mail válido para continuar.</p>
          ) : null}
          <button
            type="button"
            onClick={() => void handlePayCardRecurring()}
            disabled={cardLoading || !cardFormValid}
            className="mt-3 inline-flex items-center rounded-md bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-60 dark:bg-slate-700 dark:hover:bg-slate-600"
          >
            {cardLoading ? 'Processando cartão...' : 'Pagar com cartão recorrente'}
          </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}

