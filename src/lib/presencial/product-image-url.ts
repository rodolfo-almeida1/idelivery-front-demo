/** URL absoluta para imagens de produto (WebView/Capacitor e Next Image). */
export function resolveProductImageUrl(src: string | null | undefined): string | null {
  const raw = src?.trim()
  if (!raw) return null
  if (raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('data:')) {
    return raw
  }
  if (raw.startsWith('/') && typeof window !== 'undefined') {
    return `${window.location.origin}${raw}`
  }
  return raw
}
