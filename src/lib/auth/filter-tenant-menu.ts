import {
  canAccessPath,
  requiredScopeForPath,
  type TenantScope,
} from '@/lib/auth/tenant-permissions'

type MenuLike = {
  label: string
  href?: string
  children?: MenuLike[]
  comingSoon?: boolean
}

export function filterMenuByScopes<T extends MenuLike>(items: T[], scopes: TenantScope[] | 'all'): T[] {
  if (scopes === 'all') return items

  const out: T[] = []
  for (const item of items) {
    if (item.children?.length) {
      const children = filterMenuByScopes(item.children, scopes)
      if (children.length === 0) continue
      out.push({ ...item, children })
      continue
    }
    if (!item.href) {
      out.push(item)
      continue
    }
    const scope = requiredScopeForPath(item.href)
    if (!scope || scopes.includes(scope)) {
      out.push(item)
    }
  }
  return out
}
