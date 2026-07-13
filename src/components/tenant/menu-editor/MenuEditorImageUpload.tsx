'use client'

import Image from 'next/image'
import { useRef, useState } from 'react'
import { ImageIcon, Loader2, X } from 'lucide-react'
import { toast } from '@/hooks/useToast'

type Props = {
  value: string | null
  onChange: (url: string | null) => void
  /** Sobrescreve tamanho padrão (160×160). */
  containerClassName?: string
}

export function MenuEditorImageUpload({ value, onChange, containerClassName }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)

  const upload = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
    const isImage =
      file.type.startsWith('image/') ||
      ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif'].includes(ext)
    if (!isImage) {
      toast({ title: 'Selecione uma imagem', variant: 'destructive' })
      return
    }
    setUploading(true)
    try {
      const form = new FormData()
      form.append('file', file)
      form.append('type', 'product')
      const res = await fetch('/api/upload', { method: 'POST', body: form, credentials: 'include' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro no upload')
      onChange(data.url)
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : 'Falha no upload', variant: 'destructive' })
    } finally {
      setUploading(false)
    }
  }

  return (
    <div
      onDrop={(e) => {
        e.preventDefault()
        const file = e.dataTransfer.files[0]
        if (file) void upload(file)
      }}
      onDragOver={(e) => e.preventDefault()}
      className={
        containerClassName ??
        'relative flex h-40 w-40 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 transition-colors hover:border-blue-500 hover:bg-blue-50/40 dark:border-gray-600 dark:bg-gray-800'
      }
    >
      {uploading ? (
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      ) : value ? (
        <>
          <Image src={value} alt="" fill className="rounded-xl object-cover" sizes="160px" />
          <div className="absolute right-1 top-1 flex gap-1">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="rounded-full bg-white/90 p-1 shadow hover:bg-white dark:bg-gray-900/90"
              title="Trocar imagem"
            >
              <ImageIcon className="h-3.5 w-3.5 text-gray-600 dark:text-gray-300" />
            </button>
            <button
              type="button"
              onClick={() => onChange(null)}
              className="rounded-full bg-white/90 p-1 shadow hover:bg-white dark:bg-gray-900/90"
              title="Remover"
            >
              <X className="h-3.5 w-3.5 text-red-500" />
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex flex-col items-center gap-1 px-3 py-4 text-center"
        >
          <ImageIcon className="h-7 w-7 text-gray-400" />
          <p className="text-xs leading-tight text-gray-500">
            Selecione uma imagem
            <br />
            <span className="text-gray-400">Arraste e solte ou clique</span>
          </p>
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void upload(file)
          e.target.value = ''
        }}
      />
    </div>
  )
}
