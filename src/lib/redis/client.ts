import Redis from 'ioredis'

let singleton: Redis | null | undefined
let errorLogged = false

/**
 * Cliente Redis opcional (`REDIS_URL`).
 * Usado para dedupe de webhook WhatsApp e sequência de conversa entre workers/instâncias.
 * Sem `REDIS_URL`, retorna `null` e os módulos caem em memória local (ok para um único processo).
 */
export function getRedis(): Redis | null {
  if (singleton !== undefined) return singleton
  const url = process.env.REDIS_URL?.trim()
  if (!url) {
    singleton = null
    return null
  }
  const r = new Redis(url, {
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    lazyConnect: false,
    retryStrategy(times) {
      return Math.min(times * 200, 3000)
    },
  })
  r.on('error', (e) => {
    if (!errorLogged) {
      console.warn('[redis]', e.message)
      errorLogged = true
    }
  })
  singleton = r
  return singleton
}

export function isRedisConfigured(): boolean {
  return Boolean(process.env.REDIS_URL?.trim())
}
