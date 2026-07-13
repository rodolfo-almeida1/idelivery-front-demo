import fs from 'fs'
import path from 'path'
import sharp from 'sharp'
import { URLS } from '@/lib/constants/domains'
import { getUploadDir } from '@/lib/uploads'

const SAFE = /^[a-zA-Z0-9._-]+$/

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

/** Logo salva pelo painel → `/api/uploads/{tenant}/tenant/arquivo`. */
export function resolveTenantLogoFilePath(logoUrl: string, tenantId: string): string | null {
  try {
    const pathname = pathnameOnly(logoUrl)
    const m = pathname.match(/^\/api\/uploads\/([^/]+)\/(tenant)\/([^/]+)$/)
    if (!m || m[1] !== tenantId || m[2] !== 'tenant' || !SAFE.test(m[3])) return null
    const base = getUploadDir()
    const resolved = path.resolve(path.join(base, tenantId, 'tenant', m[3]))
    if (!resolved.startsWith(path.resolve(base))) return null
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) return null
    return resolved
  } catch {
    return null
  }
}

async function loadTenantLogoBuffer(logoUrl: string, tenantId: string): Promise<Buffer | null> {
  const trimmed = logoUrl.trim()
  if (!trimmed) return null

  const disk = resolveTenantLogoFilePath(trimmed, tenantId)
  if (disk) {
    return fs.readFileSync(disk)
  }

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed)
      const appHostname = new URL(URLS.APP).hostname.toLowerCase()
      const h = parsed.hostname.toLowerCase()
      if (h === appHostname) {
        const inner = resolveTenantLogoFilePath(parsed.pathname, tenantId)
        if (inner) return fs.readFileSync(inner)
      }

      const res = await fetch(trimmed, {
        redirect: 'follow',
        cache: 'no-store',
        signal: AbortSignal.timeout(15_000),
      })
      if (!res.ok) return null
      const buf = Buffer.from(await res.arrayBuffer())
      if (buf.byteLength === 0 || buf.byteLength > 8 * 1024 * 1024) return null
      const ct = (res.headers.get('content-type') || '').toLowerCase()
      if (ct.includes('text/html')) return null
      return buf
    } catch {
      return null
    }
  }

  return null
}

/**
 * Cola a logo real da loja (arquivo já cadastrado) no criativo PNG gerado pela IA — canto inferior direito.
 * Se não houver logo ou falhar, devolve o buffer original.
 */
export async function compositeTenantLogoOnStudioPng(
  basePng: Buffer,
  params: { logoUrl: string | null | undefined; tenantId: string }
): Promise<{ buffer: Buffer; applied: boolean }> {
  const raw = params.logoUrl?.trim()
  if (!raw) return { buffer: basePng, applied: false }

  const logoBytes = await loadTenantLogoBuffer(raw, params.tenantId)
  if (!logoBytes?.length) return { buffer: basePng, applied: false }

  try {
    const meta = await sharp(basePng).metadata()
    const w = meta.width
    const h = meta.height
    if (!w || !h) return { buffer: basePng, applied: false }

    const maxSide = Math.max(48, Math.round(Math.min(w, h) * 0.2))
    const margin = Math.max(14, Math.round(Math.min(w, h) * 0.036))

    const logoLayer = await sharp(logoBytes)
      .resize({
        width: maxSide,
        height: maxSide,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .toColourspace('srgb')
      .png({ compressionLevel: 9 })
      .toBuffer()

    const lm = await sharp(logoLayer).metadata()
    const lw = lm.width || 0
    const lh = lm.height || 0
    if (!lw || !lh) return { buffer: basePng, applied: false }

    let left = w - lw - margin
    let top = h - lh - margin
    left = Math.max(margin, Math.min(left, w - lw - margin))
    top = Math.max(margin, Math.min(top, h - lh - margin))

    const out = await sharp(basePng)
      .ensureAlpha()
      .composite([{ input: logoLayer, left, top, blend: 'over' }])
      .png({ compressionLevel: 6 })
      .toBuffer()

    return { buffer: out, applied: true }
  } catch (e) {
    console.warn('[studio] Falha ao compor logo no criativo:', e)
    return { buffer: basePng, applied: false }
  }
}
