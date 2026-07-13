'use client'

import { useState, useEffect } from 'react'
import { Clock } from 'lucide-react'

interface PeakHour {
  hora: string
  pedidos: number
}

export function PeakHoursWidget() {
  const [data, setData] = useState<PeakHour[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchPeakHours() {
      try {
        const res = await fetch('/api/analytics/peak-hours?period=30d')
        if (res.ok) {
          const json = await res.json()
          setData(json.peakHours || [])
        }
      } catch {
        setData([])
      } finally {
        setLoading(false)
      }
    }
    fetchPeakHours()
  }, [])

  const topHours = [...data]
    .filter((h) => h.pedidos > 0)
    .sort((a, b) => b.pedidos - a.pedidos)
    .slice(0, 5)
  const maxPedidos = Math.max(...data.map((h) => h.pedidos), 1)

  if (loading) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-100 dark:border-gray-700 p-4">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2 mb-4">
          <Clock className="h-5 w-5 text-blue-500" />
          Horário de pico (30 dias)
        </h2>
        <p className="text-sm text-gray-500 dark:text-gray-400">Carregando...</p>
      </div>
    )
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-100 dark:border-gray-700 p-4">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2 mb-4">
        <Clock className="h-5 w-5 text-blue-500" />
        Horário de pico (30 dias)
      </h2>
      {topHours.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">Nenhum pedido no período.</p>
      ) : (
        <div className="space-y-2">
          {topHours.map((h) => (
            <div key={h.hora} className="flex items-center gap-3">
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300 w-12">{h.hora}</span>
              <div className="flex-1 h-6 bg-gray-100 dark:bg-gray-700 rounded overflow-hidden">
                <div
                  className="h-full bg-blue-500 dark:bg-blue-600 rounded transition-all"
                  style={{ width: `${(h.pedidos / maxPedidos) * 100}%` }}
                />
              </div>
              <span className="text-sm font-semibold text-gray-900 dark:text-white w-8">{h.pedidos}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
