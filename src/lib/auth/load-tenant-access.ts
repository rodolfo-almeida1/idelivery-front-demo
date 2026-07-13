import { prisma } from '@/lib/prisma/client'
import {
  parseStaffPermissions,
  resolveUserTenantScopes,
  type StaffPermissionsPayload,
  type TenantScope,
} from '@/lib/auth/tenant-permissions'

export type TenantAccessContext = {
  userId: string
  role: string
  tenantId: string
  scopes: TenantScope[] | 'all'
  staffPermissions: StaffPermissionsPayload | null
  isImpersonated?: boolean
}

export async function loadTenantAccessForUser(
  userId: string,
  tenantId: string,
  role: string,
  isImpersonated = false
): Promise<TenantAccessContext> {
  let staffPermissions: StaffPermissionsPayload | null = null

  if (role === 'TENANT_STAFF' && !isImpersonated) {
    const staff = await prisma.staff.findFirst({
      where: { userId, tenantId, isActive: true },
      select: { permissions: true },
    })
    staffPermissions = parseStaffPermissions(staff?.permissions)
  }

  const scopes = resolveUserTenantScopes({ role, staffPermissions, isImpersonated })

  return {
    userId,
    role,
    tenantId,
    scopes,
    staffPermissions,
    isImpersonated,
  }
}
