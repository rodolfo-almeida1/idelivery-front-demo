import path from 'path'
import fs from 'fs'
import { getUploadDir, ensureDir, getPathFor, getUrlFor } from '@/lib/uploads'

export type TrialIntakeFileKind = 'logo' | 'menu'

const SESSION_RE = /^[a-zA-Z0-9_-]{8,64}$/
const KINDS: TrialIntakeFileKind[] = ['logo', 'menu']

export function isValidTrialIntakeSessionId(sessionId: string): boolean {
  return SESSION_RE.test(sessionId)
}

export function getTrialIntakePath(sessionId: string, kind: TrialIntakeFileKind, filename: string): string {
  if (!isValidTrialIntakeSessionId(sessionId)) throw new Error('Sessão de upload inválida.')
  if (!KINDS.includes(kind)) throw new Error('Tipo de arquivo inválido.')
  const base = getUploadDir()
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120)
  return path.join(base, '_trial-intake', sessionId, kind, safe)
}

export function getTrialIntakePublicUrl(sessionId: string, kind: TrialIntakeFileKind, filename: string): string {
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120)
  return `/api/trial-intake/${encodeURIComponent(sessionId)}/${kind}/${encodeURIComponent(safe)}`
}

/** Copia arquivo do staging trial-intake para pasta definitiva do tenant. */
export function promoteTrialIntakeFileToTenant(input: {
  tenantId: string
  sessionId: string
  kind: TrialIntakeFileKind
  filename: string
  targetType?: 'tenant' | 'onboarding-assistant'
}): string | null {
  const { tenantId, sessionId, kind, filename } = input
  const targetType = input.targetType ?? (kind === 'logo' ? 'tenant' : 'onboarding-assistant')
  const src = getTrialIntakePath(sessionId, kind, filename)
  if (!fs.existsSync(src) || !fs.statSync(src).isFile()) return null

  const ext = path.extname(filename) || '.jpg'
  const destName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`
  const destPath = getPathFor(tenantId, targetType, destName)
  ensureDir(destPath)
  fs.copyFileSync(src, destPath)
  try {
    fs.unlinkSync(src)
  } catch {
    /* staging opcional */
  }
  return getUrlFor(tenantId, targetType, destName)
}
