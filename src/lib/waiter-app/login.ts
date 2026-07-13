import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma/client'
import {
  appendGarcomSessionCookie,
  createGarcomSessionToken,
} from '@/lib/presencial/garcom-session'
import { normalizeWaiterPhone, waiterPhoneLookupVariants } from '@/lib/waiter-app/phone'
import {
  getTenantCapabilities,
  isGarcomAppAllowed,
  type TenantPlanContext,
} from '@/lib/subscriptions/tenant-capabilities'
import { waiterTenantApiPayload } from '@/lib/waiter-app/tenant-api-payload'

const LOGIN_WINDOW_MS = 10 * 60 * 1000
const LOGIN_MAX_ATTEMPTS = 8
const loginAttempts = new Map<string, { count: number; resetAt: number }>()

function clientIp(request: NextRequest): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  )
}

function loginKey(request: NextRequest, slug: string, waiterId: string): string {
  return `${slug}:${waiterId || 'none'}:${clientIp(request)}`
}

function loginPhoneKey(request: NextRequest, phone: string): string {
  return `phone:${phone}:${clientIp(request)}`
}

function isRateLimited(key: string): boolean {
  const now = Date.now()
  const current = loginAttempts.get(key)
  if (!current || current.resetAt <= now) {
    loginAttempts.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS })
    return false
  }
  current.count += 1
  loginAttempts.set(key, current)
  return current.count > LOGIN_MAX_ATTEMPTS
}

function clearRateLimit(key: string) {
  loginAttempts.delete(key)
}

export type WaiterTenantAccess =
  | { status: 'ok'; tenant: NonNullable<Awaited<ReturnType<typeof fetchWaiterTenantRow>>> }
  | { status: 'not_found' }
  | { status: 'presencial_off'; tenantName: string }
  | { status: 'garcom_off'; tenantName: string }
  | { status: 'plan_blocked'; tenantName: string }

const waiterTenantSelect = {
  id: true,
  slug: true,
  name: true,
  subscriptionTier: true,
  subscriptionBillingCycle: true,
  subscriptionPlan: true,
  subscriptionEnds: true,
  presencialEnabled: true,
  presencialGarcomEnabled: true,
  presencialModoBalcao: true,
  presencialEnviarCozinha: true,
  presencialBarEnabled: true,
  presencialGarcomEnviarCozinha: true,
  presencialGarcomEnviarBar: true,
  presencialGarcomNotificarPainel: true,
  presencialImprimirComanda: true,
} as const

async function fetchWaiterTenantRow(slug: string) {
  const normalized = slug.trim().toLowerCase()
  if (!normalized) return null
  return prisma.tenant.findFirst({
    where: { slug: normalized },
    select: waiterTenantSelect,
  })
}

async function garcomPlanBlocked(
  tenant: TenantPlanContext & { name: string }
): Promise<{ status: 'plan_blocked'; tenantName: string } | null> {
  const caps = await getTenantCapabilities(tenant.id)
  if (!isGarcomAppAllowed(caps, tenant)) {
    return { status: 'plan_blocked', tenantName: tenant.name }
  }
  return null
}

export async function resolveWaiterTenant(slug: string) {
  const access = await resolveWaiterTenantAccess(slug)
  return access.status === 'ok' ? access.tenant : null
}

export async function resolveWaiterTenantAccess(slug: string): Promise<WaiterTenantAccess> {
  const tenant = await fetchWaiterTenantRow(slug)
  if (!tenant) return { status: 'not_found' }
  if (!tenant.presencialEnabled) {
    return { status: 'presencial_off', tenantName: tenant.name }
  }
  if (!tenant.presencialGarcomEnabled) {
    return { status: 'garcom_off', tenantName: tenant.name }
  }
  const planBlock = await garcomPlanBlocked(tenant)
  if (planBlock) return planBlock
  return { status: 'ok', tenant }
}

export function waiterAccessErrorMessage(access: Exclude<WaiterTenantAccess, { status: 'ok' }>): string {
  switch (access.status) {
    case 'not_found':
      return 'Código da loja não encontrado. Use o slug do cardápio (ex: minha-loja).'
    case 'presencial_off':
      return `Salão presencial desativado em ${access.tenantName}. Ative em Configurações → Salão.`
    case 'garcom_off':
      return `App garçom desativado em ${access.tenantName}. Ative em Configurações → Salão → Garçom.`
    case 'plan_blocked':
      return `O app garçom não está incluído no plano atual de ${access.tenantName}. Faça upgrade em Meu plano ou fale com o suporte iDelivery.`
    default:
      return 'Loja não disponível para o app garçom.'
  }
}

export async function performWaiterLogin(
  request: NextRequest,
  slug: string,
  waiterId: string,
  pinRaw: string
): Promise<{ ok: true; res: NextResponse } | { ok: false; res: NextResponse }> {
  const access = await resolveWaiterTenantAccess(slug)
  if (access.status !== 'ok') {
    const status = access.status === 'plan_blocked' ? 403 : 404
    return {
      ok: false,
      res: NextResponse.json(
        { error: waiterAccessErrorMessage(access), code: access.status },
        { status }
      ),
    }
  }
  const tenant = access.tenant

  const key = loginKey(request, slug, waiterId)
  if (isRateLimited(key)) {
    return {
      ok: false,
      res: NextResponse.json(
        { error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' },
        { status: 429 }
      ),
    }
  }

  if (!waiterId || pinRaw.length < 4 || pinRaw.length > 6) {
    return {
      ok: false,
      res: NextResponse.json({ error: 'Garçom e PIN inválidos' }, { status: 400 }),
    }
  }

  const waiter = await prisma.presencialWaiter.findFirst({
    where: { id: waiterId, tenantId: tenant.id, isActive: true },
  })
  if (!waiter) {
    return {
      ok: false,
      res: NextResponse.json({ error: 'Credenciais inválidas' }, { status: 401 }),
    }
  }

  const pinOk = await bcrypt.compare(pinRaw, waiter.pinHash)
  if (!pinOk) {
    return {
      ok: false,
      res: NextResponse.json({ error: 'Credenciais inválidas' }, { status: 401 }),
    }
  }

  clearRateLimit(key)
  const token = createGarcomSessionToken(tenant.id, waiter.id)
  const res = NextResponse.json({
    ok: true,
    /** App nativo (React Native): enviar em `Authorization: Bearer`. */
    sessionToken: token,
    waiter: { id: waiter.id, name: waiter.name, isActive: true },
    tenant: waiterTenantApiPayload(tenant),
  })
  appendGarcomSessionCookie(res, token)
  return { ok: true, res }
}

export async function performWaiterLoginByPhone(
  request: NextRequest,
  phoneRaw: string,
  pinRaw: string
): Promise<{ ok: true; res: NextResponse } | { ok: false; res: NextResponse }> {
  const phone = normalizeWaiterPhone(phoneRaw)
  const variants = waiterPhoneLookupVariants(phoneRaw)
  const lookupKey = phone || variants[0] || ''

  const key = loginPhoneKey(request, lookupKey)
  if (isRateLimited(key)) {
    return {
      ok: false,
      res: NextResponse.json(
        { error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' },
        { status: 429 }
      ),
    }
  }

  if (!phone || pinRaw.length < 4 || pinRaw.length > 6) {
    return {
      ok: false,
      res: NextResponse.json({ error: 'Telefone e PIN inválidos' }, { status: 400 }),
    }
  }

  const waiters = await prisma.presencialWaiter.findMany({
    where: {
      isActive: true,
      phone: { in: variants.length > 0 ? variants : [phone] },
      tenant: { presencialEnabled: true, presencialGarcomEnabled: true },
    },
    include: {
      tenant: {
        select: waiterTenantSelect,
      },
    },
    take: 10,
  })

  if (waiters.length === 0) {
    return {
      ok: false,
      res: NextResponse.json(
        {
          error:
            'Telefone ou PIN inválidos. Peça ao lojista para cadastrar seu número em Salão → Garçom.',
        },
        { status: 401 }
      ),
    }
  }

  let matched: (typeof waiters)[number] | null = null
  for (const w of waiters) {
    if (!(await bcrypt.compare(pinRaw, w.pinHash))) continue
    matched = w
    break
  }

  if (!matched) {
    return {
      ok: false,
      res: NextResponse.json({ error: 'Telefone ou PIN inválidos' }, { status: 401 }),
    }
  }

  const planBlock = await garcomPlanBlocked(matched.tenant)
  if (planBlock) {
    return {
      ok: false,
      res: NextResponse.json(
        { error: waiterAccessErrorMessage(planBlock), code: planBlock.status },
        { status: 403 }
      ),
    }
  }

  clearRateLimit(key)
  const token = createGarcomSessionToken(matched.tenant.id, matched.id)
  const res = NextResponse.json({
    ok: true,
    sessionToken: token,
    waiter: { id: matched.id, name: matched.name, isActive: true },
    tenant: waiterTenantApiPayload(matched.tenant),
  })
  appendGarcomSessionCookie(res, token)
  return { ok: true, res }
}
