import { headers } from 'next/headers'
import { isMenuHost } from '@/lib/constants/domains'

/**
 * Resolve o tenant a partir da URL
 * Suporta:
 * - Padrão: menu.idelivery.app/{slug}
 * - Slug na URL: idelivery.app/{slug}
 * - Subdomínio legado (compatibilidade): {subdomain}.idelivery.app
 */
export async function resolveTenantFromRequest(): Promise<{ identifier: string; isSubdomain: boolean } | null> {
  const headersList = await headers()
  const host = headersList.get('x-host') || headersList.get('host') || ''
  // Tenta pegar pathname de várias fontes
  const pathname = headersList.get('x-pathname') || headersList.get('x-invoke-path') || headersList.get('x-url')?.split('?')[0] || ''

  // Padrão: menu.idelivery.app/{slug} (aceita também punycode xn--menu-z76a)
  if (isMenuHost(host) || host.startsWith('menu.')) {
    const slugMatch = pathname.match(/^\/([^\/]+)/)
    if (slugMatch && slugMatch[1]) {
      const slug = slugMatch[1]
      // Ignora rotas conhecidas que não são slugs
      const knownRoutes = ['api', 'admin', 'login', 'register', 'auth', '_next', 'dashboard', 'products', 'categories', 'orders', 'tenant-dashboard', 'checkout', 'settings', 'indique', 'fiscal']
      if (!knownRoutes.includes(slug)) {
        return { identifier: slug, isSubdomain: false }
      }
    }
  }

  // Verifica se é um subdomínio legado de idelivery.app (compatibilidade)
  const hostParts = host.split('.')
  const baseDomain = process.env.NEXT_PUBLIC_BASE_DOMAIN || 'idelivery.app'
  const isIDeliveryDomain = host.includes(baseDomain)
  
  if (isIDeliveryDomain && hostParts.length > 2) {
    // É um subdomínio legado: {subdomain}.idelivery.app
    const subdomain = hostParts[0]
    const reservedSubdomains = ['www', 'admin', 'api', 'app', 'menu', 'painel']
    
    if (subdomain && !reservedSubdomains.includes(subdomain.toLowerCase())) {
      return { identifier: subdomain, isSubdomain: true }
    }
  }

  // Tenta resolver por slug na URL (domínio principal)
  const slugMatch = pathname.match(/^\/([^\/]+)/)
  if (slugMatch && slugMatch[1]) {
    const slug = slugMatch[1]
    // Ignora rotas conhecidas que não são slugs
    const knownRoutes = ['api', 'admin', 'login', 'register', 'auth', '_next', 'dashboard', 'products', 'categories', 'orders', 'tenant-dashboard', 'checkout', 'settings', 'indique', 'fiscal']
    if (!knownRoutes.includes(slug)) {
      return { identifier: slug, isSubdomain: false }
    }
  }

  return null
}

