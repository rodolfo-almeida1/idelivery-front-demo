import { getRedis } from '@/lib/redis/client'

const INBOUND_DEDUP_REDIS_P = 'idem:wa-in:p:'
const INBOUND_DEDUP_REDIS_D = 'idem:wa-in:d:'

const inboundProcessedMap = new Map<string, number>()
const inboundProcessingMap = new Map<string, number>()

function ttlSeconds(ttlMs: number): number {
  return Math.max(1, Math.ceil(ttlMs / 1000))
}

function cleanupMemoryMaps(now = Date.now()) {
  for (const [k, exp] of inboundProcessedMap.entries()) {
    if (exp <= now) inboundProcessedMap.delete(k)
  }
  for (const [k, exp] of inboundProcessingMap.entries()) {
    if (exp <= now) inboundProcessingMap.delete(k)
  }
}

/** Chamado no início do POST do webhook (limpa entradas expiradas no modo memória). */
export function cleanupInboundDedupMaps(): void {
  cleanupMemoryMaps()
}

export type InboundDedupeAcquireResult = 'acquired' | 'processed' | 'inflight'

/**
 * Tenta reservar o processamento deste inbound (tenant + contato + id do provedor).
 * Com Redis: atômico entre N instâncias Next/PM2. Sem Redis: mesmo comportamento anterior (Map em processo).
 */
export async function tryAcquireInboundDedupe(
  dedupeKey: string | null,
  ttlMs: number
): Promise<InboundDedupeAcquireResult> {
  if (!dedupeKey) return 'acquired'

  const redis = getRedis()
  const ttl = ttlSeconds(ttlMs)

  if (redis) {
    try {
      const doneKey = `${INBOUND_DEDUP_REDIS_D}${dedupeKey}`
      if ((await redis.exists(doneKey)) === 1) return 'processed'

      const procKey = `${INBOUND_DEDUP_REDIS_P}${dedupeKey}`
      const ok = await redis.set(procKey, '1', 'EX', ttl, 'NX')
      if (ok !== 'OK') return 'inflight'
      return 'acquired'
    } catch {
      /* fallback memória */
    }
  }

  cleanupMemoryMaps()
  if (inboundProcessedMap.has(dedupeKey)) return 'processed'
  if (inboundProcessingMap.has(dedupeKey)) return 'inflight'
  inboundProcessingMap.set(dedupeKey, Date.now() + ttlMs)
  return 'acquired'
}

/** Libera apenas a reserva “em voo” (ex.: lock de conversa ocupado — permite novo retry). */
export async function releaseInboundDedupeProcessing(dedupeKey: string | null): Promise<void> {
  if (!dedupeKey) return
  const redis = getRedis()
  if (redis) {
    try {
      await redis.del(`${INBOUND_DEDUP_REDIS_P}${dedupeKey}`)
    } catch {
      inboundProcessingMap.delete(dedupeKey)
    }
    return
  }
  inboundProcessingMap.delete(dedupeKey)
}

/** Marca como concluído (não reprocessar até expirar o TTL). */
export async function markInboundDedupeProcessed(dedupeKey: string | null, ttlMs: number): Promise<void> {
  if (!dedupeKey) return
  const redis = getRedis()
  const ttl = ttlSeconds(ttlMs)
  if (redis) {
    try {
      const procKey = `${INBOUND_DEDUP_REDIS_P}${dedupeKey}`
      const doneKey = `${INBOUND_DEDUP_REDIS_D}${dedupeKey}`
      const pipe = redis.pipeline()
      pipe.del(procKey)
      pipe.set(doneKey, '1', 'EX', ttl)
      await pipe.exec()
    } catch {
      inboundProcessingMap.delete(dedupeKey)
      inboundProcessedMap.set(dedupeKey, Date.now() + ttlMs)
    }
    return
  }
  inboundProcessingMap.delete(dedupeKey)
  inboundProcessedMap.set(dedupeKey, Date.now() + ttlMs)
}
