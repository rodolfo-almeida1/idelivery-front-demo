'use client'

import { useState, useCallback, useEffect, useMemo, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/hooks/useToast'
import { Logo } from '@/components/shared/Logo'
import {
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Loader2,
  Plus,
  Trash2,
  UploadCloud,
  Camera,
} from 'lucide-react'

const DAYS_OF_WEEK = [
  { value: 'MONDAY', label: 'Segunda' },
  { value: 'TUESDAY', label: 'Terça' },
  { value: 'WEDNESDAY', label: 'Quarta' },
  { value: 'THURSDAY', label: 'Quinta' },
  { value: 'FRIDAY', label: 'Sexta' },
  { value: 'SATURDAY', label: 'Sábado' },
  { value: 'SUNDAY', label: 'Domingo' },
]

/** Tema fixo do wizard público (/ativar) — não depende do dark mode global do painel. */
const TRIAL_SHELL =
  'min-h-[100dvh] bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-slate-100 flex flex-col'
const TRIAL_MAIN = 'flex-1 flex flex-col w-full max-w-lg mx-auto px-4 py-4 sm:py-6 sm:max-w-xl'
const TRIAL_CARD =
  'flex flex-col flex-1 min-h-0 rounded-2xl sm:rounded-3xl border border-slate-700/70 bg-slate-900 shadow-2xl shadow-black/40 overflow-hidden'
const TRIAL_CARD_HEADER = 'shrink-0 px-5 pt-5 sm:px-8 sm:pt-8 pb-3 border-b border-slate-800/80'
const TRIAL_CARD_BODY = 'flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 sm:px-8 sm:py-5'
const TRIAL_CARD_FOOTER = 'shrink-0 px-5 pb-5 pt-3 sm:px-8 sm:pb-8 border-t border-slate-700/80 bg-slate-900/95'
/** Estilos só para campos de texto/número — nunca em checkbox/radio (evita w-full nos controles). */
const TRIAL_FIELD_SCOPE =
  '[&_label]:text-slate-200 [&_label]:text-sm [&_label]:font-medium [&_input[type=text]]:h-10 [&_input[type=text]]:w-full [&_input[type=email]]:h-10 [&_input[type=email]]:w-full [&_input[type=number]]:h-10 [&_input[type=number]]:w-full [&_input[type=tel]]:h-10 [&_input[type=tel]]:w-full [&_input[type=time]]:h-10 [&_input[type=time]]:min-w-0 [&_input[type=time]]:max-w-full [&_input[type=text]]:rounded-lg [&_input[type=email]]:rounded-lg [&_input[type=number]]:rounded-lg [&_input[type=tel]]:rounded-lg [&_input[type=time]]:rounded-lg [&_input]:border-slate-600 [&_input]:bg-slate-800 [&_input]:text-slate-100 [&_input]:placeholder:text-slate-500 [&_input]:px-3 [&_input]:py-2 [&_input]:text-sm [&_input]:ring-offset-0 [&_input]:focus-visible:outline-none [&_input]:focus-visible:ring-2 [&_input]:focus-visible:ring-blue-500 [&_select]:h-10 [&_select]:w-full [&_select]:rounded-lg [&_select]:border-slate-600 [&_select]:bg-slate-800 [&_select]:text-slate-100 [&_select]:px-3 [&_select]:py-2 [&_select]:text-sm [&_select]:outline-none [&_select]:focus:border-blue-500 [&_select]:focus:ring-1 [&_select]:focus:ring-blue-500/40 [&_textarea]:rounded-lg [&_textarea]:border-slate-600 [&_textarea]:bg-slate-800 [&_textarea]:text-slate-100 [&_textarea]:placeholder:text-slate-500'
const TRIAL_CHECKBOX =
  'h-5 w-5 shrink-0 rounded border-slate-500 bg-slate-800 text-blue-600 focus:ring-2 focus:ring-blue-500/40 focus:ring-offset-0 accent-blue-600'
const TRIAL_RADIO = 'h-5 w-5 shrink-0 mt-0.5 accent-blue-600'
const TRIAL_SELECT =
  'w-full h-10 rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/40'
const TRIAL_ROW_ACTIONS = 'flex flex-col sm:flex-row gap-2 sm:items-stretch'
const TRIAL_BTN_OUTLINE =
  'border-slate-600 bg-slate-800/60 text-slate-100 hover:bg-slate-700 hover:text-white shrink-0 w-full sm:w-auto'
const TRIAL_SECTION_TITLE = 'text-sm font-semibold text-slate-100'
const TRIAL_PANEL = 'rounded-xl border border-slate-600/80 bg-slate-800/40 p-4 space-y-4'

function TrialSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className={TRIAL_SECTION_TITLE}>{title}</h3>
      {children}
    </section>
  )
}

function TrialCheckboxRow({
  checked,
  onChange,
  children,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  children: ReactNode
}) {
  return (
    <label className="flex items-start gap-3 cursor-pointer select-none">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className={TRIAL_CHECKBOX}
      />
      <span className="text-sm text-slate-200 leading-snug pt-0.5 flex-1 min-w-0">{children}</span>
    </label>
  )
}

function TrialRadioCard({
  name,
  value,
  checked,
  onChange,
  label,
}: {
  name: string
  value: string
  checked: boolean
  onChange: () => void
  label: string
}) {
  return (
    <label
      className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition-colors ${
        checked
          ? 'border-blue-500 bg-blue-500/10 ring-1 ring-blue-500/30'
          : 'border-slate-600 bg-slate-800/30 hover:bg-slate-800/60'
      }`}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        className={TRIAL_RADIO}
      />
      <span className="text-sm text-slate-100 leading-snug flex-1 min-w-0">{label}</span>
    </label>
  )
}

const BUSINESS_TYPES = [
  { value: 'HAMBURGUERIA', label: 'Hamburgueria' },
  { value: 'PIZZARIA', label: 'Pizzaria' },
  { value: 'RESTAURANTE', label: 'Restaurante' },
  { value: 'LANCHONETE', label: 'Lanchonete' },
  { value: 'DISTRIBUIDORA_BEBIDAS', label: 'Distribuidora de Bebidas' },
  { value: 'MERCADO', label: 'Mercado' },
  { value: 'PADARIA', label: 'Padaria' },
  { value: 'ACADEMIA_ALIMENTOS', label: 'Academia / Alimentos' },
  { value: 'OUTROS', label: 'Outros' },
]

type DayOfWeek = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY'
type OperatingHour = {
  dayOfWeek: DayOfWeek
  isOpen: boolean
  openTime: string
  closeTime: string
  openTime2?: string
  closeTime2?: string
  twoShifts?: boolean
}
type NeighborhoodRow = { id: string; neighborhood: string; fee: string; estimatedTime: string }
type DeliveryMode = 'WHOLE_CITY_FIXED' | 'BY_NEIGHBORHOOD' | 'PICKUP_ONLY'
type MenuSource = 'ANOTA_URL' | 'IFOOD_URL' | 'OTHER_URL' | 'FILE' | 'ASSISTED' | 'SKIP'

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const raw = String(reader.result || '')
      resolve(raw.includes(',') ? raw.split(',')[1] : raw)
    }
    reader.onerror = () => reject(new Error('Falha ao ler arquivo'))
    reader.readAsDataURL(file)
  })
}

function uid() {
  return Math.random().toString(36).slice(2, 10)
}

function newUploadSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `trial-${Date.now()}-${uid()}`
}

function defaultOperatingHours(): OperatingHour[] {
  return DAYS_OF_WEEK.map((d) => ({
    dayOfWeek: d.value as DayOfWeek,
    isOpen: true,
    openTime: '08:00',
    closeTime: '22:00',
    openTime2: '18:00',
    closeTime2: '23:00',
    twoShifts: false,
  }))
}

function normalizeOperatingHourFromApi(raw: OperatingHour): OperatingHour {
  const twoShifts = Boolean(raw.twoShifts || (raw.openTime2 && raw.closeTime2))
  return {
    ...raw,
    openTime2: raw.openTime2 || '18:00',
    closeTime2: raw.closeTime2 || '23:00',
    twoShifts,
  }
}

function TrialShiftTimes({
  disabled,
  openTime,
  closeTime,
  onOpenTime,
  onCloseTime,
  twoShifts,
  onTwoShifts,
  openTime2,
  closeTime2,
  onOpenTime2,
  onCloseTime2,
}: {
  disabled?: boolean
  openTime: string
  closeTime: string
  onOpenTime: (v: string) => void
  onCloseTime: (v: string) => void
  twoShifts: boolean
  onTwoShifts: (v: boolean) => void
  openTime2: string
  closeTime2: string
  onOpenTime2: (v: string) => void
  onCloseTime2: (v: string) => void
}) {
  return (
    <div className="space-y-3">
      <div className="rounded-lg bg-slate-900/50 border border-slate-700/60 p-3 space-y-2">
        <p className="text-xs font-medium text-slate-400">1º turno</p>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1 min-w-0">
            <span className="text-xs text-slate-500">Abre</span>
            <Input type="time" value={openTime} onChange={(e) => onOpenTime(e.target.value)} disabled={disabled} className="w-full" />
          </div>
          <div className="space-y-1 min-w-0">
            <span className="text-xs text-slate-500">Fecha</span>
            <Input type="time" value={closeTime} onChange={(e) => onCloseTime(e.target.value)} disabled={disabled} className="w-full" />
          </div>
        </div>
      </div>
      <TrialCheckboxRow checked={twoShifts} onChange={onTwoShifts}>
        <span>
          Fecho no meio do dia <span className="text-slate-500">(abro de novo no mesmo dia)</span>
        </span>
      </TrialCheckboxRow>
      {twoShifts && (
        <div className="rounded-lg bg-slate-900/50 border border-slate-700/60 p-3 space-y-2">
          <p className="text-xs font-medium text-slate-400">2º turno</p>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1 min-w-0">
              <span className="text-xs text-slate-500">Abre</span>
              <Input
                type="time"
                value={openTime2}
                onChange={(e) => onOpenTime2(e.target.value)}
                disabled={disabled}
                className="w-full"
              />
            </div>
            <div className="space-y-1 min-w-0">
              <span className="text-xs text-slate-500">Fecha</span>
              <Input
                type="time"
                value={closeTime2}
                onChange={(e) => onCloseTime2(e.target.value)}
                disabled={disabled}
                className="w-full"
              />
            </div>
          </div>
          <p className="text-xs text-slate-500">Ex.: 11h–14h e 18h–23h</p>
        </div>
      )}
    </div>
  )
}

function detectMenuSource(url: string): MenuSource {
  const lower = url.toLowerCase()
  if (lower.includes('anota.ai')) return 'ANOTA_URL'
  if (lower.includes('ifood.com.br')) return 'IFOOD_URL'
  return 'OTHER_URL'
}

type WizardVariant = 'signup' | 'tenant_intake'

interface Props {
  variant?: WizardVariant
  fromOnboarding?: boolean
  initialPhone?: string
  initialMenuSource?: MenuSource
  utmSource?: string
  utmMedium?: string
  utmCampaign?: string
  fbclid?: string
  gclid?: string
  landingPage?: string
}

export function TrialActivationWizard({
  variant = 'signup',
  fromOnboarding = false,
  initialPhone = '',
  initialMenuSource,
  utmSource,
  utmMedium,
  utmCampaign,
  fbclid,
  gclid,
  landingPage,
}: Props) {
  const router = useRouter()
  const isTenantIntake = variant === 'tenant_intake'
  const [step, setStep] = useState(isTenantIntake ? 2 : 1)
  const [submitting, setSubmitting] = useState(false)
  const [prefillLoading, setPrefillLoading] = useState(isTenantIntake)
  const [uploadSessionId] = useState(newUploadSessionId)

  const progressSteps = useMemo(
    () => (isTenantIntake ? ['Operação', 'Cardápio'] : ['Conta', 'Operação', 'Cardápio']),
    [isTenantIntake]
  )

  // Etapa A — Conta
  const [ownerName, setOwnerName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState(initialPhone)
  const [storeName, setStoreName] = useState('')
  const [businessType, setBusinessType] = useState('')
  const [logoPreviewUrl, setLogoPreviewUrl] = useState('')
  const [logoFilename, setLogoFilename] = useState('')
  const [uploadingLogo, setUploadingLogo] = useState(false)

  // Verificação WhatsApp
  const [sendingWaCode, setSendingWaCode] = useState(false)
  const [waCodeSent, setWaCodeSent] = useState(false)
  const [waCode, setWaCode] = useState('')
  const [verifyingWaCode, setVerifyingWaCode] = useState(false)
  const [waVerified, setWaVerified] = useState(false)
  const [waVerificationToken, setWaVerificationToken] = useState('')
  const [waResendCooldown, setWaResendCooldown] = useState(0)

  // Verificação e-mail
  const [sendingEmailCode, setSendingEmailCode] = useState(false)
  const [emailCodeSent, setEmailCodeSent] = useState(false)
  const [emailCode, setEmailCode] = useState('')
  const [verifyingEmailCode, setVerifyingEmailCode] = useState(false)
  const [emailVerified, setEmailVerified] = useState(false)
  const [emailVerificationToken, setEmailVerificationToken] = useState('')
  const [emailResendCooldown, setEmailResendCooldown] = useState(0)

  // Etapa B — Operação
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [state, setState] = useState('')
  const [sameScheduleAllDays, setSameScheduleAllDays] = useState(true)
  const [defaultOpen, setDefaultOpen] = useState(true)
  const [defaultOpenTime, setDefaultOpenTime] = useState('08:00')
  const [defaultCloseTime, setDefaultCloseTime] = useState('22:00')
  const [defaultTwoShifts, setDefaultTwoShifts] = useState(false)
  const [defaultOpenTime2, setDefaultOpenTime2] = useState('18:00')
  const [defaultCloseTime2, setDefaultCloseTime2] = useState('23:00')
  const [operatingHours, setOperatingHours] = useState<OperatingHour[]>(defaultOperatingHours())
  const [prepTime, setPrepTime] = useState('15')
  const [deliveryTime, setDeliveryTime] = useState('45')
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('WHOLE_CITY_FIXED')
  const [citeFee, setCiteFee] = useState('0')
  const [neighborhoodRows, setNeighborhoodRows] = useState<NeighborhoodRow[]>([
    { id: uid(), neighborhood: '', fee: '0', estimatedTime: '' },
  ])

  // Etapa C — Cardápio
  const [menuSource, setMenuSource] = useState<MenuSource>('SKIP')
  const [menuUrl, setMenuUrl] = useState('')
  const [menuFile, setMenuFile] = useState<File | null>(null)
  const [menuFileName, setMenuFileName] = useState('')
  const [menuBrief, setMenuBrief] = useState('')
  const [uploadingFile, setUploadingFile] = useState(false)
  const [menuFileUrl, setMenuFileUrl] = useState('')
  const [menuFileMimeType, setMenuFileMimeType] = useState('')

  useEffect(() => {
    if (initialMenuSource) setMenuSource(initialMenuSource)
  }, [initialMenuSource])

  useEffect(() => {
    if (!isTenantIntake) {
      setPrefillLoading(false)
      return
    }
    const load = async () => {
      try {
        const res = await fetch('/api/tenant/intake-prefill')
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || 'Erro ao carregar dados')
        setOwnerName(data.ownerName || '')
        setEmail(data.email || '')
        setPhone(data.phone || '')
        setStoreName(data.storeName || '')
        setBusinessType(data.businessType || '')
        if (data.logo) {
          setLogoPreviewUrl(data.logo)
        }
        setAddress(data.address || '')
        setCity(data.city || '')
        setState(data.state || '')
        setPrepTime(String(data.defaultPreparationTime ?? 15))
        setDeliveryTime(String(data.defaultEstimatedDeliveryMinutes ?? 45))
        if (Array.isArray(data.operatingHours) && data.operatingHours.length > 0) {
          const mapped = data.operatingHours.map((h: OperatingHour) => normalizeOperatingHourFromApi(h))
          setOperatingHours(mapped)
          const allSame = mapped.every(
            (h: OperatingHour) =>
              h.isOpen === mapped[0].isOpen &&
              h.openTime === mapped[0].openTime &&
              h.closeTime === mapped[0].closeTime &&
              Boolean(h.twoShifts) === Boolean(mapped[0].twoShifts) &&
              (h.openTime2 || '') === (mapped[0].openTime2 || '') &&
              (h.closeTime2 || '') === (mapped[0].closeTime2 || '')
          )
          if (allSame && mapped[0]) {
            setSameScheduleAllDays(true)
            setDefaultOpen(mapped[0].isOpen)
            setDefaultOpenTime(mapped[0].openTime)
            setDefaultCloseTime(mapped[0].closeTime)
            setDefaultTwoShifts(Boolean(mapped[0].twoShifts))
            if (mapped[0].openTime2) setDefaultOpenTime2(mapped[0].openTime2)
            if (mapped[0].closeTime2) setDefaultCloseTime2(mapped[0].closeTime2)
          } else {
            setSameScheduleAllDays(false)
          }
        }
        if (data.deliveryMode) setDeliveryMode(data.deliveryMode)
        if (data.deliveryCityFee != null) setCiteFee(String(data.deliveryCityFee))
        if (Array.isArray(data.neighborhoodRows) && data.neighborhoodRows.length > 0) {
          setNeighborhoodRows(
            data.neighborhoodRows.map((r: { neighborhood: string; fee: number; estimatedTime?: number | null }) => ({
              id: uid(),
              neighborhood: r.neighborhood,
              fee: String(r.fee),
              estimatedTime: r.estimatedTime != null ? String(r.estimatedTime) : '',
            }))
          )
        }
        setWaVerified(true)
        setEmailVerified(true)
      } catch (err: unknown) {
        toast({
          title: 'Erro ao carregar',
          description: err instanceof Error ? err.message : 'Tente novamente',
          variant: 'destructive',
        })
      } finally {
        setPrefillLoading(false)
      }
    }
    void load()
  }, [isTenantIntake])

  // Cooldown WhatsApp
  useEffect(() => {
    if (waResendCooldown <= 0) return
    const t = setInterval(() => setWaResendCooldown((c) => Math.max(0, c - 1)), 1000)
    return () => clearInterval(t)
  }, [waResendCooldown])

  // Cooldown e-mail
  useEffect(() => {
    if (emailResendCooldown <= 0) return
    const t = setInterval(() => setEmailResendCooldown((c) => Math.max(0, c - 1)), 1000)
    return () => clearInterval(t)
  }, [emailResendCooldown])

  const sendWaCode = useCallback(async () => {
    setSendingWaCode(true)
    try {
      const res = await fetch('/api/auth/register/whatsapp/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao enviar código')
      setWaCodeSent(true)
      setWaResendCooldown(45)
      toast({ title: 'Código enviado no WhatsApp!' })
    } catch (err: any) {
      toast({ title: 'Erro', description: err.message, variant: 'destructive' })
    } finally {
      setSendingWaCode(false)
    }
  }, [phone])

  const verifyWaCode = useCallback(async () => {
    setVerifyingWaCode(true)
    try {
      const res = await fetch('/api/auth/register/whatsapp/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, code: waCode }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Código inválido')
      setWaVerified(true)
      setWaVerificationToken(data.verificationToken || '')
      toast({ title: 'WhatsApp verificado!' })
    } catch (err: any) {
      toast({ title: 'Erro', description: err.message, variant: 'destructive' })
    } finally {
      setVerifyingWaCode(false)
    }
  }, [phone, waCode])

  const sendEmailCode = useCallback(async () => {
    setSendingEmailCode(true)
    try {
      const res = await fetch('/api/auth/register/email/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao enviar código')
      setEmailCodeSent(true)
      setEmailResendCooldown(45)
      toast({ title: 'Código enviado no e-mail!' })
    } catch (err: any) {
      toast({ title: 'Erro', description: err.message, variant: 'destructive' })
    } finally {
      setSendingEmailCode(false)
    }
  }, [email])

  const verifyEmailCode = useCallback(async () => {
    setVerifyingEmailCode(true)
    try {
      const res = await fetch('/api/auth/register/email/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code: emailCode }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Código inválido')
      setEmailVerified(true)
      setEmailVerificationToken(data.verificationToken || '')
      toast({ title: 'E-mail verificado!' })
    } catch (err: any) {
      toast({ title: 'Erro', description: err.message, variant: 'destructive' })
    } finally {
      setVerifyingEmailCode(false)
    }
  }, [email, emailCode])

  const uploadTrialFile = useCallback(
    async (file: File, kind: 'logo' | 'menu') => {
      if (isTenantIntake) {
        const formData = new FormData()
        formData.append('file', file)
        formData.append('type', kind === 'logo' ? 'tenant' : 'onboarding-assistant')
        const res = await fetch('/api/upload', { method: 'POST', body: formData })
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data.url) throw new Error(data.error || 'Falha no upload')
        return { url: data.url as string, filename: data.name || file.name, mimeType: data.mimeType || file.type }
      }
      const formData = new FormData()
      formData.append('file', file)
      formData.append('sessionId', uploadSessionId)
      formData.append('kind', kind)
      const res = await fetch('/api/trial-activation/upload', { method: 'POST', body: formData })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.url) throw new Error(data.error || 'Falha no upload')
      return data as { url: string; filename: string; mimeType?: string }
    },
    [uploadSessionId, isTenantIntake]
  )

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingLogo(true)
    try {
      const result = await uploadTrialFile(file, 'logo')
      setLogoPreviewUrl(result.url)
      if (!isTenantIntake) setLogoFilename(result.filename)
      toast({ title: 'Logo enviada com sucesso!' })
    } catch (err: any) {
      toast({ title: 'Erro no upload', description: err.message, variant: 'destructive' })
    } finally {
      setUploadingLogo(false)
      e.target.value = ''
    }
  }

  const uploadMenuFile = useCallback(
    async (file: File) => {
      setUploadingFile(true)
      try {
        const result = await uploadTrialFile(file, 'menu')
        setMenuFileUrl(result.url)
        setMenuFileMimeType(file.type || result.mimeType || 'application/octet-stream')
        toast({ title: 'Arquivo enviado com sucesso.' })
      } catch (err: any) {
        toast({ title: 'Erro no upload', description: err.message, variant: 'destructive' })
      } finally {
        setUploadingFile(false)
      }
    },
    [uploadTrialFile]
  )

  const handleMenuFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setMenuFile(file)
    setMenuFileName(file.name)
    uploadMenuFile(file)
  }

  const addNeighborhoodRow = () =>
    setNeighborhoodRows((prev) => [...prev, { id: uid(), neighborhood: '', fee: '0', estimatedTime: '' }])

  const removeNeighborhoodRow = (id: string) =>
    setNeighborhoodRows((prev) => prev.filter((r) => r.id !== id))

  const updateNeighborhoodRow = (id: string, patch: Partial<NeighborhoodRow>) =>
    setNeighborhoodRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))

  const updateHour = (dayOfWeek: DayOfWeek, patch: Partial<OperatingHour>) =>
    setOperatingHours((prev) => prev.map((h) => (h.dayOfWeek === dayOfWeek ? { ...h, ...patch } : h)))

  const resolvedHours: OperatingHour[] = sameScheduleAllDays
    ? DAYS_OF_WEEK.map((d) => ({
        dayOfWeek: d.value as DayOfWeek,
        isOpen: defaultOpen,
        openTime: defaultOpenTime,
        closeTime: defaultCloseTime,
        twoShifts: defaultTwoShifts,
        openTime2: defaultTwoShifts ? defaultOpenTime2 : undefined,
        closeTime2: defaultTwoShifts ? defaultCloseTime2 : undefined,
      }))
    : operatingHours

  const validateStep1 = () => {
    if (isTenantIntake) {
      if (!businessType) return 'Selecione o tipo de negócio.'
      return null
    }
    if (!ownerName.trim()) return 'Informe seu nome.'
    if (!email.trim()) return 'Informe seu e-mail.'
    if (!phone.trim()) return 'Informe seu WhatsApp.'
    if (!storeName.trim()) return 'Informe o nome da loja.'
    if (!businessType) return 'Selecione o tipo de negócio.'
    if (!waVerified) return 'Verifique seu WhatsApp com o código.'
    if (!emailVerified) return 'Verifique seu e-mail com o código.'
    return null
  }

  const validateStep2 = () => {
    if (deliveryMode === 'BY_NEIGHBORHOOD') {
      const hasRows = neighborhoodRows.some((r) => r.neighborhood.trim())
      if (!hasRows) return 'Adicione ao menos um bairro na tabela de entrega.'
    }
    for (const hour of resolvedHours) {
      if (!hour.isOpen) continue
      if (!hour.openTime || !hour.closeTime) return 'Preencha abertura e fechamento do 1º turno.'
      if (hour.twoShifts && (!hour.openTime2 || !hour.closeTime2)) {
        return 'Para 2 turnos no mesmo dia, preencha abertura e fechamento do 2º turno.'
      }
    }
    return null
  }

  const handleNext = () => {
    if (step === 1 && !isTenantIntake) {
      const err = validateStep1()
      if (err) { toast({ title: err, variant: 'destructive' }); return }
    }
    if (step === 2) {
      const err = validateStep2()
      if (err) { toast({ title: err, variant: 'destructive' }); return }
      if (isTenantIntake && !businessType) {
        toast({ title: 'Selecione o tipo de negócio.', variant: 'destructive' })
        return
      }
    }
    setStep((s) => Math.min(3, s + 1))
  }

  const handleBack = () => {
    const minStep = isTenantIntake ? 2 : 1
    setStep((s) => Math.max(minStep, s - 1))
  }

  const buildOperationalBody = () => ({
    ownerName,
    email,
    phone,
    storeName,
    businessType,
    address,
    city,
    state,
    operatingHours: resolvedHours,
    defaultPreparationTime: Number(prepTime) || 15,
    defaultEstimatedDeliveryMinutes: Number(deliveryTime) || 45,
    deliveryMode,
    deliveryCityFee: deliveryMode === 'WHOLE_CITY_FIXED' ? Number(citeFee) || 0 : undefined,
    deliveryCity: city,
    deliveryState: state,
    neighborhoodRows:
      deliveryMode === 'BY_NEIGHBORHOOD'
        ? neighborhoodRows
            .filter((r) => r.neighborhood.trim())
            .map((r) => ({
              neighborhood: r.neighborhood.trim(),
              fee: Number(r.fee) || 0,
              estimatedTime: r.estimatedTime ? Number(r.estimatedTime) : null,
            }))
        : undefined,
    ...buildMenuPayload(),
    logoUrl: isTenantIntake && logoPreviewUrl ? logoPreviewUrl : undefined,
    logoUploadSessionId: !isTenantIntake && logoFilename ? uploadSessionId : undefined,
    logoFilename: !isTenantIntake && logoFilename ? logoFilename : undefined,
    utmSource: utmSource || undefined,
    utmMedium: utmMedium || undefined,
    utmCampaign: utmCampaign || undefined,
    fbclid: fbclid || undefined,
    gclid: gclid || undefined,
    landingPage: landingPage || undefined,
  })

  const buildMenuPayload = () => {
    if (menuSource === 'SKIP') return { menuSource: 'SKIP' }
    if (menuSource === 'ASSISTED') {
      return {
        menuSource: 'ASSISTED',
        menuBrief,
        menuFileUrl: menuFileUrl || undefined,
        menuFileMimeType: menuFileMimeType || undefined,
      }
    }
    if (menuSource === 'FILE') {
      return {
        menuSource: 'FILE',
        menuFileUrl,
        menuFileName,
        menuFileMimeType,
      }
    }
    // URL-based
    const src = detectMenuSource(menuUrl)
    return { menuSource: src, menuUrl }
  }

  const handleSubmit = async () => {
    if (['ANOTA_URL', 'IFOOD_URL', 'OTHER_URL'].includes(menuSource) && !menuUrl.trim()) {
      toast({ title: 'Informe a URL do cardápio.', variant: 'destructive' })
      return
    }
    if (menuSource === 'FILE' && !menuFileUrl) {
      toast({ title: 'Aguarde o upload do arquivo.', variant: 'destructive' })
      return
    }

    setSubmitting(true)
    try {
      const body = buildOperationalBody()

      if (isTenantIntake) {
        const res = await fetch('/api/trial-activation/complete-intake', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || 'Erro ao salvar dados.')
        setStep(4)
        return
      }

      const res = await fetch('/api/trial-activation/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...body,
          whatsappVerificationToken: waVerificationToken,
          emailVerificationToken: emailVerificationToken,
        }),
      })
      const data = await res.json().catch(() => ({}))

      if (!res.ok) throw new Error(data.error || 'Erro ao criar sua loja.')

      setStep(4)
    } catch (err: any) {
      toast({ title: 'Erro', description: err.message, variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  // ─── Tela de sucesso ────────────────────────────────────────────────────────
  if (step === 4) {
    return (
      <div className={`${TRIAL_SHELL} items-center justify-center p-4 sm:p-6`}>
        <div className="max-w-md w-full text-center space-y-6">
          <Logo variant="full" size="lg" className="justify-center" />
          <div className="rounded-3xl border border-emerald-700/50 bg-slate-900 p-8 shadow-2xl shadow-black/30">
            <CheckCircle2 className="h-14 w-14 text-emerald-400 mx-auto mb-4" />
            {isTenantIntake ? (
              <>
                <h1 className="text-2xl font-black text-white">Dados enviados!</h1>
                <p className="mt-3 text-slate-300">
                  Sua loja já está com horários, entrega e cardápio em processamento. Continue o onboarding para
                  ajustar pagamentos e operação.
                </p>
                <Button
                  className="mt-6 w-full bg-emerald-600 hover:bg-emerald-700"
                  onClick={() => router.push(fromOnboarding ? '/onboarding?intake=done' : '/tenant-dashboard')}
                >
                  Continuar
                </Button>
              </>
            ) : (
              <>
                <h1 className="text-2xl font-black text-white">Loja criada com sucesso!</h1>
                <p className="mt-3 text-slate-300">
                  Confira seu e-mail — enviamos um link para você definir sua senha e acessar o painel.
                </p>
                <p className="mt-2 text-sm text-slate-400">
                  Se escolheu ter o cardápio montado pela equipe iDelivery, entraremos em contato em breve.
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    )
  }

  if (prefillLoading) {
    return (
      <div className={`${TRIAL_SHELL} items-center justify-center`}>
        <Loader2 className="h-8 w-8 animate-spin text-blue-400" />
      </div>
    )
  }

  return (
    <div className={TRIAL_SHELL}>
      <header className="shrink-0 px-4 pt-4 sm:pt-6 pb-2">
        <div className="flex justify-center max-w-lg mx-auto">
          <Logo variant="full" size="lg" className="justify-center" />
        </div>
        {fromOnboarding && (
          <p className="text-center text-sm text-blue-300 font-medium mt-3 max-w-lg mx-auto">
            Complete os dados da loja e do cardápio — sua conta já está criada.
          </p>
        )}
        <nav
          className={`grid gap-2 mt-5 max-w-lg mx-auto ${progressSteps.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}
          aria-label="Progresso do cadastro"
        >
          {progressSteps.map((label, i) => {
            const stepNum = isTenantIntake ? i + 2 : i + 1
            const active = step === stepNum
            const done = step > stepNum
            return (
              <div key={label} className="flex flex-col items-center gap-1.5 text-center min-w-0">
                <div
                  className={`h-9 w-9 rounded-full flex items-center justify-center text-sm font-bold transition-colors ${
                    done ? 'bg-emerald-500 text-white' : active ? 'bg-blue-600 text-white' : 'bg-slate-700 text-slate-400'
                  }`}
                >
                  {done ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
                </div>
                <span
                  className={`text-xs font-semibold leading-tight px-0.5 ${
                    active ? 'text-blue-300' : done ? 'text-emerald-400/90' : 'text-slate-500'
                  }`}
                >
                  {label}
                </span>
              </div>
            )
          })}
        </nav>
      </header>

      <div className={TRIAL_MAIN}>
        <div className={`${TRIAL_CARD} ${TRIAL_FIELD_SCOPE} min-h-[min(640px,calc(100dvh-11rem))] sm:min-h-[min(680px,calc(100dvh-10rem))]`}>
          <div className={TRIAL_CARD_HEADER}>
            <h1 className="text-lg sm:text-xl font-black text-white">
              {step === 1 && !isTenantIntake && 'Dados da sua conta'}
              {step === 2 && (isTenantIntake ? 'Operação e entrega' : 'Como vai operar')}
              {step === 3 && 'Seu cardápio'}
            </h1>
            <p className="text-sm text-slate-400 mt-1 leading-relaxed">
              {step === 1 && !isTenantIntake && 'Vamos criar sua loja em 3 passos. Começando por você.'}
              {step === 2 &&
                (isTenantIntake
                  ? 'Sua conta já está pronta — confira o resumo abaixo e complete horários e entrega.'
                  : 'Horários, entrega e tempos — preenchemos o que você sabe agora.')}
              {step === 3 && 'De onde vem o seu cardápio? Pode pular e configurar depois.'}
            </p>
          </div>

          <div className={TRIAL_CARD_BODY}>
          {/* ── ETAPA A ─────────────────────────────────────────────────────── */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <Label htmlFor="ownerName">Seu nome</Label>
                  <Input
                    id="ownerName"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="João Silva"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="storeName">Nome da loja</Label>
                  <Input
                    id="storeName"
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder="Hamburgueria do João"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="businessType">Tipo de negócio</Label>
                <select
                  id="businessType"
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                  className={TRIAL_SELECT}
                >
                  <option value="">Selecione...</option>
                  {BUSINESS_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <Label>Logo da loja (opcional)</Label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="relative w-24 h-24 rounded-2xl bg-slate-800 border-2 border-dashed border-slate-600 flex items-center justify-center overflow-hidden group shrink-0 mx-auto sm:mx-0">
                    {logoPreviewUrl ? (
                      <img src={logoPreviewUrl} alt="Prévia da logo" className="w-full h-full object-cover" />
                    ) : (
                      <Camera className="h-7 w-7 text-slate-500" />
                    )}
                    <label className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                      <input
                        type="file"
                        className="hidden"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={handleLogoUpload}
                        disabled={uploadingLogo}
                      />
                      <span className="text-white text-xs font-bold">
                        {uploadingLogo ? 'Enviando...' : logoPreviewUrl ? 'Trocar' : 'Enviar'}
                      </span>
                    </label>
                  </div>
                  <div className="flex-1 min-w-0 text-center sm:text-left">
                    <p className="text-xs text-slate-400 mb-2">
                      Recomendado: 512×512 px (PNG ou JPG). Aparece no cardápio digital da sua loja.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className={`relative ${TRIAL_BTN_OUTLINE}`}
                      disabled={uploadingLogo}
                    >
                      <input
                        type="file"
                        className="absolute inset-0 opacity-0 cursor-pointer"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={handleLogoUpload}
                        disabled={uploadingLogo}
                      />
                      {uploadingLogo ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin mr-1" /> Enviando...
                        </>
                      ) : (
                        'Escolher arquivo'
                      )}
                    </Button>
                    {logoPreviewUrl && (
                      <button
                        type="button"
                        className="block mt-2 text-xs text-slate-400 hover:text-red-400 underline"
                        onClick={() => {
                          setLogoPreviewUrl('')
                          setLogoFilename('')
                        }}
                      >
                        Remover logo
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* WhatsApp */}
              <div className="space-y-2">
                <Label htmlFor="phone">WhatsApp (com DDD)</Label>
                <div className={TRIAL_ROW_ACTIONS}>
                  <Input
                    id="phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="11999999999"
                    disabled={waVerified}
                    className="flex-1 min-w-0"
                  />
                  {!waVerified && (
                    <Button
                      type="button"
                      variant="outline"
                      className={TRIAL_BTN_OUTLINE}
                      onClick={sendWaCode}
                      disabled={sendingWaCode || waResendCooldown > 0 || !phone.trim()}
                    >
                      {sendingWaCode ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : waResendCooldown > 0 ? (
                        `${waResendCooldown}s`
                      ) : (
                        'Enviar código'
                      )}
                    </Button>
                  )}
                  {waVerified && (
                    <span className="flex items-center justify-center sm:justify-start gap-1 text-sm font-semibold text-emerald-400 shrink-0">
                      <CheckCircle2 className="h-4 w-4" /> Verificado
                    </span>
                  )}
                </div>
                {waCodeSent && !waVerified && (
                  <div className={`${TRIAL_ROW_ACTIONS} mt-1`}>
                    <Input
                      value={waCode}
                      onChange={(e) => setWaCode(e.target.value)}
                      placeholder="Código de 6 dígitos"
                      maxLength={6}
                      className="flex-1 min-w-0"
                    />
                    <Button
                      type="button"
                      className={`${TRIAL_BTN_OUTLINE} bg-blue-600 border-blue-500 hover:bg-blue-500 text-white`}
                      onClick={verifyWaCode}
                      disabled={verifyingWaCode || waCode.length < 6}
                    >
                      {verifyingWaCode ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirmar'}
                    </Button>
                  </div>
                )}
              </div>

              {/* E-mail */}
              <div className="space-y-2">
                <Label htmlFor="email">E-mail</Label>
                <div className={TRIAL_ROW_ACTIONS}>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="joao@email.com"
                    disabled={emailVerified}
                    className="flex-1 min-w-0"
                  />
                  {!emailVerified && (
                    <Button
                      type="button"
                      variant="outline"
                      className={TRIAL_BTN_OUTLINE}
                      onClick={sendEmailCode}
                      disabled={sendingEmailCode || emailResendCooldown > 0 || !email.trim()}
                    >
                      {sendingEmailCode ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : emailResendCooldown > 0 ? (
                        `${emailResendCooldown}s`
                      ) : (
                        'Enviar código'
                      )}
                    </Button>
                  )}
                  {emailVerified && (
                    <span className="flex items-center justify-center sm:justify-start gap-1 text-sm font-semibold text-emerald-400 shrink-0">
                      <CheckCircle2 className="h-4 w-4" /> Verificado
                    </span>
                  )}
                </div>
                {emailCodeSent && !emailVerified && (
                  <div className={`${TRIAL_ROW_ACTIONS} mt-1`}>
                    <Input
                      value={emailCode}
                      onChange={(e) => setEmailCode(e.target.value)}
                      placeholder="Código de 6 dígitos"
                      maxLength={6}
                      className="flex-1 min-w-0"
                    />
                    <Button
                      type="button"
                      className={`${TRIAL_BTN_OUTLINE} bg-blue-600 border-blue-500 hover:bg-blue-500 text-white`}
                      onClick={verifyEmailCode}
                      disabled={verifyingEmailCode || emailCode.length < 6}
                    >
                      {verifyingEmailCode ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirmar'}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── ETAPA B ─────────────────────────────────────────────────────── */}
          {step === 2 && (
            <div className="space-y-6">
              {isTenantIntake && (
                <div className={`${TRIAL_PANEL} space-y-4`}>
                  <p className="text-xs font-semibold uppercase tracking-wide text-blue-300">Conta já configurada</p>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-slate-200">
                    <div>
                      <dt className="text-slate-500">Loja</dt>
                      <dd className="font-medium">{storeName || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Responsável</dt>
                      <dd className="font-medium">{ownerName || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">E-mail</dt>
                      <dd className="font-medium break-all">{email || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">WhatsApp</dt>
                      <dd className="font-medium">{phone || '—'}</dd>
                    </div>
                  </dl>
                  <div className="space-y-1">
                    <Label htmlFor="businessTypeIntake">Tipo de negócio</Label>
                    <select
                      id="businessTypeIntake"
                      value={businessType}
                      onChange={(e) => setBusinessType(e.target.value)}
                      className={TRIAL_SELECT}
                    >
                      <option value="">Selecione...</option>
                      {BUSINESS_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label>Logo da loja (opcional)</Label>
                    <div className="flex items-center gap-4">
                      <div className="relative w-20 h-20 rounded-xl bg-slate-800 border-2 border-dashed border-slate-600 flex items-center justify-center overflow-hidden">
                        {logoPreviewUrl ? (
                          <img src={logoPreviewUrl} alt="Logo" className="w-full h-full object-cover" />
                        ) : (
                          <Camera className="h-6 w-6 text-slate-400" />
                        )}
                      </div>
                      <Button type="button" variant="outline" size="sm" disabled={uploadingLogo} className="relative">
                        <input
                          type="file"
                          className="absolute inset-0 opacity-0 cursor-pointer"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          onChange={handleLogoUpload}
                          disabled={uploadingLogo}
                        />
                        {uploadingLogo ? 'Enviando...' : 'Escolher logo'}
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              <TrialSection title="Endereço da loja">
                <div className="space-y-3">
                  <div className="space-y-1">
                    <Label htmlFor="address">Rua / número</Label>
                    <Input id="address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Rua das Flores, 123" />
                  </div>
                  <div className="grid grid-cols-[1fr_4.5rem] gap-3">
                    <div className="space-y-1 min-w-0">
                      <Label htmlFor="city">Cidade</Label>
                      <Input id="city" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Fortaleza" />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="state">UF</Label>
                      <Input id="state" value={state} onChange={(e) => setState(e.target.value)} maxLength={2} placeholder="CE" className="uppercase" />
                    </div>
                  </div>
                </div>
              </TrialSection>

              <TrialSection title="Horário de funcionamento">
                <div className={TRIAL_PANEL}>
                  <TrialCheckboxRow checked={sameScheduleAllDays} onChange={setSameScheduleAllDays}>
                    Mesmo horário todos os dias
                  </TrialCheckboxRow>
                  {sameScheduleAllDays ? (
                    <div className="space-y-3 pt-1 border-t border-slate-700/60">
                      <TrialCheckboxRow checked={defaultOpen} onChange={setDefaultOpen}>
                        Loja aberta nestes horários
                      </TrialCheckboxRow>
                      <TrialShiftTimes
                        disabled={!defaultOpen}
                        openTime={defaultOpenTime}
                        closeTime={defaultCloseTime}
                        onOpenTime={setDefaultOpenTime}
                        onCloseTime={setDefaultCloseTime}
                        twoShifts={defaultTwoShifts}
                        onTwoShifts={setDefaultTwoShifts}
                        openTime2={defaultOpenTime2}
                        closeTime2={defaultCloseTime2}
                        onOpenTime2={setDefaultOpenTime2}
                        onCloseTime2={setDefaultCloseTime2}
                      />
                    </div>
                  ) : (
                    <div className="space-y-3 pt-1 border-t border-slate-700/60">
                      {operatingHours.map((h) => {
                        const day = DAYS_OF_WEEK.find((d) => d.value === h.dayOfWeek)!
                        return (
                          <div key={h.dayOfWeek} className="rounded-lg border border-slate-700/80 bg-slate-900/50 p-3 space-y-3">
                            <TrialCheckboxRow
                              checked={h.isOpen}
                              onChange={(v) => updateHour(h.dayOfWeek, { isOpen: v })}
                            >
                              <span className="font-medium text-slate-100">{day.label}</span>
                            </TrialCheckboxRow>
                            {h.isOpen && (
                              <TrialShiftTimes
                                openTime={h.openTime}
                                closeTime={h.closeTime}
                                onOpenTime={(v) => updateHour(h.dayOfWeek, { openTime: v })}
                                onCloseTime={(v) => updateHour(h.dayOfWeek, { closeTime: v })}
                                twoShifts={Boolean(h.twoShifts)}
                                onTwoShifts={(v) =>
                                  updateHour(h.dayOfWeek, {
                                    twoShifts: v,
                                    openTime2: h.openTime2 || '18:00',
                                    closeTime2: h.closeTime2 || '23:00',
                                  })
                                }
                                openTime2={h.openTime2 || '18:00'}
                                closeTime2={h.closeTime2 || '23:00'}
                                onOpenTime2={(v) => updateHour(h.dayOfWeek, { openTime2: v })}
                                onCloseTime2={(v) => updateHour(h.dayOfWeek, { closeTime2: v })}
                              />
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </TrialSection>

              <TrialSection title="Tempos médios">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="prepTime">Preparo (min)</Label>
                    <Input id="prepTime" type="number" min="1" value={prepTime} onChange={(e) => setPrepTime(e.target.value)} inputMode="numeric" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="deliveryTime">Entrega (min)</Label>
                    <Input id="deliveryTime" type="number" min="1" value={deliveryTime} onChange={(e) => setDeliveryTime(e.target.value)} inputMode="numeric" />
                  </div>
                </div>
              </TrialSection>

              <TrialSection title="Modo de entrega">
                <div className="space-y-2">
                  {(
                    [
                      { value: 'WHOLE_CITY_FIXED', label: 'Toda a cidade — taxa fixa' },
                      { value: 'BY_NEIGHBORHOOD', label: 'Por bairro — preço por bairro' },
                      { value: 'PICKUP_ONLY', label: 'Apenas retirada na loja' },
                    ] as const
                  ).map((opt) => (
                    <TrialRadioCard
                      key={opt.value}
                      name="deliveryMode"
                      value={opt.value}
                      checked={deliveryMode === opt.value}
                      onChange={() => setDeliveryMode(opt.value)}
                      label={opt.label}
                    />
                  ))}
                </div>

                {deliveryMode === 'WHOLE_CITY_FIXED' && (
                  <div className={`${TRIAL_PANEL} mt-3`}>
                    <div className="space-y-1 max-w-full sm:max-w-xs">
                      <Label htmlFor="citeFee">Taxa de entrega (R$)</Label>
                      <Input id="citeFee" type="number" min="0" step="0.01" value={citeFee} onChange={(e) => setCiteFee(e.target.value)} placeholder="0,00" inputMode="decimal" />
                    </div>
                  </div>
                )}

                {deliveryMode === 'BY_NEIGHBORHOOD' && (
                  <div className={`${TRIAL_PANEL} mt-3 space-y-3`}>
                    <p className="text-xs text-slate-400">Adicione bairro, taxa e tempo estimado:</p>
                    {neighborhoodRows.map((row) => (
                      <div key={row.id} className="space-y-2 rounded-lg border border-slate-700/80 p-3 bg-slate-900/40">
                        <Input
                          placeholder="Nome do bairro"
                          value={row.neighborhood}
                          onChange={(e) => updateNeighborhoodRow(row.id, { neighborhood: e.target.value })}
                          className="w-full"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <Input
                            placeholder="Taxa (R$)"
                            type="number"
                            min="0"
                            step="0.01"
                            value={row.fee}
                            onChange={(e) => updateNeighborhoodRow(row.id, { fee: e.target.value })}
                            className="w-full"
                            inputMode="decimal"
                          />
                          <Input
                            placeholder="Minutos"
                            type="number"
                            min="0"
                            value={row.estimatedTime}
                            onChange={(e) => updateNeighborhoodRow(row.id, { estimatedTime: e.target.value })}
                            className="w-full"
                            inputMode="numeric"
                          />
                        </div>
                        {neighborhoodRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeNeighborhoodRow(row.id)}
                            className="text-xs text-slate-400 hover:text-red-400 flex items-center gap-1"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Remover bairro
                          </button>
                        )}
                      </div>
                    ))}
                    <Button type="button" variant="outline" size="sm" onClick={addNeighborhoodRow} className={TRIAL_BTN_OUTLINE}>
                      <Plus className="h-4 w-4 mr-1" /> Adicionar bairro
                    </Button>
                  </div>
                )}
              </TrialSection>
            </div>
          )}

          {/* ── ETAPA C ─────────────────────────────────────────────────────── */}
          {step === 3 && (
            <div className="space-y-5">
              <div className="space-y-2">
              {(
                [
                  { value: 'URL', label: 'Tenho um link do cardápio digital (Anota AI, iFood, outro)' },
                  { value: 'FILE', label: 'Vou enviar um PDF, foto ou planilha' },
                  { value: 'ASSISTED', label: 'Quero que a equipe iDelivery monte para mim' },
                  { value: 'SKIP', label: 'Vou configurar depois no painel' },
                ] as const
              ).map((opt) => {
                const isUrlOpt = opt.value === 'URL'
                const checked = isUrlOpt
                  ? ['ANOTA_URL', 'IFOOD_URL', 'OTHER_URL'].includes(menuSource)
                  : menuSource === opt.value
                return (
                  <TrialRadioCard
                    key={opt.value}
                    name="menuSource"
                    value={opt.value}
                    checked={checked}
                    onChange={() => {
                      if (isUrlOpt) setMenuSource('OTHER_URL')
                      else setMenuSource(opt.value as MenuSource)
                    }}
                    label={opt.label}
                  />
                )
              })}
              </div>

              {['ANOTA_URL', 'IFOOD_URL', 'OTHER_URL'].includes(menuSource) && (
                <div className="space-y-1">
                  <Label htmlFor="menuUrl">URL do cardápio</Label>
                  <Input
                    id="menuUrl"
                    value={menuUrl}
                    onChange={(e) => {
                      setMenuUrl(e.target.value)
                      if (e.target.value) setMenuSource(detectMenuSource(e.target.value))
                    }}
                    placeholder="https://pedido.anota.ai/loja/sualore ou link iFood..."
                  />
                  {menuUrl && (
                    <p className="text-xs text-blue-400">
                      Detectado: {menuSource === 'ANOTA_URL' ? 'Anota AI' : menuSource === 'IFOOD_URL' ? 'iFood' : 'Outro link'}
                    </p>
                  )}
                </div>
              )}

              {menuSource === 'FILE' && (
                <div className="space-y-2">
                  <Label>Arquivo do cardápio</Label>
                  <label className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-600 bg-slate-800/30 p-6 cursor-pointer hover:bg-slate-800/50 transition-colors text-slate-300">
                    <UploadCloud className="h-8 w-8 text-slate-400" />
                    <span className="text-sm text-slate-400 text-center">
                      {menuFileName || 'Clique para selecionar PDF, imagem, CSV ou planilha'}
                    </span>
                    {uploadingFile && <Loader2 className="h-4 w-4 animate-spin text-blue-400" />}
                    {menuFileUrl && !uploadingFile && (
                      <span className="text-xs text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Upload concluído
                      </span>
                    )}
                    <input
                      type="file"
                      accept=".pdf,.csv,.xlsx,.xls,.txt,.json,image/*"
                      className="hidden"
                      onChange={handleMenuFileChange}
                    />
                  </label>
                </div>
              )}

              {menuSource === 'ASSISTED' && (
                <div className="space-y-3 rounded-xl border border-slate-600 bg-slate-800/50 p-4">
                  <p className="text-sm text-slate-200 font-medium">
                    Descreva seu cardápio aqui — categorias, produtos principais, faixa de preço. Nossa equipe usa isso para montar tudo.
                  </p>
                  <textarea
                    value={menuBrief}
                    onChange={(e) => setMenuBrief(e.target.value)}
                    placeholder="Ex.: Hamburgueires artesanais, batata frita, combos, bebidas. Ticket médio R$ 35. Especial: X-Tudo R$ 28..."
                    className="w-full min-h-[120px] rounded-lg border border-slate-600 bg-slate-800 p-3 text-sm text-slate-100 outline-none focus:border-blue-500 placeholder:text-slate-500"
                  />
                  <label className="flex flex-col items-center gap-2 rounded-lg border border-slate-600 bg-slate-800/60 p-3 cursor-pointer hover:bg-slate-800 text-sm text-slate-200 transition-colors">
                    <UploadCloud className="h-5 w-5" />
                    {menuFileName || 'Opcional: anexar PDF, imagem ou planilha'}
                    {uploadingFile && <Loader2 className="h-4 w-4 animate-spin" />}
                    {menuFileUrl && !uploadingFile && (
                      <span className="text-xs text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Upload concluído
                      </span>
                    )}
                    <input
                      type="file"
                      accept=".pdf,.csv,.xlsx,image/*"
                      className="hidden"
                      onChange={handleMenuFileChange}
                    />
                  </label>
                </div>
              )}

              {menuSource === 'SKIP' && (
                <p className="text-sm text-slate-400 rounded-xl bg-slate-800/40 border border-slate-700 p-3">
                  Tudo bem! Você pode importar ou criar seu cardápio a qualquer momento no painel da loja.
                </p>
              )}
            </div>
          )}

          </div>

          <div className={TRIAL_CARD_FOOTER}>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-between sm:items-center">
              {step > (isTenantIntake ? 2 : 1) ? (
                <Button
                  type="button"
                  variant="outline"
                  className={`order-2 sm:order-1 ${TRIAL_BTN_OUTLINE}`}
                  onClick={handleBack}
                >
                  <ArrowLeft className="h-4 w-4 mr-1" /> Voltar
                </Button>
              ) : (
                <div className="hidden sm:block sm:flex-1" aria-hidden />
              )}

              {step < 3 ? (
                <Button
                  type="button"
                  className="order-1 sm:order-2 w-full sm:w-auto min-h-11 bg-blue-600 hover:bg-blue-500"
                  onClick={handleNext}
                >
                  Próximo <ArrowRight className="h-4 w-4 ml-1" />
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={handleSubmit}
                  disabled={submitting || (menuSource === 'FILE' && uploadingFile)}
                  className="order-1 sm:order-2 w-full sm:w-auto min-h-11 bg-emerald-600 hover:bg-emerald-500 text-white"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin mr-2" /> Criando loja...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4 mr-2" /> Criar minha loja de teste
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>
        </div>

        <p className="text-center text-xs text-slate-500 mt-3 pb-4 shrink-0">
          7 dias grátis · Sem cartão de crédito · Cancele quando quiser
        </p>
      </div>
    </div>
  )
}
