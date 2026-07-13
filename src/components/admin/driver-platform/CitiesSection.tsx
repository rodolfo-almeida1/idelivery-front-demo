'use client'

import { useCallback, useEffect, useState } from 'react'
import { MapPin, Search, Bike, Package, ToggleLeft, ToggleRight } from 'lucide-react'

type Tenant = {
  id: string
  name: string
  slug: string
  storeCity: string | null
  storeState: string | null
  storeNeighborhood: string | null
  logo: string | null
  driverPoolEnabled: boolean
  status: string
  _count: { deliveryOffers: number; deliveryDrivers: number }
}

export function CitiesSection() {
  const [tenants, setTenants] = useState<Tenant[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'enabled' | 'disabled'>('all')
  const [toggling, setToggling] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const params = new URLSearchParams({ q: search, filter })
    const res = await fetch(`/api/admin/driver-platform/cities?${params}`)
    const data = await res.json()
    setTenants(data.tenants ?? [])
    setLoading(false)
  }, [search, filter])

  useEffect(() => { void load() }, [load])

  const toggle = async (id: string, enabled: boolean) => {
    setToggling(id)
    await fetch(`/api/admin/driver-platform/cities/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ driverPoolEnabled: enabled }),
    })
    setTenants((prev) => prev.map((t) => t.id === id ? { ...t, driverPoolEnabled: enabled } : t))
    setToggling(null)
  }

  const grouped = tenants.reduce<Record<string, Tenant[]>>((acc, t) => {
    const city = t.storeCity ? `${t.storeCity}${t.storeState ? ` / ${t.storeState}` : ''}` : 'Sem cidade'
    if (!acc[city]) acc[city] = []
    acc[city].push(t)
    return acc
  }, {})

  const enabledCount = tenants.filter((t) => t.driverPoolEnabled).length

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100">Cidades</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {enabledCount} de {tenants.length} lojas com rede ativa
          </p>
        </div>
        <div className="flex gap-2">
          {(['all', 'enabled', 'disabled'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                filter === f
                  ? 'bg-orange-500 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
              }`}
            >
              {{ all: 'Todas', enabled: 'Ativas', disabled: 'Inativas' }[f]}
            </button>
          ))}
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input
          type="text"
          placeholder="Buscar loja ou cidade…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
        />
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 h-28 animate-pulse" />
          ))}
        </div>
      ) : Object.keys(grouped).length === 0 ? (
        <div className="text-center py-16 text-slate-400">
          <MapPin className="h-10 w-10 mx-auto mb-3 opacity-30" />
          <p>Nenhuma loja encontrada.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {Object.entries(grouped).map(([city, stores]) => (
            <div key={city}>
              <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5 mb-3">
                <MapPin className="h-3.5 w-3.5" /> {city} · {stores.length} loja{stores.length !== 1 ? 's' : ''}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {stores.map((tenant) => (
                  <div
                    key={tenant.id}
                    className={`bg-white dark:bg-slate-900 rounded-2xl border shadow-sm p-4 transition-all ${
                      tenant.driverPoolEnabled
                        ? 'border-orange-200 dark:border-orange-800'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {tenant.logo ? (
                          <img src={tenant.logo} alt={tenant.name} className="h-8 w-8 rounded-lg object-cover shrink-0" />
                        ) : (
                          <div className="h-8 w-8 rounded-lg bg-orange-100 dark:bg-orange-950 flex items-center justify-center text-orange-600 text-xs font-bold shrink-0">
                            {tenant.name.charAt(0)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">{tenant.name}</p>
                          {tenant.storeNeighborhood && (
                            <p className="text-xs text-slate-400 truncate">{tenant.storeNeighborhood}</p>
                          )}
                        </div>
                      </div>
                      <button
                        disabled={toggling === tenant.id}
                        onClick={() => void toggle(tenant.id, !tenant.driverPoolEnabled)}
                        className="shrink-0 transition-transform active:scale-95"
                        title={tenant.driverPoolEnabled ? 'Desativar rede' : 'Ativar rede'}
                      >
                        {tenant.driverPoolEnabled ? (
                          <ToggleRight className="h-7 w-7 text-orange-500" />
                        ) : (
                          <ToggleLeft className="h-7 w-7 text-slate-300 dark:text-slate-600" />
                        )}
                      </button>
                    </div>

                    <div className="flex items-center gap-4 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-1 text-xs text-slate-500">
                        <Package className="h-3.5 w-3.5" />
                        <span>{tenant._count.deliveryOffers} ofertas</span>
                      </div>
                      <div className="flex items-center gap-1 text-xs text-slate-500">
                        <Bike className="h-3.5 w-3.5" />
                        <span>{tenant._count.deliveryDrivers} entregadores fixos</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
