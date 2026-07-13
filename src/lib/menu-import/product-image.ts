/**
 * Resolve URLs de foto de produto vindas de APIs/plataformas diferentes
 * (Anota, iFood, InstaDelivery, JSON genérico, CSV, etc.).
 */

const PRODUCT_IMAGE_KEYS = [
  'image',
  'imageUrl',
  'image_url',
  'img',
  'imgUrl',
  'img_url',
  'photo',
  'photoUrl',
  'photo_url',
  'picture',
  'thumbnail',
  'thumb',
  'thumbUrl',
  'thumb_url',
  'logoUrl',
  'logo_url',
  'logo',
  'cover',
  'coverImage',
  'cover_image',
  'media',
  'mediaUrl',
  'media_url',
  'urlImage',
  'url_image',
  'foto',
  'imagem',
] as const

const IFOOD_CDN_KEYS = new Set(['logoUrl', 'logo_url', 'logo'])

export function normalizeMenuImageUrl(raw: unknown): string | undefined {
  const value = String(raw ?? '').trim()
  if (!value) return undefined
  if (value.startsWith('data:image/')) return value
  if (value.startsWith('//')) return `https:${value}`
  if (/^https?:\/\//i.test(value)) return value
  return undefined
}

/** Caminho relativo do catálogo iFood → URL pública no CDN. */
export function resolveIfoodCdnImageUrl(raw: unknown): string | undefined {
  const value = String(raw ?? '').trim()
  if (!value) return undefined
  const absolute = normalizeMenuImageUrl(value)
  if (absolute) return absolute
  return `https://static.ifood-static.com.br/image/upload/t_low/pratos/${value.replace(/^\//, '')}`
}

function firstUrlFromUnknown(value: unknown): string | undefined {
  if (value == null) return undefined
  if (typeof value === 'string' || typeof value === 'number') {
    return normalizeMenuImageUrl(value)
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>
    return (
      normalizeMenuImageUrl(obj.url) ||
      normalizeMenuImageUrl(obj.src) ||
      normalizeMenuImageUrl(obj.href) ||
      normalizeMenuImageUrl(obj.path)
    )
  }
  return undefined
}

/**
 * Extrai a melhor URL de imagem de um item de cardápio (objeto de qualquer plataforma).
 */
export function resolveProductImageFromRecord(record: unknown): string | undefined {
  if (!record || typeof record !== 'object') return undefined
  const item = record as Record<string, unknown>

  for (const key of PRODUCT_IMAGE_KEYS) {
    const raw = item[key]
    if (raw == null || raw === '') continue
    if (IFOOD_CDN_KEYS.has(key)) {
      const ifoodUrl = resolveIfoodCdnImageUrl(raw)
      if (ifoodUrl) return ifoodUrl
      continue
    }
    const url = firstUrlFromUnknown(raw)
    if (url) return url
  }

  const imageField = item.image
  if (imageField && typeof imageField === 'object') {
    const nested = firstUrlFromUnknown(imageField)
    if (nested) return nested
  }

  const photoField = item.photo
  if (photoField && typeof photoField === 'object') {
    const nested = firstUrlFromUnknown(photoField)
    if (nested) return nested
  }

  if (Array.isArray(item.images) && item.images.length > 0) {
    for (const entry of item.images) {
      const url = firstUrlFromUnknown(entry)
      if (url) return url
    }
  }

  if (Array.isArray(item.photos) && item.photos.length > 0) {
    for (const entry of item.photos) {
      const url = firstUrlFromUnknown(entry)
      if (url) return url
    }
  }

  if (Array.isArray(item.media) && item.media.length > 0) {
    for (const entry of item.media) {
      const url = firstUrlFromUnknown(entry)
      if (url) return url
    }
  }

  return undefined
}
