import type { NormalizedMenu } from './types'
import { normalizeMenuImageUrl, resolveProductImageFromRecord } from './product-image'

function normalizePrice(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, value)
  if (typeof value === 'string') {
    const cleaned = value.replace(/[^\d,.-]/g, '').replace(',', '.')
    const parsed = Number(cleaned)
    if (Number.isFinite(parsed)) return Math.max(0, parsed)
  }
  return 0
}

function resolveProductImage(product: unknown, presetImage?: unknown): string | undefined {
  return (
    resolveProductImageFromRecord(product) ||
    normalizeMenuImageUrl(presetImage) ||
    undefined
  )
}

/** Sanitiza cardápio normalizado e garante URLs de imagem em qualquer fonte. */
export function cleanMenu(data: NormalizedMenu): NormalizedMenu {
  const categories: NormalizedMenu['categories'] = (data.categories || [])
    .map((category) => ({
      name: String(category?.name || 'Geral').trim() || 'Geral',
      description: category?.description ? String(category.description).trim() : undefined,
      products: (category?.products || [])
        .map((product) => ({
          name: String(product?.name || '').trim(),
          description: product?.description ? String(product.description).trim() : undefined,
          price: normalizePrice(product?.price),
          image: resolveProductImage(product, product?.image),
          isActive: product?.isActive !== false,
          isBuildYourOwn: product?.isBuildYourOwn === true,
          buildYourOwnRecheiosLabel: product?.buildYourOwnRecheiosLabel
            ? String(product.buildYourOwnRecheiosLabel).trim()
            : undefined,
          buildYourOwnBasePrice:
            product?.buildYourOwnBasePrice != null ? normalizePrice(product.buildYourOwnBasePrice) : undefined,
          buildYourOwnMinRecheios:
            product?.buildYourOwnMinRecheios != null
              ? Math.max(0, Number(product.buildYourOwnMinRecheios) || 0)
              : undefined,
          buildYourOwnMaxRecheiosIncluded:
            product?.buildYourOwnMaxRecheiosIncluded != null
              ? Math.max(0, Number(product.buildYourOwnMaxRecheiosIncluded) || 0)
              : undefined,
          buildYourOwnPricePerExtraRecheio:
            product?.buildYourOwnPricePerExtraRecheio != null
              ? normalizePrice(product.buildYourOwnPricePerExtraRecheio)
              : undefined,
          buildYourOwnMaxExtrasIncluded:
            product?.buildYourOwnMaxExtrasIncluded != null
              ? Math.max(0, Number(product.buildYourOwnMaxExtrasIncluded) || 0)
              : undefined,
          buildYourOwnPricePerExtraAdicional:
            product?.buildYourOwnPricePerExtraAdicional != null
              ? normalizePrice(product.buildYourOwnPricePerExtraAdicional)
              : undefined,
          buildYourOwnCustomGroups: Array.isArray(product?.buildYourOwnCustomGroups)
            ? product.buildYourOwnCustomGroups
                .map((group: any, index: number) => ({
                  key: String(group?.key || '').trim(),
                  name: String(group?.name || `Grupo ${index + 1}`).trim(),
                  minRequired: group?.minRequired != null ? Math.max(0, Number(group.minRequired) || 0) : 0,
                  maxAllowed: group?.maxAllowed != null ? Math.max(0, Number(group.maxAllowed) || 0) : null,
                  maxIncluded: group?.maxIncluded != null ? Math.max(0, Number(group.maxIncluded) || 0) : null,
                  pricePerExtra: group?.pricePerExtra != null ? normalizePrice(group.pricePerExtra) : null,
                  order: group?.order != null ? Number(group.order) || index : index,
                }))
                .filter((group: any) => group.key && group.name)
            : [],
          variants: Array.isArray(product?.variants)
            ? product.variants
                .map((variant) => ({
                  name: String(variant?.name || '').trim(),
                  price: normalizePrice(variant?.price),
                  group: variant?.group ? String(variant.group).trim() : undefined,
                }))
                .filter((variant) => variant.name)
            : [],
          extras: Array.isArray(product?.extras)
            ? product.extras
                .map((extra) => {
                  const kind: 'RECHEIO' | 'EXTRA' | 'GROUP' =
                    extra?.kind === 'RECHEIO' || extra?.kind === 'GROUP' ? extra.kind : 'EXTRA'
                  return {
                    name: String(extra?.name || '').trim(),
                    price: normalizePrice(extra?.price),
                    kind,
                    groupKey: extra?.groupKey ? String(extra.groupKey).trim() : undefined,
                  }
                })
                .filter((extra) => extra.name)
            : [],
        }))
        .filter((product) => product.name),
    }))
    .filter((category) => category.products.length > 0)

  return { categories }
}
