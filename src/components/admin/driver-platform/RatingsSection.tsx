'use client'

import { useCallback, useEffect, useState } from 'react'
import { prisma } from '@/lib/prisma/client'
import { Star, Search } from 'lucide-react'

type Rating = {
  id: string
  pilotId: string
  pilotName: string
  tenantName: string
  stars: number
  comment: string | null
  createdAt: string
}

type StatsItem = {
  pilotId: string
  pilotName: string
  average: number
  total: number
}

function Stars({ n }: { n: number }) {
  return (
    <span className="flex gap-0.5">
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} className={`h-3.5 w-3.5 ${i < n ? 'fill-amber-400 text-amber-400' : 'text-slate-200'}`} />
      ))}
    </span>
  )
}

export function RatingsSection() {
  const [ratings, setRatings] = useState<Rating[]>([])
  const [stats, setStats] = useState<StatsItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const PER_PAGE = 20

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/driver-platform/ratings')
    const d = await res.json()
    setRatings(d.ratings ?? [])
    setStats(d.stats ?? [])
    setLoading(false)
  }, [])

  useEffect(() => { void load() }, [load])

  const filtered = ratings.filter(
    (r) =>
      r.pilotName.toLowerCase().includes(search.toLowerCase()) ||
      r.tenantName.toLowerCase().includes(search.toLowerCase()) ||
      (r.comment ?? '').toLowerCase().includes(search.toLowerCase())
  )

  const paginated = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE)
  const pages = Math.ceil(filtered.length / PER_PAGE)

  const avg =
    stats.length > 0
      ? (stats.reduce((s, r) => s + r.average, 0) / stats.length).toFixed(1)
      : '—'

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100">Avaliações</h1>
          <p className="text-sm text-slate-500 mt-0.5">Notas das lojas aos pilotos após entregas</p>
        </div>
      </div>

      {/* Global stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-amber-50 dark:bg-amber-950 rounded-2xl p-5">
          <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 mb-1">Média geral</p>
          <p className="text-3xl font-bold text-amber-600 dark:text-amber-400 flex items-end gap-1">
            {avg} <span className="text-base font-normal mb-0.5 text-amber-400">/ 5</span>
          </p>
        </div>
        <div className="bg-slate-50 dark:bg-slate-800 rounded-2xl p-5">
          <p className="text-xs font-semibold text-slate-500 mb-1">Total de avaliações</p>
          <p className="text-3xl font-bold text-slate-700 dark:text-slate-200">{ratings.length}</p>
        </div>
        <div className="bg-slate-50 dark:bg-slate-800 rounded-2xl p-5">
          <p className="text-xs font-semibold text-slate-500 mb-1">Pilotos avaliados</p>
          <p className="text-3xl font-bold text-slate-700 dark:text-slate-200">{stats.length}</p>
        </div>
      </div>

      {/* Top pilots by rating */}
      {stats.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-4">Ranking de pilotos</h2>
          <div className="space-y-3">
            {stats.sort((a, b) => b.average - a.average).slice(0, 10).map((s, i) => (
              <div key={s.pilotId} className="flex items-center gap-3">
                <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${i === 0 ? 'bg-amber-400 text-white' : i === 1 ? 'bg-slate-300 text-white' : i === 2 ? 'bg-amber-700 text-white' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'}`}>
                  {i + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300 truncate">{s.pilotName}</p>
                  <p className="text-xs text-slate-400">{s.total} avaliação(ões)</p>
                </div>
                <Stars n={Math.round(s.average)} />
                <span className="text-sm font-bold text-amber-500 w-8 text-right">{s.average.toFixed(1)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Ratings list */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1) }}
              placeholder="Pesquisar por piloto, loja ou comentário…"
              className="pl-9 pr-3 py-2 w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-300 placeholder-slate-400 focus:outline-none focus:border-orange-400"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <div className="py-12 text-center text-sm text-slate-400">Carregando…</div>
          ) : paginated.length === 0 ? (
            <div className="py-12 text-center">
              <Star className="h-8 w-8 mx-auto mb-2 text-slate-200 dark:text-slate-700" />
              <p className="text-sm text-slate-400">Nenhuma avaliação ainda.</p>
              <p className="text-xs text-slate-400 mt-1">As lojas poderão avaliar após a entrega ser concluída.</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/50">
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide">Piloto</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide">Loja</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide">Nota</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide">Comentário</th>
                  <th className="text-right px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide">Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                {paginated.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">{r.pilotName}</td>
                    <td className="px-4 py-3 text-slate-500">{r.tenantName}</td>
                    <td className="px-4 py-3">
                      <Stars n={r.stars} />
                    </td>
                    <td className="px-4 py-3 text-slate-500 max-w-xs truncate">{r.comment ?? <span className="text-slate-300">—</span>}</td>
                    <td className="px-4 py-3 text-slate-400 text-right whitespace-nowrap">
                      {new Date(r.createdAt).toLocaleDateString('pt-BR')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {pages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs text-slate-400">{filtered.length} avaliações</span>
            <div className="flex gap-1">
              {Array.from({ length: pages }, (_, i) => (
                <button key={i} onClick={() => setPage(i + 1)}
                  className={`w-7 h-7 rounded-lg text-xs font-medium ${page === i + 1 ? 'bg-orange-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'}`}>
                  {i + 1}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
