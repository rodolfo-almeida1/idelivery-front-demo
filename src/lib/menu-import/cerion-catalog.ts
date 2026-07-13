import type { NormalizedMenu } from './types'
import { normalizeMenuImageUrl } from './product-image'

function normalizePrice(value: string): number {
  const cleaned = value.replace(/[^\d,.-]/g, '').replace(',', '.')
  const parsed = Number(cleaned)
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0
}

export function isCerionShopUrl(sourceUrl: string): boolean {
  try {
    const host = new URL(sourceUrl).hostname.toLowerCase()
    return host === 'cerionshop.com' || host.endsWith('.cerionshop.com')
  } catch {
    return false
  }
}

function cerionHomeUrl(sourceUrl: string): string {
  const parsed = new URL(sourceUrl)
  return `${parsed.origin}/`
}

/** HTML server-rendered do ceriOn Shop (lojas *.cerionshop.com). */
export function parseCerionShopHtml(html: string): NormalizedMenu {
  const categories: NormalizedMenu['categories'] = []
  const blocks = html.split(/<div class="categoria">/i)

  for (let i = 1; i < blocks.length; i++) {
    const block = blocks[i]
    const titleMatch = block.match(/<span class="title">\s*([^<]+?)\s*<\/span>/i)
    const categoryName = titleMatch?.[1]?.replace(/\s+/g, ' ').trim() || ''
    if (!categoryName) continue

    const products: NormalizedMenu['categories'][0]['products'] = []
    const productBlocks = block.split(/<div class="novoproduto">/i)

    for (let j = 1; j < productBlocks.length; j++) {
      const pblock = productBlocks[j].split(/<div class="novoproduto">/i)[0]
      const linkMatch = pblock.match(
        /<a[^>]+href="([^"]*\/produto\/\d+)"[^>]*title="([^"]*)"/i
      )
      const nomeMatch = pblock.match(/<span class="nome">\s*([^<]+?)\s*<\/span>/i)
      const descMatch = pblock.match(/<span class="descricao[^"]*">\s*([^<]*?)\s*<\/span>/i)
      const priceMatch = pblock.match(/<span class="valor[^"]*">\s*([^<]+?)\s*<\/span>/i)
      const imgMatch = pblock.match(/<img src="([^"]+)"/i)

      const name = (nomeMatch?.[1] || linkMatch?.[2] || '').replace(/\s+/g, ' ').trim()
      if (!name) continue

      const description = descMatch?.[1]?.replace(/\s+/g, ' ').trim() || undefined
      const priceRaw = priceMatch?.[1] || ''
      const imageRaw = imgMatch?.[1]?.trim()

      products.push({
        name,
        description: description || undefined,
        price: normalizePrice(priceRaw),
        image: imageRaw ? normalizeMenuImageUrl(imageRaw) : undefined,
        isActive: true,
      })
    }

    if (products.length > 0) {
      categories.push({ name: categoryName, products })
    }
  }

  return { categories }
}

function extractCerionCategoryUrls(html: string, origin: string): string[] {
  const urls = new Set<string>()
  const re = /href="(https?:\/\/[^"]*?\/categoria\/\d+)[^"]*"/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(html)) !== null) {
    const raw = m[1].trim()
    try {
      const u = new URL(raw)
      if (u.origin === origin) urls.add(u.toString().replace(/\s+$/, ''))
    } catch {
      // ignore
    }
  }
  return Array.from(urls)
}

function mergeCerionMenus(target: NormalizedMenu, extra: NormalizedMenu): NormalizedMenu {
  const byName = new Map<string, NormalizedMenu['categories'][0]>()
  for (const cat of target.categories) {
    byName.set(cat.name.toLowerCase(), {
      ...cat,
      products: [...cat.products],
    })
  }
  for (const cat of extra.categories) {
    const key = cat.name.toLowerCase()
    const existing = byName.get(key)
    if (!existing) {
      byName.set(key, { ...cat, products: [...cat.products] })
      continue
    }
    const seen = new Set(existing.products.map((p) => p.name.toLowerCase()))
    for (const p of cat.products) {
      const pk = p.name.toLowerCase()
      if (!seen.has(pk)) {
        existing.products.push(p)
        seen.add(pk)
      }
    }
  }
  return { categories: Array.from(byName.values()) }
}

const CERION_FETCH_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'pt-BR,pt;q=0.9',
}

async function fetchCerionHtml(url: string, referer?: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { ...CERION_FETCH_HEADERS, ...(referer ? { Referer: referer } : {}) },
      cache: 'no-store',
    })
    if (!res.ok) return null
    const text = await res.text()
    return text.trim() ? text : null
  } catch {
    return null
  }
}

/**
 * Busca cardápio ceriOn Shop: página inicial + páginas /categoria/{id} quando existirem.
 */
export async function fetchCerionShopMenu(sourceUrl: string): Promise<NormalizedMenu | null> {
  if (!isCerionShopUrl(sourceUrl)) return null

  const homeUrl = cerionHomeUrl(sourceUrl)
  const origin = new URL(homeUrl).origin

  const homeHtml = await fetchCerionHtml(homeUrl)
  if (!homeHtml) return null

  let menu = parseCerionShopHtml(homeHtml)
  if (menu.categories.length === 0) return null

  const categoryUrls = extractCerionCategoryUrls(homeHtml, origin).slice(0, 24)
  for (const catUrl of categoryUrls) {
    const catHtml = await fetchCerionHtml(catUrl, homeUrl)
    if (!catHtml) continue
    const partial = parseCerionShopHtml(catHtml)
    if (partial.categories.length > 0) {
      menu = mergeCerionMenus(menu, partial)
    }
  }

  const totalProducts = menu.categories.reduce((s, c) => s + c.products.length, 0)
  return totalProducts > 0 ? menu : null
}
