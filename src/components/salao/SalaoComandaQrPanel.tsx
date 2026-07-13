'use client'

import { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import { Copy, ExternalLink, QrCode } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toast } from '@/hooks/useToast'
import { buildMesaQrImageUrl, buildMesaQrUrl } from '@/lib/presencial/mesa-qr-url'

type Props = {
  tenantSlug: string
  mesaId: string
  mesaName: string
}

export function SalaoComandaQrPanel({ tenantSlug, mesaId, mesaName }: Props) {
  const [copied, setCopied] = useState(false)
  const mesaUrl = useMemo(() => buildMesaQrUrl(tenantSlug, mesaId), [tenantSlug, mesaId])
  const qrImageUrl = useMemo(() => buildMesaQrImageUrl(mesaUrl, 200), [mesaUrl])

  useEffect(() => {
    setCopied(false)
  }, [mesaId])

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(mesaUrl)
      setCopied(true)
      toast({ title: 'Link do QR copiado' })
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast({ title: 'Não foi possível copiar', variant: 'destructive' })
    }
  }

  return (
    <div className="rounded-2xl border border-dashed border-blue-300 dark:border-blue-700/60 bg-blue-50/40 dark:bg-blue-950/20 p-4">
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
          <QrCode className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-gray-900 dark:text-white text-sm">QR da {mesaName}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Cliente pede pelo celular; itens entram nesta comanda.
          </p>
        </div>
        <div className="bg-white p-1.5 rounded-lg border border-gray-200 shrink-0">
          <Image src={qrImageUrl} alt="" width={88} height={88} unoptimized />
        </div>
      </div>
      <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-3 break-all leading-snug">{mesaUrl}</p>
      <div className="flex flex-wrap gap-2 mt-3">
        <Button type="button" size="sm" variant="outline" className="gap-1.5" onClick={() => void copyLink()}>
          <Copy className="h-3.5 w-3.5" />
          {copied ? 'Copiado' : 'Copiar link'}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="gap-1.5"
          onClick={() => window.open(mesaUrl, '_blank', 'noopener,noreferrer')}
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Abrir cardápio
        </Button>
      </div>
    </div>
  )
}
