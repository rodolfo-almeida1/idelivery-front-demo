'use client'

import { useEffect, useState } from 'react'
import { Pizza, UtensilsCrossed, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { MenuTemplateKey } from '@/lib/menu/menu-templates'
import { cn } from '@/lib/utils'

export type NewCategoryTemplateChoice = 'padrao' | 'pizza'

const TEMPLATE_OPTIONS: {
  id: NewCategoryTemplateChoice
  label: string
  menuTemplateKey: MenuTemplateKey
  Icon: typeof UtensilsCrossed
}[] = [
  { id: 'padrao', label: 'Padrão', menuTemplateKey: 'simple', Icon: UtensilsCrossed },
  { id: 'pizza', label: 'Pizza', menuTemplateKey: 'pizza_single', Icon: Pizza },
]

type Props = {
  open: boolean
  loading?: boolean
  onClose: () => void
  onSubmit: (payload: { name: string; menuTemplateKey: MenuTemplateKey }) => void | Promise<void>
}

export function MenuEditorNewCategoryModal({ open, loading, onClose, onSubmit }: Props) {
  const [name, setName] = useState('')
  const [template, setTemplate] = useState<NewCategoryTemplateChoice>('padrao')

  useEffect(() => {
    if (!open) return
    setName('')
    setTemplate('padrao')
  }, [open])

  if (!open) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const option = TEMPLATE_OPTIONS.find((o) => o.id === template) ?? TEMPLATE_OPTIONS[0]
    void onSubmit({ name: name.trim(), menuTemplateKey: option.menuTemplateKey })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-category-title"
        className={cn(
          'w-full max-w-[420px] rounded-2xl border bg-white shadow-2xl',
          'border-gray-200 dark:border-gray-700 dark:bg-gray-800'
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-6 pt-6 pb-2">
          <h2
            id="new-category-title"
            className="text-lg font-bold tracking-tight text-gray-900 dark:text-white"
          >
            Crie uma nova categoria
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-700 dark:hover:text-gray-200"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 pb-6 pt-2">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Selecione um template para a categoria
          </p>
          <div className="mt-3 flex gap-3">
            {TEMPLATE_OPTIONS.map(({ id, label, Icon }) => {
              const selected = template === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTemplate(id)}
                  className={cn(
                    'flex flex-1 items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 text-sm font-semibold transition-colors',
                    selected
                      ? 'border-blue-600 bg-blue-50/50 text-blue-600 dark:border-blue-500 dark:bg-blue-950/30 dark:text-blue-400'
                      : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-gray-500'
                  )}
                >
                  <Icon className="h-5 w-5 shrink-0" strokeWidth={1.75} />
                  {label}
                </button>
              )
            })}
          </div>

          <div className="mt-6">
            <label
              htmlFor="new-category-name"
              className="text-sm text-gray-500 dark:text-gray-400"
            >
              Nome da categoria
            </label>
            <Input
              id="new-category-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-2 h-11 rounded-xl border-gray-200 text-base dark:border-gray-600 dark:bg-gray-900"
              autoFocus
            />
          </div>

          <div className="mt-8 flex justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={loading}
              className="h-10 min-w-[100px] rounded-xl border-gray-200 bg-white px-5 font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="h-10 min-w-[100px] rounded-xl bg-blue-600 px-5 font-semibold text-white hover:bg-blue-700"
            >
              {loading ? 'Salvando…' : 'Salvar'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
