'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, ChefHat, ExternalLink, Loader2 } from 'lucide-react'
import type { KitchenStationInfo } from '@/components/kitchen/KitchenPanel'

export default function KitchenStationsPickerPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [stations, setStations] = useState<KitchenStationInfo[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const legacyStation = searchParams.get('station')
    if (legacyStation) {
      router.replace(`/prep/${legacyStation}`)
      return
    }

    fetch('/api/kitchen/stations')
      .then((r) => (r.ok ? r.json() : []))
      .then((data: KitchenStationInfo[]) => {
        setStations(data)
        if (data.length === 1) {
          router.replace(`/prep/${data[0].slug}`)
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [searchParams, router])

  if (loading) {
    return (
      <div className="min-h-screen bg-stone-900 flex items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-emerald-400" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-stone-950 flex flex-col">
      <header className="bg-stone-900 border-b border-stone-700 px-4 py-4 flex items-center gap-3">
        <Link
          href="/tenant-dashboard"
          className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-stone-800 transition-colors text-stone-400 hover:text-stone-200"
        >
          <ArrowLeft className="h-5 w-5" />
          <span className="text-sm font-medium">Painel</span>
        </Link>
        <ChefHat className="h-6 w-6 text-orange-400" />
        <h1 className="text-xl font-black text-white tracking-wide">PAINÉIS DE PREPARO</h1>
      </header>

      <main className="flex-1 p-6 max-w-3xl mx-auto w-full">
        <p className="text-stone-400 text-sm mb-6">
          Abra um painel por estação — ideal para tablet na cozinha, bar ou churrasqueira.
          Cada local vê apenas os pedidos destinados a ele.
        </p>

        {stations.length === 0 ? (
          <p className="text-stone-500 text-center py-12">
            Nenhuma estação com KDS ativo. Configure em Salão → Estações de preparo.
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {stations.map((s) => (
              <li key={s.slug}>
                <Link
                  href={`/prep/${s.slug}`}
                  className="flex items-center gap-4 rounded-xl border border-stone-700 bg-stone-900 p-5 hover:border-stone-500 hover:bg-stone-800/80 transition-colors group"
                >
                  <span
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-2xl"
                    style={{
                      backgroundColor: s.color + '22',
                      border: `2px solid ${s.color}`,
                    }}
                  >
                    {s.icon ?? '🍳'}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-white text-lg">{s.name}</p>
                    <p className="text-xs text-stone-500 mt-0.5">/prep/{s.slug}</p>
                  </div>
                  <ExternalLink className="h-5 w-5 text-stone-500 group-hover:text-emerald-400 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  )
}
