import { createHash } from 'crypto'

/** Fingerprint leve para SSE detectar mudanças no salão. */
export function buildSalaoSnapshotVersion(payload: unknown): string {
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0, 20)
}
