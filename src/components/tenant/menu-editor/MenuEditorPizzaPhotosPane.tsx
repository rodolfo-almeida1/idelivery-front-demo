'use client'

import { useCallback, useEffect, useState } from 'react'
import Image from 'next/image'
import { Loader2, Upload, X } from 'lucide-react'
import { toast } from '@/hooks/useToast'
import type { MenuEditorCategoryMeta } from '@/lib/menu/menu-editor-tabs'
import {
  activePizzaSizeNames,
  parsePizzaSizesFromGroups,
  type PizzaSizeRow,
} from '@/lib/menu/pizza-size-config'
import { cn } from '@/lib/utils'

type Props = {
  category: MenuEditorCategoryMeta
  productSizes?: string[]
  onSaved?: () => void
}

function PizzaSizePhotoCard({
  size,
  saving,
  onImageChange,
}: {
  size: PizzaSizeRow
  saving: boolean
  onImageChange: (url: string | null) => void
}) {
  const inputId = `pizza-size-photo-${size.id}`
  const [uploading, setUploading] = useState(false)

  const upload = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast({ title: 'Selecione uma imagem', variant: 'destructive' })
      return
    }
    setUploading(true)
    try {
      const form = new FormData()
      form.append('file', file)
      form.append('type', 'product')
      const res = await fetch('/api/upload', { method: 'POST', body: form })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro no upload')
      onImageChange(data.url)
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Falha no upload', variant: 'destructive' })
    } finally {
      setUploading(false)
    }
  }

  const busy = uploading || saving

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div
        onDrop={(e) => {
          e.preventDefault()
          const file = e.dataTransfer.files[0]
          if (file && !busy) void upload(file)
        }}
        onDragOver={(e) => e.preventDefault()}
        className={cn(
          'relative flex min-h-[220px] flex-1 flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 transition-colors',
          'border-gray-200 bg-white hover:border-gray-300 dark:border-gray-600 dark:bg-gray-800/50',
          busy && 'pointer-events-none opacity-70'
        )}
      >
        {busy ? (
          <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
        ) : size.image ? (
          <>
            <div className="relative mb-3 h-28 w-28 shrink-0 overflow-hidden rounded-lg">
              <Image src={size.image} alt="" fill className="object-cover" sizes="112px" />
            </div>
            <p className="mb-3 text-center text-sm font-semibold text-gray-800 dark:text-gray-100">
              {size.name}
            </p>
            <div className="flex gap-2">
              <label
                htmlFor={inputId}
                className="cursor-pointer rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
              >
                Trocar
              </label>
              <button
                type="button"
                onClick={() => onImageChange(null)}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-gray-600 dark:hover:bg-red-950/30"
              >
                <X className="mr-1 inline h-3 w-3" />
                Remover
              </button>
            </div>
          </>
        ) : (
          <label htmlFor={inputId} className="flex cursor-pointer flex-col items-center text-center">
            <Upload className="mb-3 h-8 w-8 text-gray-400" strokeWidth={1.5} />
            <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">Selecione uma imagem</p>
            <p className="mt-1.5 max-w-[200px] text-xs leading-snug text-gray-500 dark:text-gray-400">
              Arraste e solte ou clique para selecionar
            </p>
          </label>
        )}
        <input
          id={inputId}
          type="file"
          accept="image/*"
          className="hidden"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void upload(file)
            e.target.value = ''
          }}
        />
      </div>
      {!size.image ? (
        <p className="mt-2 text-center text-sm font-medium text-gray-700 dark:text-gray-300">{size.name}</p>
      ) : null}
    </div>
  )
}

export function MenuEditorPizzaPhotosPane({ category, productSizes, onSaved }: Props) {
  const [sizes, setSizes] = useState<PizzaSizeRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const load = useCallback(() => {
    const parsed = parsePizzaSizesFromGroups(category.defaultOptionGroups, {
      fallbackSizeNames: productSizes,
      category,
    })
    setSizes(parsed.filter((s) => s.status === 'ACTIVE' && s.name.trim()))
    setLoading(false)
  }, [category, productSizes])

  useEffect(() => {
    setLoading(true)
    load()
  }, [load])

  const persistSizes = async (next: PizzaSizeRow[]) => {
    setSaving(true)
    try {
      const all = parsePizzaSizesFromGroups(category.defaultOptionGroups, {
        fallbackSizeNames: productSizes,
        category,
      })
      const byId = new Map(next.map((s) => [s.id, s]))
      const merged = all.map((s) => {
        const patch = byId.get(s.id)
        return patch ? { ...s, image: patch.image ?? null } : s
      })
      for (const s of next) {
        if (!all.some((a) => a.id === s.id)) merged.push(s)
      }

      const res = await fetch('/api/menu-editor/pizza-sizes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ categoryId: category.id, sizes: merged }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar')
      setSizes(merged.filter((s) => s.status === 'ACTIVE' && s.name.trim()))
      toast({ title: 'Fotos salvas' })
      onSaved?.()
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Erro', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  const updateSizeImage = (sizeId: string, image: string | null) => {
    const next = sizes.map((s) => (s.id === sizeId ? { ...s, image } : s))
    setSizes(next)
    void persistSizes(next)
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    )
  }

  const activeNames = activePizzaSizeNames(sizes)

  if (activeNames.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-gray-300 bg-white px-6 py-14 text-center dark:border-gray-600 dark:bg-gray-800/50">
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Cadastre os tamanhos na aba <strong>Tamanhos</strong> para configurar as fotos de cada um.
        </p>
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-600 dark:bg-gray-800/90 sm:p-6">
      <p className="text-center text-sm text-gray-600 dark:text-gray-400">
        Configure as fotos que serão exibidas para cada tamanho de pizza.
      </p>

      <div
        className={cn(
          'mt-6 grid gap-4',
          sizes.length === 1 && 'grid-cols-1 max-w-xs mx-auto',
          sizes.length === 2 && 'grid-cols-1 sm:grid-cols-2',
          sizes.length >= 3 && 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
        )}
      >
        {sizes.map((size) => (
          <PizzaSizePhotoCard
            key={size.id}
            size={size}
            saving={saving}
            onImageChange={(url) => updateSizeImage(size.id, url)}
          />
        ))}
      </div>
    </div>
  )
}
