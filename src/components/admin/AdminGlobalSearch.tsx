'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { Search, Store, ShoppingBag, X, Loader2 } from 'lucide-react'

interface SearchResult {
  type: 'tenant' | 'order'
  id: string
  label: string
  sublabel?: string
  href: string
}

export function AdminGlobalSearch() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [selectedIdx, setSelectedIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const openSearch = useCallback(() => {
    setOpen(true)
    setQuery('')
    setResults([])
    setTimeout(() => inputRef.current?.focus(), 50)
  }, [])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        openSearch()
      }
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [openSearch])

  useEffect(() => {
    if (!query.trim()) { setResults([]); return }
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(async () => {
      setLoading(true)
      try {
        const res = await fetch(`/api/admin/search?q=${encodeURIComponent(query.trim())}`)
        if (res.ok) {
          const data = await res.json()
          setResults(data.results ?? [])
          setSelectedIdx(0)
        }
      } catch { /* silent */ }
      finally { setLoading(false) }
    }, 280)
  }, [query])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedIdx((i) => Math.min(i + 1, results.length - 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setSelectedIdx((i) => Math.max(i - 1, 0)) }
    if (e.key === 'Enter' && results[selectedIdx]) {
      router.push(results[selectedIdx].href)
      setOpen(false)
    }
  }

  const handleSelect = (r: SearchResult) => {
    router.push(r.href)
    setOpen(false)
  }

  if (!open) {
    return (
      <button
        onClick={openSearch}
        className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-400 text-xs transition-colors"
        title="Buscar (Cmd+K)"
      >
        <Search className="h-3.5 w-3.5" />
        <span>Buscar...</span>
        <kbd className="ml-2 px-1 py-0.5 rounded bg-slate-700 text-[9px] font-mono">⌘K</kbd>
      </button>
    )
  }

  return (
    <div className="fixed inset-0 z-[999] flex items-start justify-center pt-24 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)}>
      <div className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          {loading ? <Loader2 className="h-5 w-5 text-slate-400 animate-spin" /> : <Search className="h-5 w-5 text-slate-400" />}
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Buscar lojista, pedido, slug..."
            className="flex-1 text-sm outline-none bg-transparent text-slate-900 dark:text-white placeholder:text-slate-400"
          />
          <button onClick={() => setOpen(false)}>
            <X className="h-4 w-4 text-slate-400 hover:text-slate-600" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto">
          {results.length === 0 && query.trim() && !loading && (
            <p className="px-4 py-8 text-center text-sm text-slate-500">Nenhum resultado encontrado.</p>
          )}
          {!query.trim() && (
            <p className="px-4 py-6 text-center text-xs text-slate-500">
              Digite para buscar lojistas, pedidos ou slugs.
            </p>
          )}
          {results.map((r, i) => (
            <button
              key={r.id}
              onClick={() => handleSelect(r)}
              className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${i === selectedIdx ? 'bg-blue-50 dark:bg-blue-900/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}`}
            >
              <div className={`p-1.5 rounded-lg ${r.type === 'tenant' ? 'bg-blue-100 dark:bg-blue-900/30' : 'bg-green-100 dark:bg-green-900/30'}`}>
                {r.type === 'tenant'
                  ? <Store className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  : <ShoppingBag className="h-4 w-4 text-green-600 dark:text-green-400" />
                }
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{r.label}</p>
                {r.sublabel && <p className="text-[11px] text-slate-500 truncate">{r.sublabel}</p>}
              </div>
              <span className="ml-auto shrink-0 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                {r.type === 'tenant' ? 'Lojista' : 'Pedido'}
              </span>
            </button>
          ))}
        </div>

        <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-3 text-[10px] text-slate-400">
          <span>↑↓ navegar</span>
          <span>↵ abrir</span>
          <span>Esc fechar</span>
        </div>
      </div>
    </div>
  )
}
