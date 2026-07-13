import { URLS } from '@/lib/constants/domains'

/** URL pública do cardápio QR da mesa (domínio menu). */
export function buildMesaQrUrl(tenantSlug: string, mesaId: string): string {
  const slug = tenantSlug.trim()
  const id = mesaId.trim()
  return `${URLS.MENU}/${encodeURIComponent(slug)}/mesa/${encodeURIComponent(id)}`
}

export function buildMesaQrImageUrl(mesaUrl: string, size = 240): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=16&data=${encodeURIComponent(mesaUrl)}`
}
