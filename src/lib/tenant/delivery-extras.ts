import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'

type IntegrationsJson = {
  driverAppOptions?: Record<string, { proofRequired?: boolean }>
  [key: string]: unknown
}

/** Coluna opcional em `tenants` (alguns ambientes só têm via SQL). */
export async function getTenantDeliveryRuralEnabled(tenantId: string): Promise<boolean> {
  try {
    const raw = await prisma.$queryRaw<{ deliveryRuralEnabled: boolean }[]>`
      SELECT "deliveryRuralEnabled" FROM tenants WHERE id = ${tenantId} LIMIT 1
    `
    if (raw?.[0]?.deliveryRuralEnabled === undefined) return false
    return Boolean(raw[0].deliveryRuralEnabled)
  } catch {
    return false
  }
}

export async function getTenantDriverProofRequired(tenantId: string): Promise<boolean> {
  try {
    const globalSettings = await prisma.globalSettings.findUnique({
      where: { key: 'global' },
      select: { integrations: true },
    })
    const integrations = (globalSettings?.integrations as IntegrationsJson | null) || {}
    return Boolean(integrations.driverAppOptions?.[tenantId]?.proofRequired)
  } catch {
    return false
  }
}

export async function setTenantDeliveryRuralEnabled(tenantId: string, value: boolean): Promise<void> {
  try {
    await prisma.$executeRaw`
      UPDATE tenants SET "deliveryRuralEnabled" = ${value} WHERE id = ${tenantId}
    `
  } catch {
    // Coluna pode não existir
  }
}

export async function setTenantDriverProofRequired(tenantId: string, value: boolean): Promise<void> {
  try {
    const current = await prisma.globalSettings.findUnique({
      where: { key: 'global' },
      select: { integrations: true },
    })
    const integrations = ((current?.integrations as IntegrationsJson | null) || {}) as IntegrationsJson
    const driverAppOptions = integrations.driverAppOptions || {}
    driverAppOptions[tenantId] = {
      ...(driverAppOptions[tenantId] || {}),
      proofRequired: value,
    }
    integrations.driverAppOptions = driverAppOptions

    await prisma.globalSettings.upsert({
      where: { key: 'global' },
      create: {
        key: 'global',
        integrations: integrations as Prisma.InputJsonValue,
      },
      update: {
        integrations: integrations as Prisma.InputJsonValue,
      },
    })
  } catch (err) {
    console.error('[setTenantDriverProofRequired]', err)
  }
}
