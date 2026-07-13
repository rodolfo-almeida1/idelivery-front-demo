'use client'

import NextImage from 'next/image'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { ScheduledCampaignContentMode } from '@/lib/marketing/scheduled-campaign-types'

type DispatchPreviewModalProps = {
  open: boolean
  onClose: () => void
  title: string
  contentMode: ScheduledCampaignContentMode
  message: string
  imageUrl?: string | null
  audienceLabel?: string
  audienceCount?: number
  confirmLabel?: string
  onConfirm?: () => void
  confirming?: boolean
}

export function DispatchPreviewModal({
  open,
  onClose,
  title,
  contentMode,
  message,
  imageUrl,
  audienceLabel,
  audienceCount,
  confirmLabel,
  onConfirm,
  confirming,
}: DispatchPreviewModalProps) {
  if (!open) return null

  const showImage = contentMode === 'IMAGE' || contentMode === 'IMAGE_TEXT'
  const showText = contentMode === 'TEXT' || contentMode === 'IMAGE_TEXT'

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl dark:border-gray-700 dark:bg-gray-900">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">Preview do disparo</h3>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800"
            aria-label="Fechar preview"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {(audienceLabel || audienceCount != null) && (
          <p className="mt-3 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800 dark:bg-blue-950/40 dark:text-blue-200">
            Público: <strong>{audienceLabel}</strong>
            {audienceCount != null ? ` · ${audienceCount} contato(s) elegível(is)` : ''}
          </p>
        )}

        <div className="mt-4 rounded-2xl border border-gray-200 bg-[#e5ddd5] p-4 dark:border-gray-700 dark:bg-[#0b141a]">
          <div className="ml-auto max-w-[92%] rounded-lg rounded-tr-none bg-[#dcf8c6] p-3 shadow-sm dark:bg-[#005c4b]">
            {showImage && imageUrl ? (
              <div className="relative mb-2 aspect-[4/3] w-full overflow-hidden rounded-md bg-gray-200">
                <NextImage
                  src={imageUrl}
                  alt="Preview"
                  fill
                  sizes="320px"
                  className="object-cover"
                  unoptimized
                />
              </div>
            ) : showImage ? (
              <div className="mb-2 flex aspect-[4/3] items-center justify-center rounded-md bg-gray-200 text-xs text-gray-500">
                Imagem do disparo
              </div>
            ) : null}
            {showText && message.trim() ? (
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-gray-900 dark:text-gray-100">
                {message}
              </p>
            ) : showText ? (
              <p className="text-sm italic text-gray-500">Mensagem aparecerá aqui</p>
            ) : null}
            {!showText && !showImage && (
              <p className="text-sm italic text-gray-500">Configure o conteúdo do disparo</p>
            )}
          </div>
          <p className="mt-2 text-center text-[10px] text-gray-500 dark:text-gray-400">
            Simulação de como o cliente verá no WhatsApp
          </p>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Fechar
          </Button>
          {onConfirm && confirmLabel ? (
            <Button type="button" disabled={confirming} onClick={onConfirm}>
              {confirming ? 'Enviando...' : confirmLabel}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
