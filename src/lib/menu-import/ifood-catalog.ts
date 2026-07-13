import type { NormalizedMenu } from './types'
import { resolveProductImageFromRecord } from './product-image'

const IFOOD_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isIfoodMenuUrl(sourceUrl: string): boolean {
  try {
    return new URL(sourceUrl).hostname.toLowerCase().includes('ifood.com.br')
  } catch {
    return sourceUrl.toLowerCase().includes('ifood.com.br')
  }
}

export function extractIfoodMerchantId(sourceUrl: string): string | null {
  try {
    const parsed = new URL(sourceUrl)
    if (!parsed.hostname.toLowerCase().includes('ifood.com.br')) return null

    const segments = parsed.pathname.split('/').filter(Boolean)
    for (let i = segments.length - 1; i >= 0; i -= 1) {
      const segment = decodeURIComponent(segments[i] || '').trim()
      if (IFOOD_UUID_RE.test(segment)) return segment.toLowerCase()
    }

    for (const key of ['merchantId', 'merchant_id', 'restaurantId', 'id']) {
      const value = parsed.searchParams.get(key)?.trim()
      if (value && IFOOD_UUID_RE.test(value)) return value.toLowerCase()
    }

    return null
  } catch {
    return null
  }
}

function normalizePrice(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, value)
  if (typeof value === 'string') {
    const cleaned = value.replace(/[^\d,.-]/g, '').replace(',', '.')
    const parsed = Number(cleaned)
    if (Number.isFinite(parsed)) return Math.max(0, parsed)
  }
  return 0
}

export async function fetchIfoodMenuPayload(sourceUrl: string): Promise<string | null> {
  const merchantId = extractIfoodMerchantId(sourceUrl)
  if (!merchantId) return null

  const headers: Record<string, string> = {
    'User-Agent':
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    Accept: 'application/json',
    'Accept-Language': 'pt-BR,pt;q=0.9',
    platform: 'IOS',
    app_version: '9.122.0',
    Referer: sourceUrl,
  }

  const catalogUrl = `https://cw-marketplace.ifood.com.br/v1/merchants/${merchantId}/catalog`

  try {
    const response = await fetch(catalogUrl, { headers, cache: 'no-store' })
    if (!response.ok) return null
    const text = await response.text()
    if (!text.trim()) return null

    let parsed: { code?: string; data?: { menu?: unknown } } | null = null
    try {
      parsed = JSON.parse(text) as { code?: string; data?: { menu?: unknown } }
    } catch {
      return null
    }

    if (parsed?.code !== '00' || !Array.isArray(parsed?.data?.menu) || parsed.data.menu.length === 0) {
      return null
    }

    return text
  } catch {
    return null
  }
}

export function normalizeIfoodPayload(payload: unknown): NormalizedMenu | null {
  const menu = (payload as { data?: { menu?: unknown[] } })?.data?.menu
  if (!Array.isArray(menu) || menu.length === 0) return null

  const categories = menu
    .map((category: unknown) => {
      const cat = category as { name?: string; itens?: unknown[] }
      const products = (Array.isArray(cat?.itens) ? cat.itens : [])
        .filter((raw) => {
          const item = raw as { enabled?: boolean; availability?: string }
          if (item?.enabled === false) return false
          if (String(item?.availability || '').toUpperCase() === 'UNAVAILABLE') return false
          return true
        })
        .map((raw) => {
          const item = raw as {
            description?: string
            name?: string
            details?: string
            unitPrice?: number
            unitMinPrice?: number
            logoUrl?: string
          }
          const name = String(item?.description || item?.name || '').trim()
          if (!name) return null

          return {
            name,
            description: item?.details ? String(item.details).trim() : undefined,
            price: normalizePrice(item?.unitMinPrice ?? item?.unitPrice),
            image: resolveProductImageFromRecord(item),
            isActive: true,
            variants: [],
            extras: [],
          }
        })
        .filter((product): product is NonNullable<typeof product> => Boolean(product))

      return {
        name: String(cat?.name || 'Geral').trim() || 'Geral',
        products,
      }
    })
    .filter((category) => category.products.length > 0)

  if (categories.length === 0) return null
  return { categories }
}
