'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { KitchenPanel, type KitchenStationInfo } from '@/components/kitchen/KitchenPanel'

export default function PrepStationPage() {
  const params = useParams()
  const router = useRouter()
  const slug = typeof params.slug === 'string' ? params.slug : ''
  const [station, setStation] = useState<KitchenStationInfo | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!slug) return
    fetch('/api/kitchen/stations')
      .then((r) => (r.ok ? r.json() : []))
      .then((data: KitchenStationInfo[]) => {
        const found = data.find((s) => s.slug === slug)
        if (!found) {
          router.replace('/kitchen')
          return
        }
        setStation(found)
        setReady(true)
      })
      .catch(() => router.replace('/kitchen'))
  }, [slug, router])

  if (!ready || !slug) {
    return (
      <div className="min-h-screen bg-stone-900 flex items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-emerald-400" />
      </div>
    )
  }

  return <KitchenPanel stationSlug={slug} station={station} />
}
