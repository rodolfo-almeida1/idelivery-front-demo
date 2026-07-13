'use client'

import { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import { Search, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type PickerProduct = {
  id: string
  name: string
  image: string | null
  price: number
  displayPrice?: number
  comparePrice: number | null
  isActive: boolean
}

type Props = {
  selectedIds: string[]
  onChange: (ids: string[]) => void
  className?: string
}

function PromoSeal({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'pointer-events-none absolute left-1.5 top-1.5 z-10 rounded-md bg-gradient-to-r from-amber-500 to-orange-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-white shadow-md ring-1 ring-white/30',
        className
      )}
    >
      Promoção
    </span>
  )
}

export function PromotionProductPicker({ selectedIds, onChange, className }: Props) {
  const [products, setProducts] = useState<PickerProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch('/api/products?includeInactive=true')
        if (!res.ok) throw new Error('fetch')
        const data = await res.json()
        const list = (data.products || []) as PickerProduct[]
        if (!cancelled) setProducts(list)
      } catch {
        if (!cancelled) setProducts([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase()
    if (!n) return products
    return products.filter((p) => p.name.toLowerCase().includes(n))
  }, [products, q])

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])

  const toggle = (id: string) => {
    const next = new Set(selectedIds)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    onChange([...next])
  }

  if (loading) {
    return (
      <div className={cn('flex justify-center py-10', className)}>
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-amber-500 border-t-transparent" />
      </div>
    )
  }

  return (
    <div className={cn('space-y-4', className)}>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar produto por nome…"
          className="pl-10"
        />
      </div>

      {selectedIds.length > 0 && (
        <div className="flex flex-wrap gap-2 rounded-xl border border-amber-200/80 bg-amber-50/50 p-3 dark:border-amber-800/50 dark:bg-amber-950/20">
          <span className="w-full text-xs font-semibold text-amber-900 dark:text-amber-200">
            {selectedIds.length} produto(s) na promoção
          </span>
          {selectedIds.map((id) => {
            const p = products.find((x) => x.id === id)
            if (!p) return null
            return (
              <button
                key={id}
                type="button"
                onClick={() => toggle(id)}
                className="group relative flex items-center gap-2 rounded-lg border border-amber-300/80 bg-white py-1 pl-1 pr-2 text-left text-xs shadow-sm dark:border-amber-700 dark:bg-slate-900"
              >
                <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md bg-slate-100 dark:bg-slate-800">
                  {p.image ? (
                    <Image src={p.image} alt="" fill className="object-cover" sizes="40px" />
                  ) : (
                    <span className="flex h-full items-center justify-center text-lg opacity-40">🍽</span>
                  )}
                  <PromoSeal className="!left-0 !top-0 scale-[0.65] origin-top-left" />
                </div>
                <span className="max-w-[140px] truncate font-medium text-slate-800 dark:text-slate-100">{p.name}</span>
                <X className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-red-500" />
              </button>
            )
          })}
        </div>
      )}

      <div className="max-h-[min(420px,55vh)] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700">
        <div className="grid grid-cols-2 gap-2 p-2 sm:grid-cols-3 md:grid-cols-4">
          {filtered.map((p) => {
            const on = selectedSet.has(p.id)
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => toggle(p.id)}
                className={cn(
                  'relative flex flex-col overflow-hidden rounded-xl border text-left transition-all',
                  on
                    ? 'border-amber-500 ring-2 ring-amber-400/40 shadow-md'
                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600',
                  !p.isActive && 'opacity-60'
                )}
              >
                <div className="relative aspect-square w-full bg-slate-100 dark:bg-slate-800">
                  {p.image ? (
                    <Image src={p.image} alt="" fill className="object-cover" sizes="120px" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-3xl opacity-30">🍽</div>
                  )}
                  {on ? <PromoSeal /> : null}
                  {p.comparePrice != null && p.comparePrice > (p.displayPrice ?? p.price) ? (
                    <span className="absolute bottom-1 right-1 rounded bg-black/65 px-1.5 py-0.5 text-[9px] font-bold text-white">
                      Oferta cardápio
                    </span>
                  ) : null}
                </div>
                <div className="p-2">
                  <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-slate-900 dark:text-slate-100">
                    {p.name}
                  </p>
                  {!p.isActive ? (
                    <p className="mt-0.5 text-[10px] text-amber-700 dark:text-amber-400">Inativo no cardápio</p>
                  ) : null}
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="text-center text-sm text-slate-500">Nenhum produto encontrado.</p>
      ) : null}
    </div>
  )
}
