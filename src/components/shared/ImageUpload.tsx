'use client'

import { useState, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Upload, X } from 'lucide-react'
import { toast } from '@/hooks/useToast'

interface ImageUploadProps {
  value: string | null
  onChange: (url: string | null) => void
  type?: 'product' | 'tenant' | 'category'
  label?: string
}

export function ImageUpload({
  value,
  onChange,
  type = 'product',
  label = 'Imagem',
}: ImageUploadProps) {
  const [loading, setLoading] = useState(false)
  const [urlInput, setUrlInput] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const handleFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast({ title: 'Selecione uma imagem (JPEG, PNG, GIF ou WebP)', variant: 'destructive' })
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: 'Imagem muito grande. Máximo 5MB.', variant: 'destructive' })
      return
    }
    setLoading(true)
    try {
      const form = new FormData()
      form.append('file', file)
      form.append('type', type)
      const res = await fetch('/api/upload', { method: 'POST', body: form })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao enviar imagem')
      }
      if (data.url) {
        onChange(data.url)
        toast({ title: 'Imagem enviada!' })
      }
    } catch (e: any) {
      toast({ title: e.message || 'Erro ao carregar imagem', variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }

  const onSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) handleFile(file)
    e.target.value = ''
  }

  const applyUrl = () => {
    const u = urlInput.trim()
    if (!u) return
    if (!u.startsWith('http') && !u.startsWith('/')) {
      toast({ title: 'URL inválida', variant: 'destructive' })
      return
    }
    onChange(u)
    setUrlInput('')
  }

  return (
    <div className="space-y-3">
      {label && <Label>{label}</Label>}
      {value ? (
        <div className="relative inline-block rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
          <img
            src={value}
            alt="Preview"
            className="max-h-48 object-contain bg-gray-50 dark:bg-gray-900"
            onError={() => onChange(null)}
          />
          <button
            type="button"
            onClick={() => onChange(null)}
            className="absolute top-2 right-2 p-1.5 rounded-full bg-red-500 text-white hover:bg-red-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div
          onDrop={onDrop}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
            dragOver ? 'border-blue-500 bg-blue-50/50 dark:bg-gray-700' : 'border-gray-300 dark:border-gray-600'
          }`}
        >
          <Upload className="h-10 w-10 mx-auto text-gray-400 dark:text-gray-500 mb-2" />
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">Nenhuma imagem selecionada</p>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            className="hidden"
            onChange={onSelect}
            disabled={loading}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => inputRef.current?.click()}
            disabled={loading}
          >
            {loading ? 'Enviando...' : 'Selecionar Imagem'}
          </Button>
        </div>
      )}
      <div>
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Ou cole a URL da imagem</p>
        <div className="flex gap-2">
          <Input
            placeholder="https://exemplo.com/imagem.jpg ou /uploads/..."
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && applyUrl()}
            className="dark:bg-gray-700 dark:border-gray-600"
          />
          <Button type="button" variant="outline" onClick={applyUrl}>
            Usar URL
          </Button>
        </div>
      </div>
    </div>
  )
}
