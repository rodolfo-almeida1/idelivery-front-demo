/** Monta URL pública do cardápio com UTM e cupom opcionais. */
export function buildPublicMenuUrl(
  baseUrl: string,
  options?: { utmSource?: string | null; couponCode?: string | null }
): string {
  const trimmed = String(baseUrl || '').trim()
  if (!trimmed) return ''

  try {
    const url = new URL(trimmed)
    const source = String(options?.utmSource ?? '').trim()
    const coupon = String(options?.couponCode ?? '').trim()
    if (source) url.searchParams.set('utm_source', source)
    if (coupon) url.searchParams.set('coupon', coupon)
    return url.toString()
  } catch {
    return trimmed
  }
}

export const MENU_SHARE_PLATFORMS = [
  { id: 'Instagram', label: 'Instagram' },
  { id: 'Whatsapp', label: 'WhatsApp' },
  { id: 'Facebook', label: 'Facebook' },
] as const
