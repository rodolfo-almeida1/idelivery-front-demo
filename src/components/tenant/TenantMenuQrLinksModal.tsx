'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { X, QrCode, Download, Copy, Check, Instagram, Facebook } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/hooks/useToast'
import { useTenantUrl } from '@/hooks/useTenantUrl'
import {
  buildPublicMenuUrl,
  MENU_SHARE_PLATFORMS,
} from '@/lib/menu/public-menu-link'
import { cn } from '@/lib/utils'

type CouponOption = { id: string; code: string; description: string | null }

type Props = {
  open: boolean
  onClose: () => void
}

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  )
}

export function TenantMenuQrLinksModal({ open, onClose }: Props) {
  const baseUrl = useTenantUrl()
  const [tab, setTab] = useState<'qr' | 'links'>('qr')
  const [utmSource, setUtmSource] = useState('')
  const [couponCode, setCouponCode] = useState('')
  const [coupons, setCoupons] = useState<CouponOption[]>([])
  const [customTrackName, setCustomTrackName] = useState('')
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [qrImageUrl, setQrImageUrl] = useState('')

  const menuUrl = useMemo(
    () => buildPublicMenuUrl(baseUrl, { utmSource, couponCode: couponCode || null }),
    [baseUrl, utmSource, couponCode]
  )

  const loadCoupons = useCallback(async () => {
    try {
      const res = await fetch('/api/tenant/coupons/active')
      const data = await res.json().catch(() => ({}))
      if (res.ok && Array.isArray(data.coupons)) {
        setCoupons(data.coupons)
      }
    } catch {
      /* opcional */
    }
  }, [])

  useEffect(() => {
    if (!open) return
    setTab('qr')
    setUtmSource('')
    setCouponCode('')
    setCustomTrackName('')
    setCopiedKey(null)
    setQrImageUrl('')
    void loadCoupons()
  }, [open, loadCoupons])

  useEffect(() => {
    if (!open || !menuUrl) {
      setQrImageUrl('')
      return
    }
    const encoded = encodeURIComponent(menuUrl)
    setQrImageUrl(
      `https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=8&data=${encoded}`
    )
  }, [open, menuUrl])

  const copyLink = async (url: string, key: string) => {
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      setCopiedKey(key)
      toast({ title: 'Link copiado' })
      setTimeout(() => setCopiedKey(null), 2000)
    } catch {
      toast({ title: 'Não foi possível copiar', variant: 'destructive' })
    }
  }

  const downloadQr = () => {
    if (!qrImageUrl) return
    const link = document.createElement('a')
    link.href = qrImageUrl
    link.download = 'cardapio-qrcode.png'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    toast({ title: 'QR Code baixado' })
  }

  const platformLinks = useMemo(
    () =>
      MENU_SHARE_PLATFORMS.map((p) => ({
        ...p,
        url: buildPublicMenuUrl(baseUrl, {
          utmSource: p.id,
          couponCode: couponCode || null,
        }),
      })),
    [baseUrl, couponCode]
  )

  const customLink = useMemo(() => {
    const name = customTrackName.trim()
    if (!name) return ''
    return buildPublicMenuUrl(baseUrl, { utmSource: name, couponCode: couponCode || null })
  }, [baseUrl, customTrackName, couponCode])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <button
        type="button"
        className="absolute inset-0 bg-black/45"
        aria-label="Fechar"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="menu-qr-links-title"
        className="relative z-10 flex max-h-[min(90vh,640px)] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-xl dark:bg-gray-900"
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4 dark:border-gray-800">
          <h2
            id="menu-qr-links-title"
            className="text-lg font-semibold text-gray-900 dark:text-white"
          >
            QR Code e Links
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex border-b border-gray-200 dark:border-gray-800">
          {(['qr', 'links'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={cn(
                'flex-1 px-4 py-3 text-sm font-semibold transition-colors',
                tab === key
                  ? 'border-b-2 border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400'
                  : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
              )}
            >
              {key === 'qr' ? 'QR Code' : 'Links'}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {!baseUrl ? (
            <p className="text-sm text-gray-500 dark:text-gray-400">Carregando URL do cardápio…</p>
          ) : tab === 'qr' ? (
            <div className="space-y-4">
              <div>
                <Label htmlFor="utm-source" className="text-gray-700 dark:text-gray-300">
                  UTM Source
                </Label>
                <Input
                  id="utm-source"
                  value={utmSource}
                  onChange={(e) => setUtmSource(e.target.value)}
                  placeholder="Ex: Instagram, Whatsapp, Facebook"
                  className="mt-1.5 dark:bg-gray-800 dark:border-gray-700"
                />
              </div>
              <div>
                <Label htmlFor="qr-coupon" className="text-gray-700 dark:text-gray-300">
                  Cupom de desconto
                </Label>
                <select
                  id="qr-coupon"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  className="mt-1.5 flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                >
                  <option value="">Sem cupom</option>
                  {coupons.map((c) => (
                    <option key={c.id} value={c.code}>
                      {c.code}
                      {c.description ? ` — ${c.description}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              {qrImageUrl ? (
                <div className="flex justify-center py-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrImageUrl}
                    alt="QR Code do cardápio"
                    className="h-48 w-48 rounded-lg border border-gray-200 bg-white p-2 dark:border-gray-700"
                  />
                </div>
              ) : null}
              <Button
                type="button"
                variant="outline"
                className="w-full border-blue-600 text-blue-600 hover:bg-blue-50 dark:border-blue-400 dark:text-blue-400 dark:hover:bg-blue-950/40"
                disabled={!qrImageUrl}
                onClick={downloadQr}
              >
                <QrCode className="mr-2 h-4 w-4" />
                Baixar QRCode
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {platformLinks.map((platform) => {
                const Icon =
                  platform.id === 'Instagram'
                    ? Instagram
                    : platform.id === 'Facebook'
                      ? Facebook
                      : WhatsAppIcon
                const iconClass =
                  platform.id === 'Instagram'
                    ? 'text-pink-600'
                    : platform.id === 'Facebook'
                      ? 'text-blue-600'
                      : 'text-green-600'
                return (
                  <div
                    key={platform.id}
                    className="rounded-xl border border-gray-200 p-3 dark:border-gray-700"
                  >
                    <div className="mb-2 flex items-center gap-2">
                      <Icon className={cn('h-5 w-5', iconClass)} />
                      <span className="text-sm font-semibold text-gray-900 dark:text-white">
                        {platform.label}
                      </span>
                    </div>
                    <p className="mb-2 line-clamp-2 break-all text-[11px] text-gray-500 dark:text-gray-400">
                      {platform.url}
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      className="w-full bg-blue-600 hover:bg-blue-700"
                      onClick={() => void copyLink(platform.url, platform.id)}
                    >
                      {copiedKey === platform.id ? (
                        <>
                          <Check className="mr-1.5 h-3.5 w-3.5" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="mr-1.5 h-3.5 w-3.5" />
                          Copiar
                        </>
                      )}
                    </Button>
                  </div>
                )
              })}
              <div className="rounded-xl border border-gray-200 p-3 dark:border-gray-700 sm:col-span-2">
                <p className="mb-2 text-sm font-semibold text-gray-900 dark:text-white">
                  Personalizado
                </p>
                <Label htmlFor="custom-track" className="text-xs text-gray-600 dark:text-gray-400">
                  Nome para rastreio
                </Label>
                <Input
                  id="custom-track"
                  value={customTrackName}
                  onChange={(e) => setCustomTrackName(e.target.value)}
                  placeholder="Ex: panfleto, outdoor"
                  className="mt-1 mb-2 dark:bg-gray-800 dark:border-gray-700"
                />
                <Button
                  type="button"
                  size="sm"
                  className="w-full bg-blue-600 hover:bg-blue-700"
                  disabled={!customLink}
                  onClick={() => void copyLink(customLink, 'custom')}
                >
                  {copiedKey === 'custom' ? (
                    <>
                      <Check className="mr-1.5 h-3.5 w-3.5" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="mr-1.5 h-3.5 w-3.5" />
                      Copiar
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end border-t border-gray-200 px-5 py-3 dark:border-gray-800">
          <Button type="button" onClick={onClose} className="bg-blue-600 hover:bg-blue-700">
            Fechar
          </Button>
        </div>
      </div>
    </div>
  )
}
