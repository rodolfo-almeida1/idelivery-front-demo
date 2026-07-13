import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getToken } from 'next-auth/jwt'
import { DOMAINS, isEntregasHost } from '@/lib/constants/domains'

const ENTREGAS_PLATFORM_PATH = '/entregas'
const BASE_DOMAIN = process.env.NEXT_PUBLIC_BASE_DOMAIN || 'idelivery.app'
const MENU_DOMAIN = DOMAINS.MENU

/** Rotas que não são slug de loja no domínio base */
const RESERVED_FIRST_SEGMENTS = [
  'api', 'admin', 'login', 'register', 'auth', '_next', 'dashboard',
  'products', 'categories', 'orders', 'tenant-dashboard', 'checkout',
  'settings', 'onboarding', 'meus-pedidos', 'presencial', 'copiar-pix', 'feedback',
  'afiliado', 'garcom', 'waiter-app', 'kitchen', 'pdv', 'studio', 'ativar', 'driver-app',
  'entregas', 'indique', 'fiscal', 'sobre',
]

/**
 * Middleware único (src/) — auth, entregas.idelivery.app, redirects de cardápio, etc.
 */
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const host = request.headers.get('host') || ''
  const hostname = request.nextUrl.hostname

  if (pathname.startsWith('/api/dev')) {
    if (process.env.NODE_ENV === 'production') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    return NextResponse.next()
  }

  // ── entregas.idelivery.app → /entregas (plataforma standalone) ─────────────
  if (isEntregasHost(host)) {
    if (
      pathname.startsWith('/_next') ||
      pathname.startsWith('/api/') ||
      pathname.startsWith('/login') ||
      pathname.match(/\.(ico|png|jpg|jpeg|svg|webp|woff2?|ttf|eot|json)$/)
    ) {
      return NextResponse.next()
    }

    const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET }).catch(() => null)

    if (!token) {
      const loginUrl = new URL('/login', request.url)
      loginUrl.searchParams.set('callbackUrl', '/')
      return NextResponse.redirect(loginUrl)
    }

    if (pathname.startsWith('/admin')) {
      return NextResponse.redirect(new URL('/', request.url))
    }

    if (pathname === ENTREGAS_PLATFORM_PATH || pathname === `${ENTREGAS_PLATFORM_PATH}/`) {
      return NextResponse.redirect(new URL('/', request.url))
    }

    if (pathname === '/' || pathname === '') {
      return NextResponse.rewrite(new URL(ENTREGAS_PLATFORM_PATH, request.url))
    }

    if (pathname.startsWith(ENTREGAS_PLATFORM_PATH)) {
      return NextResponse.next()
    }

    return NextResponse.redirect(new URL('/', request.url))
  }

  // ── idelivery.app/{slug} → menu.idelivery.app/{slug} ─────────────────────
  if (hostname === BASE_DOMAIN || hostname === `www.${BASE_DOMAIN}`) {
    if (pathname !== '/' && pathname !== '') {
      const match = pathname.match(/^\/([^/]+)(\/.*)?$/)
      const firstSegment = match?.[1]
      if (firstSegment && !RESERVED_FIRST_SEGMENTS.includes(firstSegment.toLowerCase())) {
        const url = new URL(request.url)
        url.host = MENU_DOMAIN
        url.protocol = request.nextUrl.protocol === 'http:' ? 'http:' : 'https:'
        url.pathname = pathname
        return NextResponse.redirect(url, 301)
      }
    }
  }

  if ((host === 'app.vixeentrega.com' || host.startsWith('app.')) && (pathname === '/' || pathname === '')) {
    try {
      const token = await getToken({
        req: request,
        secret: process.env.NEXTAUTH_SECRET,
      })

      if (!token) {
        const loginUrl = new URL('/login', request.url)
        loginUrl.protocol = request.nextUrl.protocol
        loginUrl.host = request.nextUrl.host
        return NextResponse.redirect(loginUrl)
      }

      if (token.role === 'SUPER_ADMIN') {
        const adminUrl = new URL('/admin/dashboard', request.url)
        adminUrl.protocol = request.nextUrl.protocol
        adminUrl.host = request.nextUrl.host
        return NextResponse.redirect(adminUrl)
      }
      if (token.tenantId) {
        const tenantUrl = new URL('/tenant-dashboard', request.url)
        tenantUrl.protocol = request.nextUrl.protocol
        tenantUrl.host = request.nextUrl.host
        return NextResponse.redirect(tenantUrl)
      }

      const loginUrl = new URL('/login', request.url)
      loginUrl.protocol = request.nextUrl.protocol
      loginUrl.host = request.nextUrl.host
      return NextResponse.redirect(loginUrl)
    } catch {
      const loginUrl = new URL('/login', request.url)
      loginUrl.protocol = request.nextUrl.protocol
      loginUrl.host = request.nextUrl.host
      return NextResponse.redirect(loginUrl)
    }
  }

  if (pathname === '/') {
    return NextResponse.next()
  }

  const publicRoutes = [
    '/api/auth',
    '/api/tenant-app',
    '/login',
    '/register',
    '/_next',
    '/favicon.ico',
    '/api/health',
    '/api/categories',
    '/api/upload',
    '/api/whatsapp/tenant-info',
    '/api/whatsapp/webhook',
    '/manifest.json',
    '/icons',
    '/images',
    '/static',
    '/uploads',
  ]
  if (publicRoutes.some((route) => pathname.startsWith(route))) {
    return NextResponse.next()
  }

  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/static') ||
    pathname.startsWith('/icons') ||
    pathname.startsWith('/images') ||
    pathname === '/manifest.json' ||
    pathname.match(/\.(ico|png|jpg|jpeg|svg|gif|webp|woff|woff2|ttf|eot|json)$/)
  ) {
    return NextResponse.next()
  }

  if (pathname.startsWith('/admin')) {
    try {
      const token = await getToken({
        req: request,
        secret: process.env.NEXTAUTH_SECRET,
      })
      if (!token) {
        return NextResponse.redirect(new URL('/login?callbackUrl=' + pathname, request.url))
      }
      return NextResponse.next()
    } catch {
      return NextResponse.redirect(new URL('/login?callbackUrl=' + pathname, request.url))
    }
  }

  const tenantPaths = [
    '/tenant-dashboard', '/products', '/categories', '/orders', '/settings', '/presencial',
    '/clients', '/reports', '/withdrawals', '/payments', '/fiscal', '/delivery-areas',
    '/delivery-drivers', '/operating-hours', '/coupons', '/promotions', '/marketing',
    '/reviews', '/menu',
  ]
  if (tenantPaths.some((p) => pathname.startsWith(p))) {
    const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET })
    const impersonationTenant = request.cookies.get('admin_impersonating_tenant_id')?.value
    const hasAccess =
      token && (token.tenantId || (token.role === 'SUPER_ADMIN' && impersonationTenant))
    if (!hasAccess) {
      return NextResponse.redirect(new URL('/login?callbackUrl=' + pathname, request.url))
    }
    return NextResponse.next()
  }

  if (pathname.startsWith('/api/') && !pathname.startsWith('/api/auth')) {
    return NextResponse.next()
  }

  const response = NextResponse.next()
  response.headers.set('x-host', host)
  response.headers.set('x-pathname', pathname)

  if (host === 'app.vixeentrega.com' || host.startsWith('app.')) {
    return response
  }

  const slugMatch = pathname.match(/^\/([^/]+)/)
  if (slugMatch?.[1]) {
    const slug = slugMatch[1]
    const knownRoutes = [
      'api', 'admin', 'login', 'register', 'auth', '_next', 'dashboard', 'products',
      'categories', 'orders', 'tenant-dashboard', 'checkout', 'copiar-pix', 'indique',
      'fiscal', 'entregas',
    ]
    if (!knownRoutes.includes(slug)) {
      response.headers.set('x-tenant-slug', slug)
      return response
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|_next/webpack|favicon.ico|manifest.json|icons|images|static|uploads).*)',
  ],
}
