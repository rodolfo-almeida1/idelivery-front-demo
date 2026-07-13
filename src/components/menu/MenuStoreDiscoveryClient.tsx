'use client'

import { useCallback, useMemo, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
  Loader2,
  MapPin,
  Navigation,
  Search,
  Store,
  ChevronRight,
  AlertCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { URLS } from '@/lib/constants/domains'
import type { StoreDiscoveryItem } from '@/lib/menu/public-store-discovery'

type CustomerArea = {
  neighborhood: string
  city: string
  state: string | null
  formattedAddress: string | null
}

export function MenuStoreDiscoveryClient() {
  const searchParams = useSearchParams()
  const attemptedSlug = searchParams.get('tentativa')?.trim() || ''

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [customerArea, setCustomerArea] = useState<CustomerArea | null>(null)
  const [stores, setStores] = useState<StoreDiscoveryItem[]>([])
  const [message, setMessage] = useState<string | null>(null)

  const [manualCity, setManualCity] = useState('')
  const [manualNeighborhood, setManualNeighborhood] = useState('')
  const [manualSlug, setManualSlug] = useState('')

  const availableCount = useMemo(
    () => stores.filter((s) => s.serviceStatus === 'delivery' || s.serviceStatus === 'pickup_only').length,
    [stores]
  )

  const fetchStores = useCallback(async (payload: Record<string, unknown>) => {
    setLoading(true)
    setError(null)
    setMessage(null)
    try {
      const res = await fetch('/api/public/menu-discovery/stores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'Não foi possível buscar lojas.')
        if (data.customerArea) {
          setCustomerArea({
            neighborhood: data.customerArea.neighborhood || '',
            city: data.customerArea.city || '',
            state: data.customerArea.state ?? null,
            formattedAddress: data.customerArea.formattedAddress ?? null,
          })
        }
        setStores(data.stores || [])
        return
      }
      setCustomerArea({
        neighborhood: data.customerArea.neighborhood,
        city: data.customerArea.city,
        state: data.customerArea.state ?? null,
        formattedAddress: data.customerArea.formattedAddress ?? null,
      })
      setStores(data.stores || [])
      setMessage(data.message || null)
    } catch {
      setError('Erro de conexão. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }, [])

  const useMyLocation = useCallback(() => {
    setError(null)
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Seu navegador não suporta localização. Use o formulário abaixo.')
      return
    }
    setLoading(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void fetchStores({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        })
      },
      () => {
        setLoading(false)
        setError('Permissão de localização negada. Informe cidade e bairro manualmente.')
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60_000 }
    )
  }, [fetchStores])

  const useManualArea = () => {
    const city = manualCity.trim()
    const neighborhood = manualNeighborhood.trim()
    if (!city || !neighborhood) {
      setError('Informe cidade e bairro.')
      return
    }
    void fetchStores({ city, neighborhood })
  }

  const openManualSlug = () => {
    const slug = manualSlug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '')
    if (!slug) {
      setError('Informe o código da loja (slug do link).')
      return
    }
    window.location.href = `${URLS.MENU}/${slug}`
  }

  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-white">
      <header className="border-b border-white/10 px-4 py-4">
        <div className="mx-auto flex max-w-lg items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600">
            <Store className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold">iDelivery</p>
            <p className="text-xs text-slate-400">Encontrar loja</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 py-6 pb-10">
        <div className="mb-6">
          <h1 className="text-xl font-bold tracking-tight">Loja não encontrada</h1>
          {attemptedSlug ? (
            <p className="mt-2 text-sm text-slate-400">
              O endereço{' '}
              <span className="font-mono text-slate-300">/{attemptedSlug}</span> não existe ou mudou.
              Veja as lojas que atendem na sua região.
            </p>
          ) : (
            <p className="mt-2 text-sm text-slate-400">
              Use sua localização para ver lojas na sua cidade e se entregam no seu bairro.
            </p>
          )}
        </div>

        <div className="mb-6 rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="mb-3 text-sm text-slate-300">
            Permitimos sua localização só para sugerir lojas perto de você — como no iFood.
          </p>
          <Button
            type="button"
            className="w-full bg-blue-600 hover:bg-blue-700"
            disabled={loading}
            onClick={useMyLocation}
          >
            {loading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Navigation className="mr-2 h-4 w-4" />
            )}
            Usar minha localização
          </Button>
        </div>

        <div className="mb-6 rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="mb-3 text-sm font-medium text-slate-200">Ou informe manualmente</p>
          <div className="space-y-2">
            <Input
              value={manualCity}
              onChange={(e) => setManualCity(e.target.value)}
              placeholder="Cidade (ex.: Palmas)"
              className="border-white/15 bg-slate-900/80 text-white placeholder:text-slate-500"
            />
            <Input
              value={manualNeighborhood}
              onChange={(e) => setManualNeighborhood(e.target.value)}
              placeholder="Bairro (ex.: Plano Diretor Sul)"
              className="border-white/15 bg-slate-900/80 text-white placeholder:text-slate-500"
            />
            <Button
              type="button"
              variant="outline"
              className="w-full border-white/20 text-white hover:bg-white/10"
              disabled={loading}
              onClick={useManualArea}
            >
              <Search className="mr-2 h-4 w-4" />
              Buscar lojas
            </Button>
          </div>
        </div>

        {error ? (
          <div className="mb-4 flex gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-sm text-amber-100">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {customerArea ? (
          <div className="mb-4 flex items-start gap-2 text-sm text-slate-300">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
            <span>
              <strong className="text-white">{customerArea.neighborhood}</strong>
              {customerArea.city ? ` · ${customerArea.city}` : ''}
              {customerArea.formattedAddress ? (
                <span className="mt-0.5 block text-xs text-slate-500">{customerArea.formattedAddress}</span>
              ) : null}
            </span>
          </div>
        ) : null}

        {loading && stores.length === 0 ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-blue-400" />
          </div>
        ) : null}

        {!loading && stores.length > 0 ? (
          <>
            <p className="mb-3 text-xs text-slate-500">
              {availableCount > 0
                ? `${availableCount} loja(s) disponível(is) na sua região`
                : 'Nenhuma loja entrega no seu bairro no momento'}
            </p>
            <ul className="space-y-2">
              {stores.map((store) => (
                <StoreCard key={store.slug} store={store} />
              ))}
            </ul>
          </>
        ) : null}

        {!loading && message && stores.length === 0 && customerArea ? (
          <p className="py-6 text-center text-sm text-slate-400">{message}</p>
        ) : null}

        <div className="mt-8 rounded-2xl border border-dashed border-white/15 p-4">
          <p className="mb-2 text-sm font-medium text-slate-200">Tem o link da loja?</p>
          <div className="flex gap-2">
            <Input
              value={manualSlug}
              onChange={(e) => setManualSlug(e.target.value)}
              placeholder="código-da-loja"
              className="border-white/15 bg-slate-900/80 font-mono text-sm text-white"
            />
            <Button
              type="button"
              variant="outline"
              className="border-white/20 text-white shrink-0"
              onClick={openManualSlug}
            >
              Abrir
            </Button>
          </div>
        </div>

        <p className="mt-8 text-center text-xs text-slate-500">
          Dono de restaurante?{' '}
          <a href={URLS.BASE} className="text-blue-400 underline-offset-2 hover:underline">
            Conheça o iDelivery
          </a>
        </p>
      </main>
    </div>
  )
}

function StoreCard({ store }: { store: StoreDiscoveryItem }) {
  const isClickable =
    store.serviceStatus === 'delivery' || store.serviceStatus === 'pickup_only'

  const inner = (
    <>
      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-800">
        {store.logo ? (
          <Image
            src={store.logo}
            alt=""
            width={48}
            height={48}
            className="h-full w-full object-cover"
            unoptimized
          />
        ) : (
          <Store className="h-6 w-6 text-slate-500" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-white">{store.name}</p>
        <p
          className={`mt-0.5 text-xs ${
            store.serviceStatus === 'delivery'
              ? 'text-emerald-400'
              : store.serviceStatus === 'pickup_only'
                ? 'text-amber-300'
                : 'text-slate-500'
          }`}
        >
          {store.statusLabel}
        </p>
        {store.storeCity ? (
          <p className="mt-0.5 truncate text-[11px] text-slate-500">{store.storeCity}</p>
        ) : null}
      </div>
      {isClickable ? (
        <ChevronRight className="h-5 w-5 shrink-0 text-slate-500" />
      ) : null}
    </>
  )

  if (!isClickable) {
    return (
      <li className="flex items-center gap-3 rounded-2xl border border-white/5 bg-slate-900/40 px-3 py-3 opacity-60">
        {inner}
      </li>
    )
  }

  return (
    <li>
      <Link
        href={store.menuHref}
        className="flex items-center gap-3 rounded-2xl border border-white/10 bg-slate-900/60 px-3 py-3 transition-colors hover:border-blue-500/40 hover:bg-slate-900"
      >
        {inner}
      </Link>
    </li>
  )
}
