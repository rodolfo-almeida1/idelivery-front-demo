/** Agrupa saques de lojista por tenant; dentro de cada grupo, mais recente primeiro. */
export function groupWithdrawalsByTenant<
  T extends {
    id: string
    tenantId: string
    requestedAt: Date
    tenant: { name: string }
  },
>(list: T[]): { tenantId: string; tenantName: string; items: T[] }[] {
  const map = new Map<string, T[]>()
  for (const w of list) {
    const arr = map.get(w.tenantId) ?? []
    arr.push(w)
    map.set(w.tenantId, arr)
  }
  for (const items of map.values()) {
    items.sort((a, b) => b.requestedAt.getTime() - a.requestedAt.getTime())
  }
  const groups = [...map.entries()].map(([tenantId, items]) => ({
    tenantId,
    tenantName: items[0]!.tenant.name,
    items,
    lastActivity: items[0]!.requestedAt,
  }))
  groups.sort((a, b) => b.lastActivity.getTime() - a.lastActivity.getTime())
  return groups.map(({ lastActivity: _l, ...g }) => g)
}

/** Agrupa saques de afiliado por utilizador; dentro de cada grupo, mais recente primeiro. */
export function groupAffiliatePayoutsByUser<
  T extends {
    id: string
    affiliateUserId: string
    requestedAt: Date
    user: { name: string; email: string }
  },
>(list: T[]): { userId: string; name: string; email: string; items: T[] }[] {
  const map = new Map<string, T[]>()
  for (const p of list) {
    const arr = map.get(p.affiliateUserId) ?? []
    arr.push(p)
    map.set(p.affiliateUserId, arr)
  }
  for (const items of map.values()) {
    items.sort((a, b) => b.requestedAt.getTime() - a.requestedAt.getTime())
  }
  const groups = [...map.entries()].map(([userId, items]) => ({
    userId,
    name: items[0]!.user.name,
    email: items[0]!.user.email,
    items,
    lastActivity: items[0]!.requestedAt,
  }))
  groups.sort((a, b) => b.lastActivity.getTime() - a.lastActivity.getTime())
  return groups.map(({ lastActivity: _l, ...g }) => g)
}
