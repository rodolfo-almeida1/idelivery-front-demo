'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { MenuEditorComplementModal } from './MenuEditorComplementModal'
import type { MenuComplementLibraryGroup } from '@/lib/menu/menu-complement-library'
import { selectionTypeLabel, statusLabel } from '@/lib/menu/menu-complement-library'
import { cn } from '@/lib/utils'
import { Loader2, Plus, Search, X } from 'lucide-react'

type Props = {
  open: boolean
  onClose: () => void
  onConfirm: (groupIds: string[]) => void
  initialSelectedIds?: string[]
}

export function MenuEditorComplementPickerModal({
  open,
  onClose,
  onConfirm,
  initialSelectedIds = [],
}: Props) {
  const [library, setLibrary] = useState<MenuComplementLibraryGroup[]>([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [createOpen, setCreateOpen] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/menu-editor/complements')
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro')
      setLibrary(Array.isArray(data.groups) ? data.groups : [])
    } catch {
      setLibrary([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    setSearch('')
    setSelected(new Set(initialSelectedIds))
    void load()
  }, [open, initialSelectedIds, load])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (createOpen) setCreateOpen(false)
        else onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose, createOpen])

  const filtered = search.trim()
    ? library.filter(
        (g) =>
          g.name.toLowerCase().includes(search.toLowerCase()) ||
          g.items.some((it) => it.name.toLowerCase().includes(search.toLowerCase()))
      )
    : library

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  if (!open) return null

  return (
    <>
      <PickerOverlay onClose={onClose}>
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="complement-picker-title"
          className="menu-editor-modal-panel flex max-h-[min(90vh,640px)] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-gray-200 bg-white shadow-2xl sm:rounded-2xl dark:border-gray-700 dark:bg-gray-800"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-700">
            <h2 id="complement-picker-title" className="text-lg font-bold text-gray-900 dark:text-white">
              Lista de complementos
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700"
              aria-label="Fechar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-hidden px-5 py-4">
            <PickerSearch search={search} onSearchChange={setSearch} />

            {loading ? (
              <div className="flex justify-center py-10">
                <Loader2 className="h-7 w-7 animate-spin text-gray-400" />
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex justify-center py-10">
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {search.trim() ? 'Nenhum complemento encontrado.' : 'Nenhum complemento na biblioteca.'}
                </p>
              </div>
            ) : (
              <ul className="max-h-[min(50vh,420px)] divide-y divide-gray-100 overflow-y-auto dark:divide-gray-700">
                {filtered.map((group) => {
                  const checked = selected.has(group.id)
                  return (
                    <li key={group.id}>
                      <button
                        type="button"
                        onClick={() => toggle(group.id)}
                        className={cn(
                          'flex w-full items-start gap-3 px-1 py-3.5 text-left transition-colors hover:bg-gray-50 dark:hover:bg-gray-800/60',
                          checked && 'bg-blue-50/60 dark:bg-blue-950/20'
                        )}
                      >
                        <span
                          className={cn(
                            'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border text-xs',
                            checked
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-900'
                          )}
                        >
                          {checked ? '✓' : ''}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-gray-900 dark:text-white">
                            {group.name}
                          </span>
                          <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">
                            {selectionTypeLabel(group.selectionType)} · {statusLabel(group.status)}
                            {group.items.length > 0 ? ` · ${group.items.length} opção(ões)` : ''}
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-gray-100 px-5 py-4 dark:border-gray-700">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateOpen(true)}
              className="border-blue-500 text-blue-600 hover:bg-blue-50 dark:border-blue-500 dark:text-blue-400"
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Novo complemento
            </Button>
            <Button
              type="button"
              onClick={() => {
                onConfirm([...selected])
                onClose()
              }}
              className="bg-emerald-700 text-white hover:bg-emerald-800"
            >
              Pronto
            </Button>
          </div>
        </div>
      </PickerOverlay>

      <MenuEditorComplementModal
        open={createOpen}
        stacked
        group={null}
        onClose={() => setCreateOpen(false)}
        onSaved={() => {
          setCreateOpen(false)
          void load()
        }}
      />
    </>
  )
}

function PickerOverlay({
  onClose,
  children,
}: {
  onClose: () => void
  children: React.ReactNode
}) {
  return (
    <div
      className="menu-editor-modal-backdrop fixed inset-0 z-[110] flex items-end justify-center bg-black/40 p-4 sm:items-center"
      onClick={onClose}
      role="presentation"
    >
      {children}
    </div>
  )
}

function PickerSearch({
  search,
  onSearchChange,
}: {
  search: string
  onSearchChange: (value: string) => void
}) {
  return (
    <div className="relative mb-4">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
      <input
        type="search"
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder="Pesquisar variações"
        className="h-11 w-full rounded-xl border border-gray-200 bg-white pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-gray-600 dark:bg-gray-900"
      />
    </div>
  )
}
