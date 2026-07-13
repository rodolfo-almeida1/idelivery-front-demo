import fs from 'fs'
import path from 'path'
import { getUploadDir } from '@/lib/uploads'
import {
  STUDIO_MAX_REFERENCE_IMAGES_VISION,
  STUDIO_MAX_REFERENCE_PHOTOS,
} from '@/lib/studio/constants'

const SAFE_SEGMENT = /^[a-zA-Z0-9._-]+$/

function pathnameOnly(u: string): string {
  const t = u.trim()
  if (!t) return ''
  if (t.startsWith('http://') || t.startsWith('https://')) {
    try {
      return new URL(t).pathname
    } catch {
      return ''
    }
  }
  return t.startsWith('/') ? t : `/${t}`
}

/** Só aceita uploads do próprio tenant na pasta studio (servidos em /api/uploads/...). */
export function resolveStudioReferenceFilePath(
  urlOrPath: string,
  expectedTenantId: string
): string | null {
  try {
    const pathname = pathnameOnly(urlOrPath)
    const m = pathname.match(/^\/api\/uploads\/([^/]+)\/(studio)\/([^/]+)$/)
    if (!m || m[1] !== expectedTenantId || m[2] !== 'studio') return null
    const filename = m[3]
    if (!SAFE_SEGMENT.test(filename) || !SAFE_SEGMENT.test(expectedTenantId)) return null
    const base = getUploadDir()
    const resolved = path.resolve(path.join(base, expectedTenantId, 'studio', filename))
    if (!resolved.startsWith(path.resolve(base))) return null
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) return null
    return resolved
  } catch {
    return null
  }
}

/** Ordem: arte base primeiro (se modo ativo); depois até 4 fotos; sem duplicar URL (máx. 5 no total). */
export function normalizeStudioReferenceInputs(params: {
  tenantId: string
  useReferenceArt: boolean
  referenceArtUrl: string | null | undefined
  referencePhotoUrls: unknown
}): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const push = (raw: string) => {
    const u = raw.trim()
    if (!u || seen.has(u)) return false
    if (!resolveStudioReferenceFilePath(u, params.tenantId)) return false
    seen.add(u)
    out.push(u)
    return true
  }

  if (params.useReferenceArt && typeof params.referenceArtUrl === 'string') {
    push(params.referenceArtUrl.trim())
  }

  const photos = Array.isArray(params.referencePhotoUrls) ? params.referencePhotoUrls : []
  let photoAdds = 0
  for (const item of photos) {
    if (photoAdds >= STUDIO_MAX_REFERENCE_PHOTOS) break
    if (out.length >= STUDIO_MAX_REFERENCE_IMAGES_VISION) break
    if (typeof item !== 'string') continue
    if (push(item.trim())) photoAdds++
  }

  return out
}

/** Converte arquivo local em parte `image_url` data-URL para Chat Completions (visão). */
export function studioFileToVisionImagePart(
  absPath: string
): { type: 'image_url'; image_url: { url: string; detail: 'low' } } | null {
  const buf = fs.readFileSync(absPath)
  const max = 10 * 1024 * 1024
  if (buf.length > max) return null
  const ext = path.extname(absPath).toLowerCase()
  const mime =
    ext === '.png'
      ? 'image/png'
      : ext === '.webp'
        ? 'image/webp'
        : ext === '.gif'
          ? 'image/gif'
          : ext === '.jpg' || ext === '.jpeg'
            ? 'image/jpeg'
            : 'image/jpeg'
  const b64 = buf.toString('base64')
  return {
    type: 'image_url',
    image_url: {
      url: `data:${mime};base64,${b64}`,
      detail: 'low',
    },
  }
}
