import { Prisma } from '@prisma/client'
import type { Tenant, User } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import bcrypt from 'bcryptjs'

/** Dono/funcionário de loja — painel do tenant. */
export function canAccessTenantPanel(user: { role: string; tenantId: string | null }): boolean {
  if (!user.tenantId) return false
  return user.role === 'TENANT_OWNER' || user.role === 'TENANT_STAFF'
}

/** Contas que usam esta tela de login (loja ou afiliado). */
export function canAccessLoginPanel(user: { role: string; tenantId: string | null }): boolean {
  if (user.role === 'AFFILIATE') return true
  return canAccessTenantPanel(user)
}

export function normalizeLoginEmail(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFKC')
}

export function emailLookupVariants(normalized: string): string[] {
  const base = normalized.trim()
  const out = [base]
  const at = base.lastIndexOf('@')
  if (at > 0) {
    const local = base.slice(0, at)
    const domain = base.slice(at + 1)
    if (local.includes(' ')) {
      out.push(`${local.replace(/\s+/g, '+')}@${domain}`)
    }
  }
  return Array.from(new Set(out.filter(Boolean)))
}

export function passwordVariants(raw: unknown): string[] {
  const s = typeof raw === 'string' ? raw : String(raw ?? '')
  const out = [s, s.trim()].filter((p, i, a) => p.length > 0 && a.indexOf(p) === i)
  return out
}

/**
 * Alguns sistemas antigos (ex.: PHP) armazenam bcrypt com prefixo $2y$.
 * O `bcryptjs` pode falhar nesses casos; normalizamos para $2a$.
 */
function normalizeBcryptHash(hash: string): string {
  let h = String(hash || '').trim()
  // Alguns dumps antigos salvaram hash entre aspas.
  if ((h.startsWith('"') && h.endsWith('"')) || (h.startsWith("'") && h.endsWith("'"))) {
    h = h.slice(1, -1).trim()
  }
  if (h.startsWith('$2y$')) return `$2a$${h.slice(4)}`
  if (h.startsWith('$2x$')) return `$2a$${h.slice(4)}`
  return h
}

export async function bcryptMatchAny(hash: string | null | undefined, variants: string[]): Promise<boolean> {
  if (!hash) return false
  const normalizedHash = normalizeBcryptHash(hash)
  for (const p of variants) {
    if (await bcrypt.compare(p, normalizedHash)) return true
  }
  return false
}

export type UserWithTenant = User & { tenant: Tenant | null }

export type MultiTenantOption = { tenantSlug: string; tenantName: string }

export type ResolveCredentialsResult =
  | { ok: true; user: UserWithTenant }
  | { ok: false; reason: 'invalid' }
  | { ok: false; reason: 'multi_tenant'; options: MultiTenantOption[] }

/**
 * Resolve login de painel (lojista/afiliado) a partir de e-mail/senha.
 * Não cobre impersonação nem SuperAdmin — isso fica no NextAuth `authorize`.
 */
export async function resolvePanelUserFromCredentials(input: {
  email: string
  password: string
  tenantSlug?: string | null
}): Promise<ResolveCredentialsResult> {
  const emailLogin = normalizeLoginEmail(input.email)
  const emailVariants = emailLookupVariants(emailLogin)
  const pwdTry = passwordVariants(input.password)

  const userById = new Map<string, UserWithTenant>()

  for (const ev of emailVariants) {
    const byPrisma = await prisma.user.findMany({
      where: { email: { equals: ev, mode: 'insensitive' } },
      include: { tenant: true },
    })
    for (const u of byPrisma) userById.set(u.id, u)

    const rows = await prisma.$queryRaw<Array<{ id: string }>>(
      Prisma.sql`SELECT id FROM users WHERE LOWER(TRIM(email)) = ${ev}`
    )
    if (rows.length) {
      const byRaw = await prisma.user.findMany({
        where: { id: { in: rows.map((r) => r.id) } },
        include: { tenant: true },
      })
      for (const u of byRaw) userById.set(u.id, u)
    }
  }

  const users = Array.from(userById.values())
  if (!users.length) {
    return { ok: false, reason: 'invalid' }
  }

  const passwordMatches: typeof users = []
  for (const candidate of users) {
    if (!candidate.password) continue
    if (await bcryptMatchAny(candidate.password, pwdTry)) passwordMatches.push(candidate)
  }

  if (!passwordMatches.length) {
    return { ok: false, reason: 'invalid' }
  }

  const loginMatches = passwordMatches.filter(canAccessLoginPanel)
  if (!loginMatches.length) {
    return { ok: false, reason: 'invalid' }
  }

  const tenantScoped = loginMatches.filter(canAccessTenantPanel)

  const tenantSlug = String(input.tenantSlug || '').trim().toLowerCase()
  let user = loginMatches[0]

  if (tenantSlug) {
    const selected = tenantScoped.find(
      (candidate) => String(candidate.tenant?.slug || '').toLowerCase() === tenantSlug
    )
    if (!selected) return { ok: false, reason: 'invalid' }
    user = selected
  } else if (tenantScoped.length >= 2) {
    const options = tenantScoped
      .filter((candidate) => candidate.tenant)
      .map((candidate) => ({
        tenantSlug: candidate.tenant!.slug,
        tenantName: candidate.tenant!.name,
      }))
    if (options.length >= 2) {
      return { ok: false, reason: 'multi_tenant', options }
    }
    if (options.length === 1) {
      const slug = String(options[0].tenantSlug || '').toLowerCase()
      user =
        tenantScoped.find((m) => String(m.tenant?.slug || '').toLowerCase() === slug) ?? tenantScoped[0]
    } else {
      user = tenantScoped[0]
    }
  } else if (tenantScoped.length === 1) {
    user = tenantScoped[0]
  } else {
    user = loginMatches[0]
  }

  if (!user.isActive) {
    return { ok: false, reason: 'invalid' }
  }

  if (user.role === 'TENANT_STAFF' && user.tenantId) {
    const staff = await prisma.staff.findFirst({
      where: { userId: user.id, tenantId: user.tenantId },
      select: { isActive: true },
    })
    if (!staff?.isActive) {
      return { ok: false, reason: 'invalid' }
    }
  }

  return { ok: true, user }
}

export type ResolvePasswordResetUserResult =
  | { ok: true; user: UserWithTenant }
  | { ok: false; reason: 'not_found' }
  | { ok: false; reason: 'multi_tenant'; options: MultiTenantOption[] }

/**
 * Localiza usuário do painel (lojista/afiliado) para fluxo de esqueci a senha — sem validar senha.
 */
export async function resolvePasswordResetUser(input: {
  email: string
  tenantSlug?: string | null
}): Promise<ResolvePasswordResetUserResult> {
  const emailLogin = normalizeLoginEmail(input.email)
  const emailVariants = emailLookupVariants(emailLogin)
  const userById = new Map<string, UserWithTenant>()

  for (const ev of emailVariants) {
    const byPrisma = await prisma.user.findMany({
      where: {
        email: { equals: ev, mode: 'insensitive' },
        isActive: true,
        password: { not: null },
      },
      include: { tenant: true },
    })
    for (const u of byPrisma) {
      if (canAccessLoginPanel(u)) userById.set(u.id, u as UserWithTenant)
    }

    const rows = await prisma.$queryRaw<Array<{ id: string }>>(
      Prisma.sql`SELECT id FROM users WHERE LOWER(TRIM(email)) = ${ev}`
    )
    if (rows.length) {
      const byRaw = await prisma.user.findMany({
        where: { id: { in: rows.map((r) => r.id) } },
        include: { tenant: true },
      })
      for (const u of byRaw) {
        if (u.isActive && u.password && canAccessLoginPanel(u)) {
          userById.set(u.id, u as UserWithTenant)
        }
      }
    }
  }

  const candidates = Array.from(userById.values())
  if (!candidates.length) {
    return { ok: false, reason: 'not_found' }
  }

  const tenantScoped = candidates.filter(canAccessTenantPanel)
  const tenantSlug = String(input.tenantSlug || '').trim().toLowerCase()

  if (tenantSlug) {
    const selected = tenantScoped.find(
      (c) => String(c.tenant?.slug || '').toLowerCase() === tenantSlug
    )
    if (selected) return { ok: true, user: selected }
    return { ok: false, reason: 'not_found' }
  }

  if (tenantScoped.length >= 2) {
    const options = tenantScoped
      .filter((c) => c.tenant)
      .map((c) => ({
        tenantSlug: c.tenant!.slug,
        tenantName: c.tenant!.name,
      }))
    if (options.length >= 2) {
      return { ok: false, reason: 'multi_tenant', options }
    }
    if (options.length === 1) {
      const slug = String(options[0].tenantSlug || '').toLowerCase()
      const user =
        tenantScoped.find((m) => String(m.tenant?.slug || '').toLowerCase() === slug) ?? tenantScoped[0]
      return { ok: true, user }
    }
  }

  if (tenantScoped.length === 1) {
    return { ok: true, user: tenantScoped[0] }
  }

  const affiliateOrSingle = candidates.find((c) => c.role === 'AFFILIATE') ?? candidates[0]
  return { ok: true, user: affiliateOrSingle }
}
