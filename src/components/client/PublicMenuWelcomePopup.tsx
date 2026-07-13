'use client'

import { useCallback, useEffect, useState } from 'react'
import Image from 'next/image'
import { ChevronLeft, ChevronRight, X, Tag } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { MenuWelcomePopupSettings } from '@/lib/menu/menu-welcome-popup'
import { menuWelcomePopupSessionKey } from '@/lib/menu/menu-welcome-popup'

export type WelcomePopupProduct = {
  id: string
  title: string
  subtitle?: string | null
  priceLabel: string
  comparePriceLabel?: string | null
  imageUrl?: string | null
  disabled?: boolean
  onSelect: () => void
}

type Props = {
  tenantSlug: string
  settings: MenuWelcomePopupSettings
  products: WelcomePopupProduct[]
  accentColor?: string | null
}

export function PublicMenuWelcomePopup({ tenantSlug, settings, products, accentColor }: Props) {
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(0)

  const accent = accentColor?.trim() || '#f97316'
  const visibleProducts = products.filter((p) => !p.disabled)

  useEffect(() => {
    if (!settings.enabled || visibleProducts.length === 0) return
    try {
      const key = menuWelcomePopupSessionKey(tenantSlug)
      if (sessionStorage.getItem(key) === '1') return
      const t = window.setTimeout(() => setOpen(true), 400)
      return () => window.clearTimeout(t)
    } catch {
      setOpen(true)
    }
  }, [settings.enabled, tenantSlug, visibleProducts.length])

  const dismiss = useCallback(() => {
    setOpen(false)
    try {
      sessionStorage.setItem(menuWelcomePopupSessionKey(tenantSlug), '1')
    } catch {
      /* ignore */
    }
  }, [tenantSlug])

  const goPrev = () => setIndex((i) => (i <= 0 ? visibleProducts.length - 1 : i - 1))
  const goNext = () => setIndex((i) => (i >= visibleProducts.length - 1 ? 0 : i + 1))

  useEffect(() => {
    if (!open) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [open])

  if (!open || visibleProducts.length === 0) return null

  const product = visibleProducts[index] ?? visibleProducts[0]
  const showArrows = visibleProducts.length > 1

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={settings.title}
      onClick={dismiss}
    >
      <div
        className="relative my-auto w-full max-w-md overflow-hidden rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative px-5 pb-4 pt-5 text-white" style={{ backgroundColor: accent }}>
          <button
            type="button"
            onClick={dismiss}
            className="absolute right-3 top-3 rounded-full p-1.5 text-white/90 hover:bg-white/15"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="flex items-start gap-2 pr-8">
            <Tag className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            <div>
              <h2 className="text-lg font-bold leading-tight">{settings.title}</h2>
              {settings.subtitle ? (
                <p className="mt-1 text-sm text-white/90">{settings.subtitle}</p>
              ) : null}
            </div>
          </div>
        </div>

        <div className="relative bg-white px-4 pb-5 pt-4 dark:bg-gray-900">
          {showArrows ? (
            <button
              type="button"
              onClick={goPrev}
              className="absolute left-1 top-1/2 z-10 -translate-y-1/2 rounded-full border border-gray-200 bg-white p-2 shadow-md dark:border-gray-700 dark:bg-gray-800"
              aria-label="Oferta anterior"
            >
              <ChevronLeft className="h-5 w-5 text-gray-600 dark:text-gray-300" />
            </button>
          ) : null}

          <div className={cn('mx-auto max-w-[280px]', showArrows && 'px-10')}>
            <div className="relative mx-auto aspect-square w-full max-w-[220px] overflow-hidden rounded-xl bg-gray-100 dark:bg-gray-800">
              {product.imageUrl ? (
                <Image
                  src={product.imageUrl}
                  alt=""
                  fill
                  className="object-cover"
                  sizes="220px"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-4xl opacity-30">🍽️</div>
              )}
              <span className="absolute right-2 top-2 rounded-md bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                Oferta
              </span>
            </div>

            <h3 className="mt-4 text-center text-base font-bold leading-snug text-gray-900 dark:text-white">
              {product.title}
            </h3>
            {product.subtitle ? (
              <p className="mt-1 line-clamp-2 text-center text-xs text-gray-500 dark:text-gray-400">
                {product.subtitle}
              </p>
            ) : null}

            <div className="mt-3 flex flex-wrap items-baseline justify-center gap-x-2 gap-y-1">
              {product.comparePriceLabel ? (
                <span className="text-sm text-gray-400 line-through">{product.comparePriceLabel}</span>
              ) : null}
              {product.priceLabel ? (
                <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                  {product.priceLabel}
                </span>
              ) : null}
            </div>

            <button
              type="button"
              disabled={product.disabled}
              onClick={() => {
                product.onSelect()
                dismiss()
              }}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold text-white shadow-md transition-opacity hover:opacity-95 disabled:opacity-50"
              style={{ backgroundColor: accent }}
            >
              Quero este! 🛒
            </button>

            {showArrows ? (
              <p className="mt-3 text-center text-[11px] text-gray-400">
                {index + 1} de {visibleProducts.length}
              </p>
            ) : null}
          </div>

          {showArrows ? (
            <button
              type="button"
              onClick={goNext}
              className="absolute right-1 top-1/2 z-10 -translate-y-1/2 rounded-full border border-gray-200 bg-white p-2 shadow-md dark:border-gray-700 dark:bg-gray-800"
              aria-label="Próxima oferta"
            >
              <ChevronRight className="h-5 w-5 text-gray-600 dark:text-gray-300" />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
