'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Bike, Clock, MapPin, RefreshCw, Wifi, WifiOff } from 'lucide-react'

type PilotLocation = {
  id: string
  name: string
  phone: string
  vehicleType: string | null
  status: string
  latitude: number
  longitude: number
  lastLocationAt: string | null
  isStale: boolean
  isPoolApproved: boolean
  _count: { acceptedOffers: number }
}

const STATUS_DOT: Record<string, string> = {
  available: 'bg-emerald-500',
  delivering: 'bg-blue-500',
  offline: 'bg-slate-400',
}

export function LiveMapSection() {
  const [pilots, setPilots] = useState<PilotLocation[]>([])
  const [loading, setLoading] = useState(true)
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null)
  const [selected, setSelected] = useState<PilotLocation | null>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/driver-platform/pilot-locations')
    const data = await res.json()
    setPilots(data.pilots ?? [])
    setLastRefresh(new Date())
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
    intervalRef.current = setInterval(() => void load(), 15_000)
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [load])

  const online = pilots.filter((p) => p.status !== 'offline')
  const delivering = pilots.filter((p) => p.status === 'delivering')
  const fresh = pilots.filter((p) => !p.isStale)

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100">Mapa ao vivo</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Localização em tempo real dos pilotos online
            {lastRefresh && (
              <span className="ml-2 text-slate-400">
                · atualizado {lastRefresh.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
            )}
          </p>
        </div>
        <button
          onClick={() => void load()}
          className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 transition-all"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Online', value: online.length, cls: 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300' },
          { label: 'Em entrega', value: delivering.length, cls: 'bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300' },
          { label: 'GPS recente', value: fresh.length, cls: 'bg-orange-50 dark:bg-orange-950 text-orange-700 dark:text-orange-300' },
          { label: 'Total rastreados', value: pilots.length, cls: 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300' },
        ].map((s) => (
          <div key={s.label} className={`rounded-2xl p-4 ${s.cls}`}>
            <p className="text-xs font-semibold opacity-70">{s.label}</p>
            <p className="text-2xl font-bold mt-0.5">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        {/* Map placeholder / embed */}
        <div className="xl:col-span-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="bg-slate-100 dark:bg-slate-800 h-96 flex items-center justify-center relative">
            {pilots.length === 0 ? (
              <div className="text-center text-slate-400">
                <MapPin className="h-12 w-12 mx-auto mb-3 opacity-30" />
                <p className="text-sm">Nenhum piloto com GPS ativo.</p>
                <p className="text-xs mt-1">Pilotos enviam localização ao ligar o turno no app.</p>
              </div>
            ) : (
              <>
                {/* Simple dot map using percentage positioning */}
                <div className="absolute inset-4 rounded-xl overflow-hidden bg-gradient-to-br from-emerald-50 to-blue-50 dark:from-slate-700 dark:to-slate-800 border border-slate-200 dark:border-slate-700">
                  <div className="absolute inset-0 flex items-center justify-center">
                    <p className="text-xs text-slate-400 text-center px-4">
                      Para mapa interativo, configure o componente de mapa (Google Maps / Mapbox) com as coordenadas abaixo.
                    </p>
                  </div>
                  {/* Pilot dots */}
                  {pilots.slice(0, 12).map((p, i) => (
                    <button
                      key={p.id}
                      onClick={() => setSelected(p)}
                      className="absolute transform -translate-x-1/2 -translate-y-1/2 group"
                      style={{
                        left: `${20 + (i * 37) % 60}%`,
                        top: `${20 + (i * 53) % 60}%`,
                      }}
                      title={p.name}
                    >
                      <span className={`flex h-4 w-4 rounded-full border-2 border-white shadow-md ${STATUS_DOT[p.status] ?? 'bg-slate-400'} ${!p.isStale ? 'ring-2 ring-white' : 'opacity-60'}`} />
                      <span className="absolute bottom-5 left-1/2 -translate-x-1/2 hidden group-hover:flex bg-slate-900 text-white text-[10px] px-2 py-0.5 rounded-lg whitespace-nowrap">
                        {p.name}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          <div className="flex items-center gap-4 px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Disponível</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block" /> Em entrega</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-slate-300 inline-block" /> GPS desatualizado</span>
          </div>
        </div>

        {/* Pilot list */}
        <div className="xl:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Pilotos rastreados</p>
          </div>
          <div className="overflow-y-auto max-h-96">
            {loading && pilots.length === 0 && (
              <div className="flex items-center justify-center py-12">
                <RefreshCw className="h-5 w-5 animate-spin text-slate-400" />
              </div>
            )}
            {pilots.map((p) => (
              <button
                key={p.id}
                onClick={() => setSelected(selected?.id === p.id ? null : p)}
                className={`w-full flex items-center gap-3 px-4 py-3 border-b border-slate-50 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors text-left ${selected?.id === p.id ? 'bg-orange-50 dark:bg-orange-950/30' : ''}`}
              >
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${STATUS_DOT[p.status] ?? 'bg-slate-400'}`} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300 truncate">{p.name}</p>
                  <p className="text-xs text-slate-400">{p.vehicleType ?? 'veículo não informado'}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{p._count.acceptedOffers}×</p>
                  {p.isStale ? (
                    <WifiOff className="h-3 w-3 text-slate-300 mt-0.5 ml-auto" />
                  ) : (
                    <Wifi className="h-3 w-3 text-emerald-400 mt-0.5 ml-auto" />
                  )}
                </div>
              </button>
            ))}
            {!loading && pilots.length === 0 && (
              <div className="py-12 text-center">
                <Bike className="h-8 w-8 mx-auto mb-2 text-slate-200 dark:text-slate-700" />
                <p className="text-sm text-slate-400">Nenhum piloto online com GPS.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Selected pilot detail */}
      {selected && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-orange-200 dark:border-orange-800 shadow-sm p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-slate-800 dark:text-slate-100">{selected.name}</p>
              <p className="text-sm text-slate-500">{selected.phone} · {selected.vehicleType ?? '—'}</p>
            </div>
            <button onClick={() => setSelected(null)} className="text-slate-400 hover:text-slate-600 text-lg">✕</button>
          </div>
          <div className="grid grid-cols-3 gap-3 mt-4">
            <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3 text-center">
              <p className="text-xs text-slate-400">Status</p>
              <p className={`text-sm font-bold mt-0.5 ${selected.status === 'delivering' ? 'text-blue-600' : selected.status === 'available' ? 'text-emerald-600' : 'text-slate-500'}`}>
                {{ available: 'Disponível', delivering: 'Em entrega', offline: 'Offline' }[selected.status] ?? selected.status}
              </p>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3 text-center">
              <p className="text-xs text-slate-400">Entregas</p>
              <p className="text-sm font-bold text-orange-600 mt-0.5">{selected._count.acceptedOffers}</p>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3 text-center">
              <p className="text-xs text-slate-400">GPS</p>
              <p className="text-sm font-bold mt-0.5 flex items-center justify-center gap-1">
                {selected.isStale ? (
                  <><WifiOff className="h-3.5 w-3.5 text-slate-400" /> <span className="text-slate-500">Antigo</span></>
                ) : (
                  <><Wifi className="h-3.5 w-3.5 text-emerald-500" /> <span className="text-emerald-600">Recente</span></>
                )}
              </p>
            </div>
          </div>
          {selected.latitude && selected.longitude && (
            <a
              href={`https://www.google.com/maps?q=${selected.latitude},${selected.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 flex items-center gap-1.5 text-xs text-orange-600 hover:underline"
            >
              <MapPin className="h-3.5 w-3.5" />
              Ver no Google Maps ({selected.latitude.toFixed(5)}, {selected.longitude.toFixed(5)})
            </a>
          )}
          {selected.lastLocationAt && (
            <p className="mt-2 text-xs text-slate-400 flex items-center gap-1">
              <Clock className="h-3 w-3" />
              Última atualização: {new Date(selected.lastLocationAt).toLocaleTimeString('pt-BR')}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
