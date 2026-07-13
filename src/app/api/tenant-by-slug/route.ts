import { NextRequest, NextResponse } from 'next/server'
import { resolveTenant, getTenantInfo } from '@/lib/tenant/middleware'
import { resolveTenantFromRequest } from '@/lib/tenant/resolver'
import { isMenuHost } from '@/lib/constants/domains'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const slug = searchParams.get('slug')
    const host = request.headers.get('host') || ''
    const pathname = request.nextUrl.pathname

    // Padrão: menu.idelivery.app/{slug} (aceita também punycode)
    if (isMenuHost(host) || host.startsWith('menu.')) {
      const slugMatch = pathname.match(/^\/([^\/]+)/)
      if (slugMatch && slugMatch[1]) {
        const menuSlug = slugMatch[1]
        const knownRoutes = ['api', 'admin', 'login', 'register', 'auth', '_next', 'dashboard', 'products', 'categories', 'orders', 'tenant-dashboard', 'checkout', 'settings', 'indique', 'fiscal']
        
        if (!knownRoutes.includes(menuSlug)) {
          const tenantId = await resolveTenant(menuSlug, false)
          
          if (tenantId) {
            const tenant = await getTenantInfo(tenantId)
            if (tenant) {
              return NextResponse.json({ ...tenant, id: tenantId })
            }
          }
        }
      }
    }

    // Tenta resolver por subdomínio legado primeiro (compatibilidade)
    const hostParts = host.split('.')
    const baseDomain = process.env.NEXT_PUBLIC_BASE_DOMAIN || 'idelivery.app'
    const isIDeliveryDomain = host.includes(baseDomain)
    
    if (isIDeliveryDomain && hostParts.length > 2) {
      const subdomain = hostParts[0]
      const reservedSubdomains = ['www', 'admin', 'api', 'app', 'menu', 'painel']
      
      if (subdomain && !reservedSubdomains.includes(subdomain.toLowerCase())) {
        const tenantId = await resolveTenant(subdomain, true)
        
        if (tenantId) {
          const tenant = await getTenantInfo(tenantId)
          if (tenant) {
            return NextResponse.json({ ...tenant, id: tenantId })
          }
        }
      }
    }

    // Se não encontrou, tenta por slug da query string
    if (!slug) {
      return NextResponse.json({ error: 'Slug is required' }, { status: 400 })
    }

    const tenantId = await resolveTenant(slug, false)
    
    if (!tenantId) {
      return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
    }

    const tenant = await getTenantInfo(tenantId)
    
    if (!tenant) {
      return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
    }

    return NextResponse.json({ ...tenant, id: tenantId })
  } catch (error) {
    console.error('❌ [tenant-by-slug] Erro ao buscar tenant:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

