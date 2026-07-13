type Bucket = { count: number; resetAt: number }

const stores = new Map<string, Map<string, Bucket>>()

/** Retorna true se o limite foi excedido (deve bloquear a requisição). */
export function isRateLimited(
  storeId: string,
  key: string,
  maxAttempts: number,
  windowMs: number
): boolean {
  const now = Date.now()
  let store = stores.get(storeId)
  if (!store) {
    store = new Map()
    stores.set(storeId, store)
  }
  const current = store.get(key)
  if (!current || current.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs })
    return false
  }
  current.count += 1
  store.set(key, current)
  return current.count > maxAttempts
}
