'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, MapPin } from 'lucide-react'
import { Logo } from '@/components/shared/Logo'
import { Button } from '@/components/ui/button'
import {
  StoreAddressPlacesAutocomplete,
  type ResolvedStoreAddress,
} from '@/components/onboarding/StoreAddressPlacesAutocomplete'
import {
  ONBOARDING_BUSINESS_SEGMENTS,
  ONBOARDING_HOW_HEARD_OPTIONS,
  ONBOARDING_MONTHLY_REVENUE_OPTIONS,
  ONBOARDING_TEAM_SIZE_OPTIONS,
} from '@/lib/onboarding/store-onboarding-options'
import { toast } from 'sonner'
import { ErrorBoundary } from '@/components/shared/ErrorBoundary'

const TOTAL_STEPS = 3

const BR_UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG',
  'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const

type AddressDraft = {
  searchQuery: string
  selected: ResolvedStoreAddress | null
  number: string
  complement: string
  source: 'google' | 'manual'
}

type BusinessDraft = {
  businessType: string
  monthlyRevenue: string
  teamSize: string
  howHeard: string
  referralCode: string
}

function progressPercent(step: number): number {
  return Math.round((step / TOTAL_STEPS) * 100)
}

function selectClassName() {
  return 'w-full rounded-xl border border-zinc-700 bg-zinc-900/80 px-3 py-3 text-sm text-white outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20'
}

function emptyAddressFromQuery(searchQuery: string): ResolvedStoreAddress {
  return {
    lat: 0,
    lng: 0,
    street: searchQuery.trim(),
    number: '',
    neighborhood: '',
    city: '',
    state: '',
    formattedAddress: searchQuery.trim(),
  }
}

function patchAddressSelected(
  prev: AddressDraft,
  patch: Partial<ResolvedStoreAddress>
): AddressDraft {
  const base = prev.selected ?? emptyAddressFromQuery(prev.searchQuery)
  return { ...prev, selected: { ...base, ...patch } }
}

export function SimpleStoreOnboardingWizard() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const afterPath = searchParams.get('after')
  const safeAfter = afterPath && afterPath.startsWith('/') ? afterPath : '/tenant-dashboard'

  const [step, setStep] = useState(2)
  const [submitting, setSubmitting] = useState(false)
  const [storeName, setStoreName] = useState('')
  const [addressPhase, setAddressPhase] = useState<'search' | 'details'>('search')
  const [address, setAddress] = useState<AddressDraft>({
    searchQuery: '',
    selected: null,
    number: '',
    complement: '',
    source: 'google',
  })
  const [business, setBusiness] = useState<BusinessDraft>({
    businessType: '',
    monthlyRevenue: '',
    teamSize: '',
    howHeard: '',
    referralCode: '',
  })

  useEffect(() => {
    const load = async () => {
      try {
        const [tenantRes, prefillRes] = await Promise.all([
          fetch('/api/tenant'),
          fetch('/api/tenant/intake-prefill'),
        ])
        if (tenantRes.ok) {
          const tenant = await tenantRes.json()
          if (tenant?.name) setStoreName(String(tenant.name))
        }
        if (prefillRes.ok) {
          const pre = await prefillRes.json()
          if (pre.storeName) setStoreName(String(pre.storeName))
          if (pre.businessType) {
            setBusiness((prev) => ({ ...prev, businessType: String(pre.businessType) }))
          }
          if (pre.address || pre.city || pre.state) {
            const selected: ResolvedStoreAddress = {
              lat: 0,
              lng: 0,
              street: String(pre.address || '').split(',')[0] || '',
              number: '',
              neighborhood: '',
              city: String(pre.city || ''),
              state: String(pre.state || ''),
              formattedAddress: [pre.address, pre.city, pre.state].filter(Boolean).join(', '),
            }
            if (selected.formattedAddress) {
              setAddress({
                searchQuery: selected.street || selected.formattedAddress,
                selected,
                number: '',
                complement: '',
                source: 'manual',
              })
              setAddressPhase('details')
            }
          }
        }
        try {
          const ref = sessionStorage.getItem('affiliate_ref')
          if (ref) setBusiness((prev) => ({ ...prev, referralCode: ref.trim().toUpperCase() }))
        } catch {
          /* ignore */
        }
      } catch {
        /* ignore */
      }
    }
    void load()
  }, [])

  const progressLabel = useMemo(() => `Passo ${step} de ${TOTAL_STEPS}`, [step])

  const handlePlaceResolved = (resolved: ResolvedStoreAddress) => {
    setAddress((prev) => ({
      ...prev,
      selected: resolved,
      searchQuery: resolved.street || resolved.formattedAddress,
      number: resolved.number || prev.number,
      source: 'google',
    }))
    setAddressPhase('details')
  }

  const startManualEntry = () => {
    setAddress((prev) => ({
      ...prev,
      selected: emptyAddressFromQuery(prev.searchQuery),
      source: 'manual',
    }))
    setAddressPhase('details')
  }

  const startGoogleSearch = () => {
    setAddressPhase('search')
  }

  const canAdvanceAddress = () => {
    const s = address.selected
    if (!s) return false
    return Boolean(
      s.street.trim() &&
        s.city.trim() &&
        s.state.trim().length >= 2 &&
        address.number.trim()
    )
  }

  const canSubmitBusiness = () =>
    Boolean(
      business.businessType &&
        business.monthlyRevenue &&
        business.teamSize &&
        business.howHeard
    )

  const handleSubmit = async () => {
    if (!address.selected || !canSubmitBusiness()) return
    setSubmitting(true)
    try {
      const res = await fetch('/api/onboarding/simple-complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeStreet: address.selected.street || address.searchQuery,
          storeNumber: address.number.trim(),
          storeComplement: address.complement.trim() || null,
          storeNeighborhood: address.selected.neighborhood || null,
          storeCity: address.selected.city,
          storeState: address.selected.state,
          storeZipCode: address.selected.zipCode || null,
          storeLatitude: address.selected.lat || null,
          storeLongitude: address.selected.lng || null,
          businessType: business.businessType,
          monthlyRevenue: business.monthlyRevenue,
          teamSize: business.teamSize,
          howHeard: business.howHeard,
          referralCode: business.referralCode.trim() || null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar')

      toast.success('Loja configurada! Bem-vindo ao painel.')
      router.push(safeAfter)
      router.refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível concluir o cadastro.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#05080f] text-white">
      <div className="mx-auto flex min-h-screen max-w-xl flex-col px-4 py-8 sm:px-6">
        <div className="mb-8 flex justify-center">
          <Logo className="h-10 w-auto" onDarkBackground />
        </div>

        <div className="mb-6">
          <div className="mb-2 flex items-center justify-between text-xs font-medium text-zinc-500">
            <span>{progressLabel}</span>
            <span>{progressPercent(step)}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-500 to-blue-600 transition-all duration-300"
              style={{ width: `${progressPercent(step)}%` }}
            />
          </div>
        </div>

        <div className="flex-1">
          {step === 2 ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6 shadow-xl sm:p-8">
              <div className="mb-6 text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
                  <MapPin className="h-7 w-7" />
                </div>
                <h1 className="text-2xl font-bold">Endereço</h1>
                <p className="mt-2 text-sm text-zinc-400">
                  Informe o endereço do estabelecimento{storeName ? ` — ${storeName}` : ''}
                </p>
              </div>

              {addressPhase === 'search' ? (
                <div className="space-y-5">
                  <div>
                    <p className="mb-3 text-sm font-semibold text-zinc-200">Buscar endereço</p>
                    <p className="mb-4 text-xs text-zinc-500">
                      Digite e selecione o endereço do seu estabelecimento
                    </p>
                    <ErrorBoundary
                      fallback={
                        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
                          Busca automática indisponível no momento.
                        </p>
                      }
                    >
                      <StoreAddressPlacesAutocomplete
                        value={address.searchQuery}
                        onChange={(v) =>
                          setAddress((prev) => ({
                            ...prev,
                            searchQuery: v,
                            selected: null,
                          }))
                        }
                        onPlaceResolved={handlePlaceResolved}
                      />
                    </ErrorBoundary>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="h-px flex-1 bg-zinc-800" />
                    <span className="text-xs text-zinc-600">ou</span>
                    <div className="h-px flex-1 bg-zinc-800" />
                  </div>

                  <button
                    type="button"
                    onClick={startManualEntry}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900/50 px-4 py-3 text-sm font-medium text-zinc-300 transition hover:border-zinc-600 hover:bg-zinc-800/80 hover:text-white"
                  >
                    Preencher endereço manualmente
                  </button>
                  <p className="text-center text-xs text-zinc-600">
                    Use se o Google não encontrar sua rua ou o bairro estiver errado.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  <div
                    className={`rounded-xl border p-4 ${
                      address.source === 'google'
                        ? 'border-emerald-500/30 bg-emerald-500/10'
                        : 'border-zinc-700/80 bg-zinc-900/40'
                    }`}
                  >
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
                        {address.source === 'google' ? (
                          <>
                            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            <span className="text-emerald-300">Sugerido pelo Google</span>
                          </>
                        ) : (
                          <span>Endereço manual</span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={startGoogleSearch}
                        className="text-xs font-medium text-sky-400 hover:underline"
                      >
                        Buscar no Google
                      </button>
                    </div>
                    {address.source === 'google' && address.selected?.formattedAddress ? (
                      <p className="mb-4 text-xs leading-relaxed text-zinc-500">
                        Confira e ajuste os campos abaixo se algo estiver incorreto.
                      </p>
                    ) : null}

                    <div className="space-y-4">
                      <div>
                        <label className="mb-1.5 block text-sm font-medium text-zinc-300">
                          Rua / logradouro <span className="text-red-400">*</span>
                        </label>
                        <input
                          type="text"
                          value={address.selected?.street ?? ''}
                          onChange={(e) =>
                            setAddress((prev) => patchAddressSelected(prev, { street: e.target.value }))
                          }
                          placeholder="Ex: Rua Manoel Joaquim da Silva"
                          className={selectClassName()}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="mb-1.5 block text-sm font-medium text-zinc-300">
                            Número <span className="text-red-400">*</span>
                          </label>
                          <input
                            type="text"
                            value={address.number}
                            onChange={(e) => setAddress((prev) => ({ ...prev, number: e.target.value }))}
                            placeholder="Ex: 25"
                            className={selectClassName()}
                          />
                        </div>
                        <div>
                          <label className="mb-1.5 block text-sm font-medium text-zinc-300">CEP</label>
                          <input
                            type="text"
                            value={address.selected?.zipCode ?? ''}
                            onChange={(e) =>
                              setAddress((prev) =>
                                patchAddressSelected(prev, {
                                  zipCode: e.target.value.replace(/\D/g, '').slice(0, 8),
                                })
                              )
                            }
                            placeholder="00000-000"
                            className={selectClassName()}
                          />
                        </div>
                      </div>

                      <div>
                        <label className="mb-1.5 block text-sm font-medium text-zinc-300">Bairro</label>
                        <input
                          type="text"
                          value={address.selected?.neighborhood ?? ''}
                          onChange={(e) =>
                            setAddress((prev) => patchAddressSelected(prev, { neighborhood: e.target.value }))
                          }
                          placeholder="Ex: Centro"
                          className={selectClassName()}
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-sm font-medium text-zinc-300">Complemento</label>
                        <input
                          type="text"
                          value={address.complement}
                          onChange={(e) => setAddress((prev) => ({ ...prev, complement: e.target.value }))}
                          placeholder="Apartamento, sala, etc."
                          className={selectClassName()}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="mb-1.5 block text-sm font-medium text-zinc-300">
                            Cidade <span className="text-red-400">*</span>
                          </label>
                          <input
                            type="text"
                            value={address.selected?.city ?? ''}
                            onChange={(e) =>
                              setAddress((prev) => patchAddressSelected(prev, { city: e.target.value }))
                            }
                            placeholder="Ex: Venturosa"
                            className={selectClassName()}
                          />
                        </div>
                        <div>
                          <label className="mb-1.5 block text-sm font-medium text-zinc-300">
                            Estado <span className="text-red-400">*</span>
                          </label>
                          <select
                            value={address.selected?.state ?? ''}
                            onChange={(e) =>
                              setAddress((prev) => patchAddressSelected(prev, { state: e.target.value }))
                            }
                            className={selectClassName()}
                          >
                            <option value="">UF</option>
                            {BR_UFS.map((uf) => (
                              <option key={uf} value={uf}>
                                {uf}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : null}

          {step === 3 ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6 shadow-xl sm:p-8">
              <div className="mb-6 text-center">
                <h1 className="text-2xl font-bold">Informações do negócio</h1>
                <p className="mt-2 text-sm text-zinc-400">Conte-nos mais sobre sua operação</p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-zinc-300">
                    Qual seu segmento? <span className="text-red-400">*</span>
                  </label>
                  <select
                    value={business.businessType}
                    onChange={(e) => setBusiness((prev) => ({ ...prev, businessType: e.target.value }))}
                    className={selectClassName()}
                  >
                    <option value="">Selecione seu segmento...</option>
                    {ONBOARDING_BUSINESS_SEGMENTS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-zinc-300">
                    Qual seu faturamento mensal em média? <span className="text-red-400">*</span>
                  </label>
                  <select
                    value={business.monthlyRevenue}
                    onChange={(e) => setBusiness((prev) => ({ ...prev, monthlyRevenue: e.target.value }))}
                    className={selectClassName()}
                  >
                    <option value="">Selecione o seu faturamento</option>
                    {ONBOARDING_MONTHLY_REVENUE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-zinc-300">
                    Quantas pessoas trabalham com você? <span className="text-red-400">*</span>
                  </label>
                  <select
                    value={business.teamSize}
                    onChange={(e) => setBusiness((prev) => ({ ...prev, teamSize: e.target.value }))}
                    className={selectClassName()}
                  >
                    <option value="">Selecione uma opção</option>
                    {ONBOARDING_TEAM_SIZE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-zinc-300">
                    Como conheceu a iDelivery? <span className="text-red-400">*</span>
                  </label>
                  <select
                    value={business.howHeard}
                    onChange={(e) => setBusiness((prev) => ({ ...prev, howHeard: e.target.value }))}
                    className={selectClassName()}
                  >
                    <option value="">Selecione como conheceu a iDelivery</option>
                    {ONBOARDING_HOW_HEARD_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-zinc-300">Código de indicação</label>
                  <input
                    type="text"
                    value={business.referralCode}
                    onChange={(e) =>
                      setBusiness((prev) => ({ ...prev, referralCode: e.target.value.toUpperCase() }))
                    }
                    placeholder="Digite o código (opcional)"
                    className={selectClassName()}
                  />
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <div className="mt-8 flex items-center justify-between gap-3">
          {step > 2 ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep((s) => Math.max(2, s - 1))}
              className="border-zinc-700 bg-transparent text-zinc-300 hover:bg-zinc-800"
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Voltar
            </Button>
          ) : (
            <div />
          )}

          {step === 2 ? (
            <Button
              type="button"
              disabled={!canAdvanceAddress()}
              onClick={() => setStep(3)}
              className="bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500"
            >
              Avançar
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          ) : (
            <Button
              type="button"
              disabled={!canSubmitBusiness() || submitting}
              onClick={() => void handleSubmit()}
              className="bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500"
            >
              {submitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Salvando...
                </>
              ) : (
                <>
                  Concluir e abrir painel
                  <ArrowRight className="ml-2 h-4 w-4" />
                </>
              )}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
