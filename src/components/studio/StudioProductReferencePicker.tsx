'use client'

import { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import { ChevronDown, Search, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { STUDIO_MAX_REFERENCE_PRODUCTS } from '@/lib/studio/constants'

type CatalogProduct = {
  id: string
  name: string
  description: string | null
  image: string | null
  isActive: boolean
}

type Props = {
  selectedIds: string[]
  onChange: (ids: string[]) => void
  /** Incluir preço de cardápio (BRL) de cada produto na referência enviada à IA. */
  includeCatalogPrices?: boolean
  onIncludeCatalogPricesChange?: (value: boolean) => void
  className?: string
}

function stripDesc(s: string | null | undefined, max = 120): string {
  if (!s) return ''
  const t = s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

export function StudioProductReferencePicker({
  selectedIds,
  onChange,
  includeCatalogPrices = false,
  onIncludeCatalogPricesChange,
  className,
}: Props) {
  const [products, setProducts] = useState<CatalogProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch('/api/products')
        if (!res.ok) throw new Error('fetch')
        const data = await res.json()
        const list = (data.products || []) as CatalogProduct[]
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
    return products.filter((p) => {
      const desc = stripDesc(p.description, 2000).toLowerCase()
      return p.name.toLowerCase().includes(n) || desc.includes(n)
    })
  }, [products, q])

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])

  const toggle = (id: string) => {
    const next = new Set(selectedIds)
    if (next.has(id)) {
      next.delete(id)
    } else {
      if (next.size >= STUDIO_MAX_REFERENCE_PRODUCTS) return
      next.add(id)
    }
    onChange([...next])
  }

  return (
    <div className={cn('rounded-xl border border-zinc-800 bg-zinc-950/40', className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm text-zinc-200 hover:bg-zinc-900/50"
      >
        <span className="font-medium">
          Produtos do cardápio como referência
          {selectedIds.length > 0 ? (
            <span className="ml-2 rounded-md bg-blue-500/20 px-2 py-0.5 text-xs font-semibold text-blue-300">
              {selectedIds.length}/{STUDIO_MAX_REFERENCE_PRODUCTS}
            </span>
          ) : null}
        </span>
        <ChevronDown
          className={cn('h-4 w-4 shrink-0 text-zinc-500 transition-transform', open && 'rotate-180')}
        />
      </button>

      {selectedIds.length > 0 && onIncludeCatalogPricesChange ? (
        <label className="flex cursor-pointer items-start gap-3 border-t border-zinc-800/80 px-3 py-2.5">
          <input
            type="checkbox"
            checked={includeCatalogPrices}
            onChange={(e) => onIncludeCatalogPricesChange(e.target.checked)}
            className="mt-0.5 accent-blue-600"
          />
          <div>
            <span className="text-xs font-medium text-zinc-200">Incluir preços do cardápio na referência</span>
            <p className="text-[11px] text-zinc-500">
              Envia o valor cadastrado de cada produto (BRL) para a IA, incluindo promoção <strong className="text-zinc-400">de/por</strong> quando
              existir no cardápio. Se o texto da arte tiver outro preço, esse texto continua valendo na imagem.
            </p>
          </div>
        </label>
      ) : null}

      {!open ? (
        <p className="border-t border-zinc-800/80 px-3 pb-2.5 text-xs text-zinc-500">
          Opcional: escolha um ou mais itens ativos do cardápio. O Studio usa nome e descrição cadastrados para
          orientar a cena e o prato; você pode marcar acima para também enviar preço &quot;por&quot; e, quando
          houver, o preço &quot;de&quot; (promoção no cadastro).
        </p>
      ) : null}

      {open ? (
        <div className="border-t border-zinc-800 p-3">
          {loading ? (
            <div className="flex justify-center py-10">
              <div className="h-9 w-9 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
            </div>
          ) : (
            <>
              <div className="relative mb-3">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <Input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Buscar por nome ou descrição…"
                  className="border-zinc-800 bg-zinc-950/80 pl-10 text-zinc-200 placeholder:text-zinc-600"
                />
              </div>

              {selectedIds.length > 0 && (
                <div className="mb-3 flex flex-wrap gap-2 rounded-lg border border-blue-500/25 bg-blue-500/5 p-2">
                  {selectedIds.map((id) => {
                    const p = products.find((x) => x.id === id)
                    if (!p) return null
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => toggle(id)}
                        className="group flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900/90 py-1 pl-1 pr-2 text-left text-xs text-zinc-200 hover:border-red-900/60"
                      >
                        <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-md bg-zinc-800">
                          {p.image ? (
                            <Image src={p.image} alt="" fill className="object-cover" sizes="36px" />
                          ) : (
                            <span className="flex h-full items-center justify-center text-base opacity-40">
                              🍽
                            </span>
                          )}
                        </div>
                        <span className="max-w-[140px] truncate font-medium">{p.name}</span>
                        <X className="h-3.5 w-3.5 shrink-0 text-zinc-500 group-hover:text-red-400" />
                      </button>
                    )
                  })}
                </div>
              )}

              <p className="mb-2 text-[11px] text-zinc-500">
                Até {STUDIO_MAX_REFERENCE_PRODUCTS} produtos. Só itens ativos no cardápio.
              </p>

              <div className="max-h-[min(380px,50vh)] overflow-y-auto rounded-lg border border-zinc-800">
                <div className="grid grid-cols-2 gap-2 p-2 sm:grid-cols-3">
                  {filtered.map((p) => {
                    const on = selectedSet.has(p.id)
                    const atCap = selectedIds.length >= STUDIO_MAX_REFERENCE_PRODUCTS && !on
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={atCap}
                        onClick={() => toggle(p.id)}
                        className={cn(
                          'relative flex flex-col overflow-hidden rounded-lg border text-left transition-all',
                          on
                            ? 'border-blue-500/80 ring-2 ring-blue-500/25 shadow-md'
                            : 'border-zinc-800 hover:border-zinc-600',
                          atCap && 'cursor-not-allowed opacity-45'
                        )}
                      >
                        <div className="relative aspect-square w-full bg-zinc-900">
                          {p.image ? (
                            <Image src={p.image} alt="" fill className="object-cover" sizes="120px" />
                          ) : (
                            <div className="flex h-full items-center justify-center text-2xl opacity-30">🍽</div>
                          )}
                          {on ? (
                            <span className="absolute right-1 top-1 rounded bg-blue-600 px-1.5 py-0.5 text-[9px] font-bold text-white shadow">
                              ✓
                            </span>
                          ) : null}
                        </div>
                        <div className="p-2">
                          <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-zinc-100">
                            {p.name}
                          </p>
                          {stripDesc(p.description) ? (
                            <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-zinc-500">
                              {stripDesc(p.description)}
                            </p>
                          ) : null}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>

              {filtered.length === 0 ? (
                <p className="py-4 text-center text-sm text-zinc-500">Nenhum produto encontrado.</p>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  )
}
