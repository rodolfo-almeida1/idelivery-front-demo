'use client'

import { useEffect, useMemo, useState } from 'react'
import { MenuClient } from '@/components/client/MenuClient'

type PreviewPayload = {
  menu: {
    categories: Array<{
      name: string
      description?: string
      products: Array<{
        name: string
        description?: string
        price: number
        image?: string
        isBuildYourOwn?: boolean
        buildYourOwnRecheiosLabel?: string
        buildYourOwnBasePrice?: number
        buildYourOwnMinRecheios?: number
        buildYourOwnMaxRecheiosIncluded?: number
        buildYourOwnPricePerExtraRecheio?: number
        buildYourOwnMaxExtrasIncluded?: number
        buildYourOwnPricePerExtraAdicional?: number
        buildYourOwnCustomGroups?: Array<{
          key: string
          name: string
          minRequired?: number
          maxIncluded?: number | null
          pricePerExtra?: number
          order?: number
        }>
        variants?: Array<{ name: string; price?: number; group?: string }>
        extras?: Array<{ name: string; price?: number; kind?: 'RECHEIO' | 'EXTRA' | 'GROUP'; groupKey?: string }>
      }>
    }>
  }
}

export default function MenuPreviewPage() {
  const [payload, setPayload] = useState<PreviewPayload | null>(null)
  const [tenant, setTenant] = useState<any>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const raw = window.sessionStorage.getItem('menuImportPreviewData')
      if (!raw) return
      const parsed = JSON.parse(raw)
      if (parsed?.menu?.categories) {
        setPayload(parsed as PreviewPayload)
      }
    } catch {
      // Sem payload válido de prévia.
    }
  }, [])

  useEffect(() => {
    const loadTenant = async () => {
      try {
        const response = await fetch('/api/tenant', { cache: 'no-store' })
        const data = await response.json()
        if (response.ok && data) setTenant(data)
      } catch {
        // fallback para tenant mínimo
      }
    }
    loadTenant()
  }, [])

  const categories = useMemo(() => {
    const source = payload?.menu?.categories || []
    return source.map((category, categoryIndex) => ({
      id: `preview-category-${categoryIndex}`,
      name: category.name || `Categoria ${categoryIndex + 1}`,
      description: category.description || null,
      products: (category.products || []).map((product, productIndex) => ({
        id: `preview-product-${categoryIndex}-${productIndex}`,
        name: product.name || `Produto ${productIndex + 1}`,
        description: product.description || null,
        image: product.image || null,
        price: Number(product.price || 0),
        isBuildYourOwn: product.isBuildYourOwn === true,
        buildYourOwnRecheiosLabel: product.buildYourOwnRecheiosLabel || null,
        buildYourOwnBasePrice: product.buildYourOwnBasePrice != null ? Number(product.buildYourOwnBasePrice) : null,
        buildYourOwnMinRecheios: product.buildYourOwnMinRecheios != null ? Number(product.buildYourOwnMinRecheios) : null,
        buildYourOwnMaxRecheiosIncluded:
          product.buildYourOwnMaxRecheiosIncluded != null ? Number(product.buildYourOwnMaxRecheiosIncluded) : null,
        buildYourOwnPricePerExtraRecheio:
          product.buildYourOwnPricePerExtraRecheio != null ? Number(product.buildYourOwnPricePerExtraRecheio) : null,
        buildYourOwnMaxExtrasIncluded:
          product.buildYourOwnMaxExtrasIncluded != null ? Number(product.buildYourOwnMaxExtrasIncluded) : null,
        buildYourOwnPricePerExtraAdicional:
          product.buildYourOwnPricePerExtraAdicional != null ? Number(product.buildYourOwnPricePerExtraAdicional) : null,
        buildYourOwnCustomGroups: Array.isArray(product.buildYourOwnCustomGroups)
          ? product.buildYourOwnCustomGroups.map((group, index) => ({
              key: String(group?.key || '').trim() || `group-${index + 1}`,
              name: String(group?.name || `Grupo ${index + 1}`).trim(),
              minRequired: group?.minRequired != null ? Number(group.minRequired) : 0,
              maxIncluded: group?.maxIncluded != null ? Number(group.maxIncluded) : null,
              pricePerExtra: group?.pricePerExtra != null ? Number(group.pricePerExtra) : 0,
              order: group?.order != null ? Number(group.order) : index,
            }))
          : [],
        variants: (product.variants || []).map((variant, variantIndex) => ({
          id: `preview-variant-${categoryIndex}-${productIndex}-${variantIndex}`,
          name: variant.name || `Variação ${variantIndex + 1}`,
          price: Number(variant.price || 0),
          variantGroup: variant.group || null,
        })),
        extras: (product.extras || []).map((extra, extraIndex) => ({
          id: `preview-extra-${categoryIndex}-${productIndex}-${extraIndex}`,
          name: extra.name || `Extra ${extraIndex + 1}`,
          price: Number(extra.price || 0),
          kind: extra.kind || 'EXTRA',
          groupKey: extra.groupKey || null,
          isOutOfStock: false,
        })),
      })),
    }))
  }, [payload])

  const tenantData = useMemo(
    () => ({
      id: tenant?.id || 'preview-tenant',
      name: tenant?.name || 'Prévia do cardápio',
      slug: tenant?.slug || 'preview',
      logo: tenant?.logo || null,
      primaryColor: tenant?.primaryColor || null,
      secondaryColor: tenant?.secondaryColor || null,
      minOrderValue: tenant?.minOrderValue || null,
      menuBackgroundImage: tenant?.menuBackgroundImage || null,
      menuTheme: tenant?.menuTheme || null,
      menuHeaderStyle: tenant?.menuHeaderStyle || null,
      menuHeaderBackgroundImage: tenant?.menuHeaderBackgroundImage || null,
      menuHeaderBackgroundImageMobile: tenant?.menuHeaderBackgroundImageMobile || null,
      menuHeaderShowStoreName: tenant?.menuHeaderShowStoreName ?? true,
      buttonColor: tenant?.buttonColor || null,
      businessType: tenant?.businessType || null,
      defaultEstimatedDeliveryMinutes: tenant?.defaultEstimatedDeliveryMinutes || null,
      loyaltyProgram: tenant?.loyaltyProgram || null,
      estimatedDeliveryMin: tenant?.estimatedDeliveryMin || null,
      estimatedDeliveryMax: tenant?.estimatedDeliveryMax || null,
      locationLabel: tenant?.locationLabel || null,
    }),
    [tenant]
  )

  if (!payload?.menu?.categories?.length) {
    return (
      <div className="min-h-screen bg-slate-950 text-white p-6">
        <div className="max-w-3xl mx-auto rounded-xl border border-slate-800 bg-slate-900 p-6">
          <p className="text-lg font-semibold">Prévia indisponível</p>
          <p className="text-sm text-slate-300 mt-2">
            Volte ao importador, gere a pré-visualização e clique novamente em Pagina real interativa.
          </p>
        </div>
      </div>
    )
  }

  const isDark = tenantData.menuTheme === 'DARK'

  return (
    <div
      className="min-h-screen"
      style={{ backgroundColor: isDark ? '#0f172a' : '#f5f5f5' }}
    >
      <MenuClient
        tenant={tenantData}
        categories={categories}
        operatingStatus={{ isOpen: true, message: 'Prévia em modo interativo' }}
      />
    </div>
  )
}

