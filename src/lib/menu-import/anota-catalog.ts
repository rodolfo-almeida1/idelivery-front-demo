import type { NormalizedMenu } from './types'
import { resolveProductImageFromRecord } from './product-image'

function normalizePrice(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, value)
  if (typeof value === 'string') {
    const cleaned = value.replace(/[^\d,.-]/g, '').replace(',', '.')
    const parsed = Number(cleaned)
    if (Number.isFinite(parsed)) return Math.max(0, parsed)
  }
  return 0
}

function extractAnotaSlug(sourceUrl: string): string | null {
  try {
    const parsed = new URL(sourceUrl)
    const match = parsed.pathname.match(/\/loja\/([^/?#]+)/i)
    if (!match?.[1]) return null
    return decodeURIComponent(match[1]).trim() || null
  } catch {
    return null
  }
}

export function isAnotaUrl(sourceUrl: string): boolean {
  try {
    const host = new URL(sourceUrl).hostname.toLowerCase()
    return host === 'pedido.anota.ai' || host.endsWith('.anota.ai')
  } catch {
    return false
  }
}

export async function fetchAnotaMenuPayload(sourceUrl: string): Promise<string | null> {
  try {
    if (!isAnotaUrl(sourceUrl)) return null
    const slug = extractAnotaSlug(sourceUrl)
    if (!slug) return null

    const baseUrl = 'https://api.anota.ai/'
    const commonHeaders: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (compatible; iDeliveryImporter/1.0)',
      Accept: 'application/json,text/plain,*/*',
      Origin: 'https://pedido.anota.ai',
      Referer: sourceUrl,
    }

    const tokenResponse = await fetch(`${baseUrl}noauth/access/get-token/${encodeURIComponent(slug)}`, {
      headers: commonHeaders,
      cache: 'no-store',
    })
    if (!tokenResponse.ok) return null

    const tokenJson = await tokenResponse.json().catch(() => null)
    const token = tokenJson?.token ? String(tokenJson.token) : ''
    if (!token) return null

    const menuResponse = await fetch(
      `${baseUrl}clientauth/nm-category/menu-merchant?displaySources=DIGITAL_MENU`,
      { headers: { ...commonHeaders, Authorization: token }, cache: 'no-store' }
    )
    if (!menuResponse.ok) return null

    const menuText = await menuResponse.text()
    return menuText.trim() ? menuText : null
  } catch {
    return null
  }
}

export function normalizeAnotaPayload(payload: any): NormalizedMenu | null {
  const rootMenu = payload?.data?.menu || payload?.menu || null
  if (!rootMenu) return null

  const mainCategories = Array.isArray(rootMenu?.menu) ? rootMenu.menu : []
  const auxCategories = Array.isArray(rootMenu?.menu_aux) ? rootMenu.menu_aux : []
  if (mainCategories.length === 0) return null

  const categoryById = new Map<string, any>()
  for (const category of [...mainCategories, ...auxCategories]) {
    const categoryId = String(category?.category_id || '').trim()
    if (categoryId) categoryById.set(categoryId, category)
  }

  const categories: NormalizedMenu['categories'] = mainCategories
    .map((category: any) => {
      const products = (Array.isArray(category?.itens) ? category.itens : [])
        .map((item: any) => {
          const extras: Array<{ name: string; price?: number; kind?: 'RECHEIO' | 'EXTRA' | 'GROUP'; groupKey?: string }> = []
          const customGroups: Array<{
            key: string; name: string; minRequired?: number; maxAllowed?: number | null;
            maxIncluded?: number | null; pricePerExtra?: number | null; order?: number
          }> = []

          const nextSteps = Array.isArray(item?.next_steps) ? item.next_steps : []
          for (const step of nextSteps) {
            const stepCategoryId = String(step?.category || '').trim()
            const stepCategory = categoryById.get(stepCategoryId)
            const stepOptions = Array.isArray(stepCategory?.itens) ? stepCategory.itens : []
            const stepTitle = String(stepCategory?.title || 'Opções').trim() || 'Opções'
            const stepMin = Math.max(0, Number(step?.min ?? 0) || 0)
            const stepMax = Number(step?.max ?? 0)
            const normalizedStepMax = Number.isFinite(stepMax) && stepMax > 0 ? Math.max(stepMin, stepMax) : null

            customGroups.push({
              key: stepCategoryId || `group-${customGroups.length + 1}`,
              name: stepTitle,
              minRequired: stepMin,
              maxAllowed: normalizedStepMax,
              maxIncluded: null,
              pricePerExtra: null,
              order: customGroups.length,
            })

            for (const option of stepOptions) {
              const optionName = String(option?.title || '').trim()
              if (!optionName) continue
              extras.push({
                name: optionName,
                price: normalizePrice(option?.price ?? option?.simple_price ?? option?.price_base),
                kind: 'GROUP',
                groupKey: stepCategoryId || stepTitle,
              })
            }
          }

          const hasBuildGroups = customGroups.length > 0
          const basePrice = normalizePrice(item?.price ?? item?.simple_price ?? item?.price_base)

          return {
            name: String(item?.title || '').trim(),
            description: item?.description ? String(item.description).trim() : undefined,
            price: basePrice,
            image: resolveProductImageFromRecord(item),
            isActive: item?.out !== true && item?.available !== false,
            isBuildYourOwn: hasBuildGroups,
            buildYourOwnBasePrice: hasBuildGroups ? basePrice : undefined,
            buildYourOwnMinRecheios: hasBuildGroups ? 0 : undefined,
            buildYourOwnCustomGroups: hasBuildGroups ? customGroups : [],
            variants: [],
            extras,
          }
        })
        .filter((p: any) => p.name)

      return {
        name: String(category?.title || '').trim() || 'Geral',
        products,
      }
    })
    .filter((c: any) => c.name && c.products.length > 0)

  return categories.length > 0 ? { categories } : null
}
