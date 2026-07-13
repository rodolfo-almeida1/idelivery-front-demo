import { prisma } from '@/lib/prisma/client'
import { TenantStatus } from '@prisma/client'
import { isSubscriptionAccountBlocked } from '@/lib/tenant/blocking'

/**
 * Resolve o tenant a partir do slug ou subdomínio
 * Não filtra por status/bloqueio - apenas verifica se existe
 */
export async function resolveTenant(identifier: string, isSubdomain: boolean = false): Promise<string | null> {
  // Se for subdomínio, busca pelo campo subdomain
  // Se não for, busca pelo slug
  const where = isSubdomain 
    ? { subdomain: identifier }
    : { slug: identifier }

  const tenant = await prisma.tenant.findFirst({
    where,
    select: { id: true, status: true, isBlocked: true },
  })

  if (!tenant) {
    // Fallback: tenta buscar pelo slug se não encontrou pelo subdomain
    if (isSubdomain) {
      return resolveTenant(identifier, false)
    }
    return null
  }

  return tenant.id
}

/**
 * Valida se o tenant existe e está ativo
 */
export async function validateTenant(tenantId: string): Promise<boolean> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { status: true, isBlocked: true, blockedReason: true },
  })

  if (!tenant) {
    return false
  }

  return tenant.status === TenantStatus.ACTIVE && !isSubscriptionAccountBlocked(tenant)
}

/**
 * Obtém informações do tenant atual
 */
export async function getTenantInfo(tenantId: string) {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      id: true,
      name: true,
      slug: true,
      logo: true,
      primaryColor: true,
      secondaryColor: true,
      deliveryEnabled: true,
      pickupEnabled: true,
      minOrderValue: true,
      freeDeliveryMinOrderValue: true,
      defaultEstimatedDeliveryMinutes: true,
      paymentMode: true,
      platformCommission: true,
      status: true,
      isBlocked: true,
      storePaused: true,
      blockedReason: true,
      menuBackgroundImage: true,
      menuTheme: true,
      menuHeaderStyle: true,
      menuHeaderShowStoreName: true,
      menuShowScheduleOption: true,
      salgateriaPartyOrderingEnabled: true,
      salgateriaRetailLabel: true,
      salgateriaPartyLabel: true,
      salgateriaChoiceTitle: true,
      salgateriaChoiceSubtitle: true,
      salgateriaRetailDescription: true,
      salgateriaPartyDescription: true,
      salgateriaRetailImage: true,
      salgateriaPartyImage: true,
      salgateriaPartyMinUnits: true,
      salgateriaFestaMinQuantity: true,
      salgateriaFestaQuantityStep: true,
      salgateriaPartyOutsideHoursEnabled: true,
      salgateriaPartyMinLeadMinutes: true,
      salgateriaClosedHoursMinUnitsEnabled: true,
      salgateriaWholesaleWizardEnabled: true,
      salgateriaPartyPartialPaymentEnabled: true,
      menuHeaderBackgroundImage: true,
      menuHeaderBackgroundImageMobile: true,
      buttonColor: true,
      businessType: true,
      cardPaymentAtDelivery: true,
      storeLatitude: true,
      storeLongitude: true,
      deliveryCalculationMode: true,
      checkoutAddressMapEnabled: true,
      salgateriaContactCardEnabled: true,
      salgateriaContactPhone: true,
      salgateriaContactLabel: true,
      salgateriaContactDescription: true,
      salgateriaContactAction: true,
      salgateriaContactWindows: true,
      operatingHours: {
        select: {
          dayOfWeek: true,
          isOpen: true,
          deliveryEnabled: true,
          pickupEnabled: true,
          openTime: true,
          closeTime: true,
        },
      },
    },
  })
  if (!tenant) return null
  // deliveryRuralEnabled: coluna opcional (adicionada via migration)
  let deliveryRuralEnabled = false
  try {
    const raw = await prisma.$queryRaw<{ deliveryRuralEnabled: boolean }[]>`
      SELECT "deliveryRuralEnabled" FROM tenants WHERE id = ${tenantId} LIMIT 1
    `
    if (raw?.[0]?.deliveryRuralEnabled !== undefined) {
      deliveryRuralEnabled = Boolean(raw[0].deliveryRuralEnabled)
    }
  } catch {
    // Coluna pode não existir ainda
  }
  return { ...tenant, deliveryRuralEnabled }
}


