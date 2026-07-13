import path from 'path'
import fs from 'fs'

const LOCAL_DEFAULT = path.join(process.cwd(), 'public', 'uploads')

function resolveUploadBase(): string {
  const configured = process.env.UPLOAD_DIR?.trim()
  if (!configured) return LOCAL_DEFAULT

  if (process.env.NODE_ENV === 'development') {
    try {
      fs.mkdirSync(configured, { recursive: true })
      fs.accessSync(configured, fs.constants.W_OK)
      return configured
    } catch {
      console.warn(
        `[uploads] UPLOAD_DIR não gravável em dev (${configured}); usando ${LOCAL_DEFAULT}`
      )
      return LOCAL_DEFAULT
    }
  }

  return configured
}

/**
 * Diretório base para uploads. Em produção use UPLOAD_DIR (ex: /var/www/vixe-entrega/uploads).
 * Em dev local, se UPLOAD_DIR apontar para a VPS ou não for gravável, usa public/uploads.
 */
const BASE = resolveUploadBase()

const ALLOWED_TYPES = ['tenant', 'product', 'category', 'driver-proof', 'onboarding-assistant', 'studio']
const MAX_SIZE = 12 * 1024 * 1024 // 12MB

export function getUploadDir(): string {
  return BASE
}

export function getPathFor(tenantId: string, type: string, filename: string): string {
  if (!ALLOWED_TYPES.includes(type)) throw new Error('Tipo de upload inválido')
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120)
  return path.join(getUploadDir(), tenantId, type, safe)
}

export function getUrlFor(tenantId: string, type: string, filename: string): string {
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120)
  return `/api/uploads/${tenantId}/${type}/${safe}`
}

export function ensureDir(filePath: string): void {
  const dir = path.dirname(filePath)
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
}

export function getMaxSize(): number {
  return MAX_SIZE
}

export function resolveUploadMime(file: { type: string; name: string }): string | null {
  const allowed = getAllowedMimes()
  if (file.type && allowed.includes(file.type)) return file.type

  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  const byExt: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    jfif: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    heic: 'image/heic',
    heif: 'image/heif',
  }
  const mime = byExt[ext]
  return mime && allowed.includes(mime) ? mime : null
}

export function getAllowedMimes(): string[] {
  return [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/heic',
    'image/heif',
    'application/pdf',
    'text/plain',
    'text/csv',
    'application/json',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ]
}
