import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { assertMenuCustomerSession } from '@/lib/menu/customer-menu-device'
import { verifyMenuCustomerJwt } from '@/lib/menu/customer-menu-jwt'

export type MenuCustomerAuthContext = {
  tenantId: string
  phone: string
  deviceIdHash: string
}

export async function getMenuCustomerAuthFromRequest(
  request: NextRequest,
  tenantSlug: string
): Promise<MenuCustomerAuthContext | null> {
  const raw = request.headers.get('authorization')?.trim()
  if (!raw?.toLowerCase().startsWith('bearer ')) return null
  const token = raw.slice(7).trim()
  if (!token) return null

  const payload = verifyMenuCustomerJwt(token)
  if (!payload) return null

  const tenant = await prisma.tenant.findUnique({
    where: { slug: tenantSlug },
    select: { id: true },
  })
  if (!tenant || tenant.id !== payload.tid) return null

  const trusted = await assertMenuCustomerSession({
    tenantId: tenant.id,
    phone: payload.ph,
    deviceIdHash: payload.did,
  })
  if (!trusted) return null

  return {
    tenantId: tenant.id,
    phone: payload.ph,
    deviceIdHash: payload.did,
  }
}
