'use client'

import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import type { ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { signIn } from 'next-auth/react'
import { ArrowLeft, Check, Lock, Mail, MessageCircle, Sparkles, User, X } from 'lucide-react'
import { getLandingOfferById } from '@/lib/constants/landing-pricing'

function renderSignupPortal(node: ReactNode) {
  if (typeof document === 'undefined') return null
  return createPortal(node, document.body)
}

type SignupFormVariant = 'trial' | 'plan'
type SignupStep = 0 | 1 | 2

interface SignupFormProps {
  variant?: SignupFormVariant
  initialPlan?: string
  initialData?: {
    name?: string
    storeName?: string
    email?: string
    phone?: string
  }
  referralCodeFromUrl?: string | null
  onClose: () => void
}

const STEPS = [
  { label: 'Perfil', icon: User },
  { label: 'Contato', icon: Mail },
  { label: 'Senha', icon: Lock },
] as const

const inputClassName =
  'h-11 rounded-xl !border-zinc-700/80 !bg-zinc-900/80 !text-white shadow-none placeholder:!text-zinc-500 hover:!border-zinc-600 focus-visible:!border-sky-500 focus-visible:!ring-sky-500/25'

function VerifiedBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-400 ring-1 ring-emerald-500/25">
      <Check className="h-3 w-3" aria-hidden />
      OK
    </span>
  )
}

function OtpInput({
  value,
  onChange,
  disabled,
}: {
  value: string
  onChange: (v: string) => void
  disabled?: boolean
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([])

  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '')

  const setDigit = (index: number, char: string) => {
    const next = value.split('')
    next[index] = char
    onChange(next.join('').slice(0, 6))
  }

  return (
    <div className="flex justify-center gap-2">
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          type="text"
          inputMode="numeric"
          maxLength={1}
          value={digit}
          disabled={disabled}
          aria-label={`Dígito ${i + 1} do código`}
          className="h-11 w-10 rounded-xl border border-zinc-700/80 bg-zinc-900/80 text-center text-lg font-semibold text-white transition focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/25 disabled:opacity-50 sm:w-11"
          onChange={(e) => {
            const char = e.target.value.replace(/\D/g, '').slice(-1)
            setDigit(i, char)
            if (char && i < 5) refs.current[i + 1]?.focus()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !digit && i > 0) {
              refs.current[i - 1]?.focus()
            }
          }}
          onPaste={(e) => {
            e.preventDefault()
            const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
            if (pasted) {
              onChange(pasted)
              const focusIdx = Math.min(pasted.length, 5)
              refs.current[focusIdx]?.focus()
            }
          }}
        />
      ))}
    </div>
  )
}

type SignupAcquisition = {
  source?: string
  medium?: string
  campaign?: string
  term?: string
  content?: string
  fbclid?: string
  gclid?: string
  clickId?: string
  landingPage?: string
  referrerUrl?: string
  rawParams?: Record<string, string>
}

export function SignupForm({
  variant = 'trial',
  initialPlan = 'GROWTH_monthly',
  initialData,
  referralCodeFromUrl,
  onClose,
}: SignupFormProps) {
  const reservedOffer = useMemo(() => getLandingOfferById(initialPlan), [initialPlan])
  const isTrial = variant === 'trial'

  const [step, setStep] = useState<SignupStep>(0)
  const [slideDir, setSlideDir] = useState<'forward' | 'back'>('forward')

  const [loading, setLoading] = useState(false)
  const [postSignupLoading, setPostSignupLoading] = useState<'discount' | 'trial' | null>(null)
  const [sendingWaCode, setSendingWaCode] = useState(false)
  const [verifyingWaCode, setVerifyingWaCode] = useState(false)
  const [waCodeSent, setWaCodeSent] = useState(false)
  const [waVerified, setWaVerified] = useState(false)
  const [waCode, setWaCode] = useState('')
  const [waVerificationToken, setWaVerificationToken] = useState('')
  const [sendingEmailCode, setSendingEmailCode] = useState(false)
  const [verifyingEmailCode, setVerifyingEmailCode] = useState(false)
  const [emailCodeSent, setEmailCodeSent] = useState(false)
  const [emailVerified, setEmailVerified] = useState(false)
  const [emailCode, setEmailCode] = useState('')
  const [emailVerificationToken, setEmailVerificationToken] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [formData, setFormData] = useState({
    name: initialData?.name || '',
    storeName: initialData?.storeName || '',
    email: initialData?.email || '',
    phone: initialData?.phone || '',
    password: '',
    confirmPassword: '',
  })
  const [referralCode, setReferralCode] = useState('')
  const [acquisition, setAcquisition] = useState<SignupAcquisition>({})

  const goToStep = useCallback((next: SignupStep, dir: 'forward' | 'back') => {
    if (next === step) return
    setSlideDir(dir)
    setError('')
    setStep(next)
  }, [step])

  useEffect(() => {
    if (referralCodeFromUrl) {
      const c = referralCodeFromUrl.trim().toUpperCase()
      if (c) {
        setReferralCode(c)
        try {
          sessionStorage.setItem('affiliate_ref', c)
        } catch {
          /* ignore */
        }
      }
      return
    }
    try {
      const stored = sessionStorage.getItem('affiliate_ref')
      if (stored) setReferralCode(stored.trim().toUpperCase())
    } catch {
      /* ignore */
    }
  }, [referralCodeFromUrl])

  useEffect(() => {
    if (typeof window === 'undefined') return

    const params = new URLSearchParams(window.location.search)
    const rawParams: Record<string, string> = {}
    params.forEach((value, key) => {
      rawParams[key] = value
    })

    const next: SignupAcquisition = {
      source: params.get('utm_source') || undefined,
      medium: params.get('utm_medium') || undefined,
      campaign: params.get('utm_campaign') || undefined,
      term: params.get('utm_term') || undefined,
      content: params.get('utm_content') || undefined,
      fbclid: params.get('fbclid') || undefined,
      gclid: params.get('gclid') || undefined,
      clickId: params.get('click_id') || params.get('clickid') || undefined,
      landingPage: `${window.location.origin}${window.location.pathname}${window.location.search}`,
      referrerUrl: document.referrer || undefined,
      rawParams,
    }

    try {
      const key = 'idelivery_marketing_first_touch'
      const stored = sessionStorage.getItem(key)
      if (!stored && Object.keys(rawParams).length > 0) {
        sessionStorage.setItem(key, JSON.stringify(next))
      }
      const parsed = stored ? (JSON.parse(stored) as SignupAcquisition) : null
      setAcquisition(parsed || next)
    } catch {
      setAcquisition(next)
    }
  }, [])

  useEffect(() => {
    setWaVerified(false)
    setWaVerificationToken('')
    setWaCodeSent(false)
    setWaCode('')
  }, [formData.phone])

  useEffect(() => {
    setEmailVerified(false)
    setEmailVerificationToken('')
    setEmailCodeSent(false)
    setEmailCode('')
  }, [formData.email])

  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !success) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [success, onClose])

  const handleAdvanceStep0 = () => {
    if (!formData.name.trim() || !formData.storeName.trim()) {
      setError('Preencha seu nome e o nome da loja.')
      return
    }
    goToStep(1, 'forward')
  }

  const handleAdvanceStep1 = () => {
    if (!formData.email.trim()) {
      setError('Informe seu e-mail.')
      return
    }
    if (!formData.phone.trim()) {
      setError('Informe seu WhatsApp.')
      return
    }
    if (!emailVerified) {
      setError('Valide seu e-mail com o código enviado.')
      return
    }
    if (!waVerified) {
      setError('Valide seu WhatsApp com o código enviado.')
      return
    }
    goToStep(2, 'forward')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    if (!waVerified || !waVerificationToken) {
      setError('Valide seu WhatsApp antes de criar a conta.')
      setLoading(false)
      return
    }
    if (!emailVerified || !emailVerificationToken) {
      setError('Valide seu e-mail antes de criar a conta.')
      setLoading(false)
      return
    }

    if (formData.password !== formData.confirmPassword) {
      setError('As senhas não coincidem')
      setLoading(false)
      return
    }

    try {
      void fetch('/api/marketing/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          storeName: formData.storeName,
          email: formData.email,
          phone: formData.phone,
          acquisition: acquisition || undefined,
        }),
      }).catch(() => undefined)

      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          email: formData.email,
          password: formData.password,
          storeName: formData.storeName,
          phone: formData.phone,
          selectedPlan: initialPlan,
          referralCode: referralCode || undefined,
          whatsappVerificationToken: waVerificationToken,
          emailVerificationToken,
          acquisition: acquisition || undefined,
        }),
      })

      const result = await response.json()

      if (!response.ok) {
        setError(result.error || 'Erro ao criar conta')
        setLoading(false)
        return
      }

      setSuccess(true)
      toast.success('Conta criada com sucesso!')
      try {
        sessionStorage.removeItem('affiliate_ref')
        sessionStorage.removeItem('idelivery_marketing_first_touch')
      } catch {
        /* ignore */
      }
      setLoading(false)
    } catch {
      setError('Erro ao criar conta. Tente novamente.')
      setLoading(false)
    }
  }

  const handleSendEmailCode = async () => {
    setError('')
    setSendingEmailCode(true)
    try {
      const response = await fetch('/api/auth/register/email/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: formData.email }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Erro ao enviar código')
      setEmailCodeSent(true)
      setEmailVerified(false)
      setEmailVerificationToken('')
      toast.success('Código enviado para seu e-mail.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar código por e-mail')
    } finally {
      setSendingEmailCode(false)
    }
  }

  const handleVerifyEmailCode = async () => {
    if (!emailCodeSent || emailCode.length !== 6) return
    setError('')
    setVerifyingEmailCode(true)
    try {
      const response = await fetch('/api/auth/register/email/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: formData.email, code: emailCode }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Código inválido')
      setEmailVerified(true)
      setEmailVerificationToken(String(result.verificationToken || ''))
      toast.success('E-mail validado!')
    } catch (err) {
      setEmailVerified(false)
      setEmailVerificationToken('')
      setError(err instanceof Error ? err.message : 'Erro ao validar código')
    } finally {
      setVerifyingEmailCode(false)
    }
  }

  const handleSendWhatsAppCode = async () => {
    setError('')
    setSendingWaCode(true)
    try {
      const response = await fetch('/api/auth/register/whatsapp/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: formData.phone }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Erro ao enviar código')
      setWaCodeSent(true)
      setWaVerified(false)
      setWaVerificationToken('')
      toast.success('Código enviado no WhatsApp.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar código de WhatsApp')
    } finally {
      setSendingWaCode(false)
    }
  }

  const handleVerifyWhatsAppCode = async () => {
    if (!waCodeSent || waCode.length !== 6) return
    setError('')
    setVerifyingWaCode(true)
    try {
      const response = await fetch('/api/auth/register/whatsapp/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: formData.phone, code: waCode }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Código inválido')
      setWaVerified(true)
      setWaVerificationToken(String(result.verificationToken || ''))
      toast.success('WhatsApp validado!')
    } catch (err) {
      setWaVerified(false)
      setWaVerificationToken('')
      setError(err instanceof Error ? err.message : 'Erro ao validar código')
    } finally {
      setVerifyingWaCode(false)
    }
  }

  const handleAfterSignup = async (target: 'discount' | 'trial') => {
    if (postSignupLoading) return
    setPostSignupLoading(target)
    try {
      const loginResult = await signIn('credentials', {
        email: formData.email.trim().toLowerCase(),
        password: formData.password,
        redirect: false,
      })
      if (!loginResult?.ok || loginResult.error) {
        throw new Error('Não foi possível autenticar automaticamente. Faça login para continuar.')
      }

      if (target === 'discount') {
        window.location.href = '/onboarding?after=%2Fmeu-plano'
      } else {
        window.location.href = '/onboarding?after=%2Ftenant-dashboard'
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao continuar fluxo após cadastro')
      setPostSignupLoading(null)
    }
  }

  useEffect(() => {
    if (emailCode.length === 6 && emailCodeSent && !emailVerified && !verifyingEmailCode) {
      void handleVerifyEmailCode()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emailCode])

  useEffect(() => {
    if (waCode.length === 6 && waCodeSent && !waVerified && !verifyingWaCode) {
      void handleVerifyWhatsAppCode()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waCode])

  if (success) {
    return renderSignupPortal(
      <div
        className="fixed inset-0 z-[400] flex items-center justify-center bg-[#05080f]/90 p-4 backdrop-blur-md"
        role="dialog"
        aria-modal="true"
        aria-labelledby="signup-success-title"
      >
        <div className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-white/10 bg-zinc-950/95 p-8 text-center shadow-[0_32px_80px_-24px_rgba(0,0,0,0.8)]">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-emerald-500/10 to-transparent" />
          <div className="relative mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 ring-1 ring-emerald-500/30">
            <Check className="h-7 w-7 text-emerald-400" strokeWidth={2.5} aria-hidden />
          </div>
          <h2 id="signup-success-title" className="relative text-xl font-bold text-white">
            Conta criada!
          </h2>
          <p className="relative mt-2 text-sm leading-relaxed text-zinc-400">
            Teste grátis de <strong className="text-zinc-200">7 dias</strong> ativo no Crescimento.
            {!isTrial && reservedOffer ? (
              <span className="mt-1 block text-zinc-500">
                Plano: <strong className="text-zinc-300">{reservedOffer.name}</strong>
              </span>
            ) : null}
          </p>
          <p className="relative mb-5 mt-3 text-xs text-zinc-500">
            Próximo: endereço e dados do negócio — menos de 2 min.
          </p>
          <div className="relative space-y-2.5">
            <button
              type="button"
              onClick={() => void handleAfterSignup('trial')}
              disabled={postSignupLoading !== null}
              className="block w-full rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 py-3 text-sm font-semibold text-white shadow-lg shadow-sky-900/30 transition hover:from-sky-400 hover:to-blue-500 disabled:opacity-60"
            >
              {postSignupLoading === 'trial' ? 'Entrando...' : 'Continuar configuração'}
            </button>
            <button
              type="button"
              onClick={() => void handleAfterSignup('discount')}
              disabled={postSignupLoading !== null}
              className="block w-full rounded-xl border border-zinc-700 py-3 text-sm font-medium text-zinc-400 transition hover:border-zinc-600 hover:bg-white/5 disabled:opacity-60"
            >
              {postSignupLoading === 'discount' ? 'Entrando...' : 'Ver planos depois'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  const stepTitles = ['Quem é você?', 'Confirme seu contato', 'Crie sua senha']
  const stepEnterClass =
    slideDir === 'forward'
      ? 'animate-in fade-in slide-in-from-right-5 duration-300'
      : 'animate-in fade-in slide-in-from-left-5 duration-300'
  const stepSubtitles = [
    'Como você e sua loja se chamam',
    'Validamos e-mail e WhatsApp com código',
    'Último passo para entrar no painel',
  ]

  return renderSignupPortal(
    <div
      className="fixed inset-0 z-[400] flex items-center justify-center bg-[#05080f]/90 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="signup-form-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[400px] overflow-hidden rounded-3xl border border-white/10 bg-zinc-950/95 shadow-[0_32px_80px_-24px_rgba(0,0,0,0.8)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-sky-500/10 to-transparent" />

        {/* Header */}
        <div className="relative px-5 pt-5">
          <div className="mb-4 flex items-center justify-between">
            {step > 0 ? (
              <button
                type="button"
                onClick={() => goToStep((step - 1) as SignupStep, 'back')}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 text-zinc-500 transition hover:border-zinc-700 hover:bg-white/5 hover:text-zinc-300"
                aria-label="Voltar"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            ) : (
              <div className="w-9" />
            )}
            {isTrial ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-300 ring-1 ring-sky-500/25">
                <Sparkles className="h-3 w-3" aria-hidden />
                7 dias grátis
              </span>
            ) : reservedOffer ? (
              <span className="inline-flex max-w-[200px] truncate items-center gap-1 rounded-full bg-blue-500/15 px-2.5 py-1 text-[11px] font-semibold text-blue-300 ring-1 ring-blue-500/25">
                {reservedOffer.name}
              </span>
            ) : (
              <div />
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 text-zinc-500 transition hover:border-zinc-700 hover:bg-white/5 hover:text-zinc-300"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Progress */}
          <div className="mb-5 flex items-center gap-1.5">
            {STEPS.map((s, i) => {
              const Icon = s.icon
              const active = i === step
              const done = i < step
              return (
                <div key={s.label} className="flex flex-1 items-center gap-1.5">
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-all duration-300 ${
                      done
                        ? 'bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/30'
                        : active
                          ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/40'
                          : 'bg-zinc-800/60 text-zinc-600'
                    }`}
                  >
                    {done ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                  </div>
                  {i < STEPS.length - 1 ? (
                    <div
                      className={`h-0.5 flex-1 rounded-full transition-all duration-500 ${
                        i < step ? 'bg-emerald-500/50' : 'bg-zinc-800'
                      }`}
                    />
                  ) : null}
                </div>
              )
            })}
          </div>

          <div key={`title-${step}`} className={stepEnterClass}>
            <h2 id="signup-form-title" className="text-lg font-bold text-white">
              {stepTitles[step]}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">{stepSubtitles[step]}</p>
          </div>
        </div>

        {/* Steps — uma etapa por vez */}
        <div className="relative min-h-[280px] overflow-hidden px-5 pb-5">
          <div key={step} className={`pt-4 ${stepEnterClass}`}>
            {step === 0 ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="name" className="text-xs font-medium text-zinc-500">
                  Seu nome
                </Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="João Silva"
                  className={inputClassName}
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="storeName" className="text-xs font-medium text-zinc-500">
                  Nome da loja
                </Label>
                <Input
                  id="storeName"
                  value={formData.storeName}
                  onChange={(e) => setFormData({ ...formData, storeName: e.target.value })}
                  placeholder="Pizzaria do João"
                  className={inputClassName}
                />
              </div>
            </div>
            ) : null}

            {step === 1 ? (
            <div className="space-y-5">
              {/* E-mail */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-800/80">
                      <Mail className="h-4 w-4 text-zinc-400" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-zinc-200">E-mail</p>
                      <p className="text-[11px] text-zinc-600">Código de 6 dígitos</p>
                    </div>
                  </div>
                  {emailVerified ? <VerifiedBadge /> : null}
                </div>
                <Input
                  id="email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="seu@email.com"
                  disabled={emailVerified}
                  className={inputClassName}
                />
                {!emailVerified ? (
                  <div className="space-y-3">
                    {!emailCodeSent ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => void handleSendEmailCode()}
                        disabled={sendingEmailCode || !formData.email.trim()}
                        className="h-10 w-full rounded-xl border-zinc-700 bg-transparent text-sm font-medium text-zinc-300 hover:bg-white/5"
                      >
                        {sendingEmailCode ? 'Enviando...' : 'Enviar código'}
                      </Button>
                    ) : (
                      <div className="space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <OtpInput
                          value={emailCode}
                          onChange={setEmailCode}
                          disabled={verifyingEmailCode || emailVerified}
                        />
                        <div className="flex items-center justify-between text-[11px] text-zinc-600">
                          <span>{verifyingEmailCode ? 'Validando...' : 'Digite o código recebido'}</span>
                          <button
                            type="button"
                            onClick={() => void handleSendEmailCode()}
                            disabled={sendingEmailCode}
                            className="text-sky-400 hover:text-sky-300 disabled:opacity-50"
                          >
                            Reenviar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>

              {/* WhatsApp — aparece após e-mail validado ou sempre visível mas desabilitado até email? 
                  User wants both on same step. Show WA always but highlight when email done */}
              <div
                className={`space-y-3 transition-all duration-300 ${
                  emailVerified ? 'opacity-100' : 'opacity-40 pointer-events-none'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-800/80">
                      <MessageCircle className="h-4 w-4 text-emerald-500/80" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-zinc-200">WhatsApp</p>
                      <p className="text-[11px] text-zinc-600">Código no seu número</p>
                    </div>
                  </div>
                  {waVerified ? <VerifiedBadge /> : null}
                </div>
                <Input
                  id="phone"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="(00) 00000-0000"
                  disabled={waVerified || !emailVerified}
                  className={inputClassName}
                />
                {!waVerified && emailVerified ? (
                  <div className="space-y-3">
                    {!waCodeSent ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => void handleSendWhatsAppCode()}
                        disabled={sendingWaCode || !formData.phone.trim()}
                        className="h-10 w-full rounded-xl border-zinc-700 bg-transparent text-sm font-medium text-zinc-300 hover:bg-white/5"
                      >
                        {sendingWaCode ? 'Enviando...' : 'Enviar código no WhatsApp'}
                      </Button>
                    ) : (
                      <div className="space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <OtpInput
                          value={waCode}
                          onChange={setWaCode}
                          disabled={verifyingWaCode || waVerified}
                        />
                        <div className="flex items-center justify-between text-[11px] text-zinc-600">
                          <span>{verifyingWaCode ? 'Validando...' : 'Digite o código recebido'}</span>
                          <button
                            type="button"
                            onClick={() => void handleSendWhatsAppCode()}
                            disabled={sendingWaCode}
                            className="text-sky-400 hover:text-sky-300 disabled:opacity-50"
                          >
                            Reenviar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
            ) : null}

            {step === 2 ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-xs font-medium text-zinc-500">
                  Senha
                </Label>
                <Input
                  id="password"
                  type="password"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder="Mínimo 6 caracteres"
                  minLength={6}
                  className={inputClassName}
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="confirmPassword" className="text-xs font-medium text-zinc-500">
                  Confirmar senha
                </Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  value={formData.confirmPassword}
                  onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                  placeholder="Repita a senha"
                  minLength={6}
                  className={inputClassName}
                />
              </div>
              {isTrial ? (
                <p className="text-center text-[11px] leading-relaxed text-zinc-600">
                  Depois do teste, mude o plano em <strong className="text-zinc-500">Meu plano</strong> antes da cobrança.
                </p>
              ) : null}
            </div>
            ) : null}
          </div>

          {error ? (
            <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-xs font-medium text-red-300">
              {error}
            </div>
          ) : null}

          {/* Footer CTA */}
          <div className="mt-5">
            {step === 0 ? (
              <Button
                type="button"
                onClick={handleAdvanceStep0}
                className="h-11 w-full rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-sm font-semibold text-white shadow-lg shadow-sky-900/30 transition hover:from-sky-400 hover:to-blue-500"
              >
                Continuar
              </Button>
            ) : step === 1 ? (
              <Button
                type="button"
                onClick={handleAdvanceStep1}
                disabled={!emailVerified || !waVerified}
                className="h-11 w-full rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-sm font-semibold text-white shadow-lg shadow-sky-900/30 transition hover:from-sky-400 hover:to-blue-500 disabled:opacity-40"
              >
                Continuar
              </Button>
            ) : (
              <form onSubmit={handleSubmit}>
                <Button
                  type="submit"
                  disabled={loading || !formData.password || !formData.confirmPassword}
                  className="h-11 w-full rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-sm font-semibold text-white shadow-lg shadow-sky-900/30 transition hover:from-sky-400 hover:to-blue-500 disabled:opacity-40"
                >
                  {loading ? (
                    <span className="flex items-center justify-center gap-2">
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Criando...
                    </span>
                  ) : (
                    'Criar minha loja'
                  )}
                </Button>
              </form>
            )}
            <p className="mt-3 text-center text-[10px] text-zinc-700">
              Ao criar a conta, você concorda com nossos termos de uso.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
