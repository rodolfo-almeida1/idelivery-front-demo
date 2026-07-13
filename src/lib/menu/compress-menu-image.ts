/** Reduz imagens grandes antes do upload (evita timeout e payload enorme). */
export async function compressMenuImageForUpload(
  file: File,
  maxSide = 2000,
  quality = 0.82
): Promise<{ base64: string; mimeType: string }> {
  if (typeof document === 'undefined') {
    throw new Error('compressMenuImageForUpload só funciona no navegador.')
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(reader.error ?? new Error('Falha ao ler imagem.'))
    reader.readAsDataURL(file)
  })

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('Imagem inválida.'))
    el.src = dataUrl
  })

  let { width, height } = img
  const scale = Math.min(1, maxSide / Math.max(width, height))
  width = Math.max(1, Math.round(width * scale))
  height = Math.max(1, Math.round(height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas indisponível.')
  ctx.drawImage(img, 0, 0, width, height)

  const outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg'
  const outDataUrl =
    outMime === 'image/png'
      ? canvas.toDataURL('image/png')
      : canvas.toDataURL('image/jpeg', quality)

  const m = outDataUrl.match(/^data:([^;]*);base64,(.*)$/s)
  if (!m?.[2]) throw new Error('Falha ao codificar imagem.')
  return { base64: m[2], mimeType: (m[1] || outMime).trim() }
}
