/** Envio de cupom para o app RawBT (Android) via Intent URL (mais compatível). */
export function openRawBT(content: string): boolean {
  if (typeof window === 'undefined') return false
  const text = String(content || '').trim()
  if (!text) return false

  const base64FromUtf8 = (input: string): string => {
    // Base64 a partir de bytes UTF-8 (sem `unescape`, que é legado).
    const bytes = new TextEncoder().encode(input)
    let binary = ''
    const chunkSize = 0x8000
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
    }
    return btoa(binary)
  }

  try {
    // Docs do RawBT: usar Intent (action VIEW) com scheme=rawbt.
    // O app converte UTF-8 para a codificacao aceita pela impressora.
    const encodedText = encodeURIComponent(text)
    window.location.href = `intent:${encodedText}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;`
    return true
  } catch {
    // Fallback (caso um navegador bloqueie/ignore o intent URL).
    try {
      const b64 = base64FromUtf8(text)
      window.location.href = `rawbt:data:text/plain;base64,${b64}`
      return true
    } catch {
      // Último fallback: deep link antigo (pode exigir que o texto seja tratado como bytes).
      try {
        const b64 = base64FromUtf8(text)
        window.location.href = `rawbt:base64,${b64}`
        return true
      } catch {
        return false
      }
    }
  }
}

export function isMobileUserAgent(): boolean {
  if (typeof navigator === 'undefined') return false
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')
}

export function prefersRawBtClientPrint(printChannel?: string | null): boolean {
  return printChannel === 'mobile' || isMobileUserAgent()
}
