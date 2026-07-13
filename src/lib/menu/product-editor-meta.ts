/** Metadados do editor Brendi armazenados em Product.tags (sem migration). */

export type ProductHighlightLabel = '' | 'novidade' | 'recomendado'

export const PORTION_UNITS = ['ml', 'l', 'g', 'kg', 'un', 'cm'] as const
export type PortionUnit = (typeof PORTION_UNITS)[number]

export type ProductEditorMeta = {
  pdvCode: string
  portionSize: string
  portionUnit: PortionUnit
  servesUpTo: string
  galleryImages: string[]
  complementGroupIds: string[]
  highlightLabel: ProductHighlightLabel
}

const META_PREFIXES = [
  '__pdv__:',
  '__portion_size__:',
  '__portion_unit__:',
  '__serves__:',
  '__gallery__:',
  '__complement_lib__:',
] as const

function isMetaTag(tag: string): boolean {
  return META_PREFIXES.some((p) => tag.startsWith(p))
}

function readTagValue(tags: string[], prefix: string): string | null {
  const hit = tags.find((t) => t.startsWith(prefix))
  return hit ? hit.slice(prefix.length) : null
}

export function parseProductEditorMeta(
  tags: string[],
  isFeatured: boolean
): ProductEditorMeta {
  const highlightFromTags = (): ProductHighlightLabel => {
    if (tags.includes('Novo')) return 'novidade'
    if (isFeatured) return 'recomendado'
    return ''
  }

  const unitRaw = readTagValue(tags, '__portion_unit__:')
  const portionUnit = PORTION_UNITS.includes(unitRaw as PortionUnit)
    ? (unitRaw as PortionUnit)
    : 'un'

  return {
    pdvCode: readTagValue(tags, '__pdv__:') ?? '',
    portionSize: readTagValue(tags, '__portion_size__:') ?? '',
    portionUnit,
    servesUpTo: readTagValue(tags, '__serves__:') ?? '',
    galleryImages: tags
      .filter((t) => t.startsWith('__gallery__:'))
      .map((t) => t.slice('__gallery__:'.length))
      .filter(Boolean),
    complementGroupIds: tags
      .filter((t) => t.startsWith('__complement_lib__:'))
      .map((t) => t.slice('__complement_lib__:'.length))
      .filter(Boolean),
    highlightLabel: highlightFromTags(),
  }
}

export function stripProductEditorMetaTags(tags: string[]): string[] {
  return tags.filter((t) => !isMetaTag(t) && t !== 'Novo')
}

export function formatPortionLabel(portionSize: string, portionUnit: PortionUnit): string | null {
  const size = portionSize.trim()
  if (!size) return null
  const unitLabel =
    portionUnit === 'un' ? 'un' : portionUnit === 'l' ? 'L' : portionUnit
  return `${size} ${unitLabel}`
}

/** Campos públicos derivados de tags internas (cardápio do cliente). */
export function mapProductPublicFields(product: {
  tags?: string[] | null
  isFeatured?: boolean | null
  image?: string | null
}) {
  const rawTags = Array.isArray(product.tags) ? product.tags : []
  const meta = parseProductEditorMeta(rawTags, Boolean(product.isFeatured))
  const mainImage = product.image?.trim() || null
  const galleryImages = meta.galleryImages.filter((url) => url && url !== mainImage)

  return {
    tags: stripProductEditorMetaTags(rawTags).filter((t) => t !== '__out_of_stock__'),
    galleryImages,
    servesUpTo: meta.servesUpTo.trim() || null,
    portionLabel: formatPortionLabel(meta.portionSize, meta.portionUnit),
  }
}

export function buildProductTagsWithMeta(
  userTags: string[],
  meta: ProductEditorMeta
): { tags: string[]; isFeatured: boolean } {
  const base = stripProductEditorMetaTags(userTags)
  const out = [...base]

  if (meta.highlightLabel === 'novidade') {
    out.push('Novo')
  }

  const pdv = meta.pdvCode.trim()
  if (pdv) out.push(`__pdv__:${pdv}`)

  const portion = meta.portionSize.trim()
  if (portion) out.push(`__portion_size__:${portion}`)

  if (meta.portionUnit) out.push(`__portion_unit__:${meta.portionUnit}`)

  const serves = meta.servesUpTo.trim()
  if (serves) out.push(`__serves__:${serves}`)

  for (const url of meta.galleryImages) {
    const u = url.trim()
    if (u) out.push(`__gallery__:${u}`)
  }

  for (const id of meta.complementGroupIds) {
    if (id) out.push(`__complement_lib__:${id}`)
  }

  return {
    tags: out,
    isFeatured: meta.highlightLabel === 'recomendado',
  }
}
