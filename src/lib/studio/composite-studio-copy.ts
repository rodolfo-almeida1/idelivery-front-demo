import sharp from 'sharp'

function escapeXml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function normalizeSpaces(s: string): string {
  return s.replace(/\s+/g, ' ').trim()
}

function parseOfferCopy(raw: string): { from: string; to: string } | null {
  const t = normalizeSpaces(raw).toLowerCase()
  const m = t.match(
    /(?:de\s*)?(?:r\$?\s*)?(\d{1,3}(?:[.,]\d{2})?)\s*(?:por|->|→)\s*(?:r\$?\s*)?(\d{1,3}(?:[.,]\d{2})?)/
  )
  if (!m) return null
  const from = m[1].replace('.', ',')
  const to = m[2].replace('.', ',')
  return { from, to }
}

function buildOfferOverlaySvg(params: { width: number; text: string; from: string; to: string }): Buffer {
  const pad = Math.max(16, Math.round(params.width * 0.022))
  const title = escapeXml(normalizeSpaces(params.text).slice(0, 56) || 'PROMOÇÃO')
  const from = escapeXml(params.from)
  const to = escapeXml(params.to)
  const w = params.width

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="300">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b5cff"/>
      <stop offset="100%" stop-color="#1d4ed8"/>
    </linearGradient>
  </defs>
  <rect x="${pad}" y="${pad}" width="${w - pad * 2}" height="220" rx="26" fill="url(#bg)" fill-opacity="0.93"/>
  <text x="${pad + 28}" y="${pad + 56}" fill="#dbeafe" font-size="34" font-family="Arial, Helvetica, sans-serif" font-weight="700">${title}</text>
  <text x="${pad + 28}" y="${pad + 112}" fill="#bfdbfe" font-size="34" font-family="Arial, Helvetica, sans-serif" font-weight="700">de R$ ${from}</text>
  <text x="${pad + 28}" y="${pad + 188}" fill="#ffffff" font-size="64" font-family="Arial, Helvetica, sans-serif" font-weight="900">por R$ ${to}</text>
</svg>`
  return Buffer.from(svg)
}

/** Aplica texto/copy em PT-BR por cima do criativo para evitar variações incorretas de IA. */
export async function compositeStudioCopyOnPng(
  basePng: Buffer,
  params: { artText: string | null | undefined }
): Promise<{ buffer: Buffer; applied: boolean; mode: 'none' | 'offer' | 'plain' }> {
  const art = normalizeSpaces(String(params.artText || ''))
  if (!art) return { buffer: basePng, applied: false, mode: 'none' }

  const meta = await sharp(basePng).metadata()
  const w = meta.width || 0
  const h = meta.height || 0
  if (!w || !h) return { buffer: basePng, applied: false, mode: 'none' }

  const offer = parseOfferCopy(art)
  if (offer) {
    const overlay = buildOfferOverlaySvg({
      width: w,
      text: 'PROMOÇÃO',
      from: offer.from,
      to: offer.to,
    })
    const out = await sharp(basePng)
      .ensureAlpha()
      .composite([{ input: overlay, left: 0, top: 0, blend: 'over' }])
      .png({ compressionLevel: 6 })
      .toBuffer()
    return { buffer: out, applied: true, mode: 'offer' }
  }

  const pad = Math.max(16, Math.round(w * 0.022))
  const safe = escapeXml(art.slice(0, 72))
  const fontSize = Math.max(26, Math.round(w * 0.038))
  const plainSvg = Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="170">
  <rect x="${pad}" y="${pad}" width="${w - pad * 2}" height="${170 - pad * 2}" rx="20" fill="#0f172a" fill-opacity="0.86"/>
  <text x="${pad + 24}" y="${pad + 62}" fill="#f8fafc" font-size="${fontSize}" font-family="Arial, Helvetica, sans-serif" font-weight="800">${safe}</text>
</svg>`)

  const out = await sharp(basePng)
    .ensureAlpha()
    .composite([{ input: plainSvg, left: 0, top: 0, blend: 'over' }])
    .png({ compressionLevel: 6 })
    .toBuffer()

  return { buffer: out, applied: true, mode: 'plain' }
}
