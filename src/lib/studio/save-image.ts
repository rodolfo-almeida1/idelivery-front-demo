import path from 'path'
import fs from 'fs'
import { ensureDir, getPathFor, getUrlFor } from '@/lib/uploads'

export function saveStudioImagePng(
  tenantId: string,
  buffer: Buffer
): { url: string; filename: string; absolutePath: string } {
  const filename = `studio-${Date.now()}-${Math.random().toString(36).slice(2, 10)}.png`
  const filePath = getPathFor(tenantId, 'studio', filename)
  ensureDir(filePath)
  const dir = path.dirname(filePath)
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
  fs.writeFileSync(filePath, buffer)
  return { filename, url: getUrlFor(tenantId, 'studio', filename), absolutePath: filePath }
}
