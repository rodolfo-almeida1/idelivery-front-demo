import { prisma } from '@/lib/prisma/client'
import { createBotClient } from '@/lib/whatsapp/bot-client'
import { getWhatsAppBotInternalBaseUrl } from '@/lib/whatsapp/bot-api-base-url'
import {
  hashTenantOrganicInviteToken,
  newOrganicInvitePlainToken,
} from '@/lib/auth/tenant-organic-invite'
import {
  mergeSalesContactInternalNotes,
  splitSalesContactInternalNotes,
} from '@/lib/marketing/sales-contact-internal-notes'
import { applyTenantIntakeData } from './apply-tenant-intake-data'

export type DeliveryMode = 'WHOLE_CITY_FIXED' | 'BY_NEIGHBORHOOD' | 'PICKUP_ONLY'
export type MenuSource = 'ANOTA_URL' | 'IFOOD_URL' | 'OTHER_URL' | 'FILE' | 'ASSISTED' | 'SKIP'
export type TrialProvisioningStatus =
  | 'PENDING'
  | 'MENU_IMPORTING'
  | 'MENU_APPLIED'
  | 'MENU_FAILED'
  | 'MENU_SKIPPED'
  | 'NEEDS_ADMIN_REVIEW'

export type OperatingHourInput = {
  dayOfWeek:
    | 'MONDAY'
    | 'TUESDAY'
    | 'WEDNESDAY'
    | 'THURSDAY'
    | 'FRIDAY'
    | 'SATURDAY'
    | 'SUNDAY'
  isOpen: boolean
  openTime: string
  closeTime: string
  /** 2º turno no mesmo dia (opcional; gravado com `|` em openTime/closeTime). */
  openTime2?: string
  closeTime2?: string
  twoShifts?: boolean
}

export type NeighborhoodRow = {
  neighborhood: string
  fee: number
  estimatedTime?: number | null
}

export type MenuInput =
  | { source: 'SKIP' }
  | { source: 'ASSISTED'; brief: string; fileUrl?: string; fileMimeType?: string; fileBase64?: string }
  | { source: 'ANOTA_URL' | 'IFOOD_URL' | 'OTHER_URL'; url: string }
  | { source: 'FILE'; fileUrl: string; fileMimeType: string; fileBase64?: string; fileName?: string }

export type TrialTenantInput = {
  // Conta
  ownerName: string
  email: string
  phone: string
  // Loja
  storeName: string
  businessType: string
  // Endereço (salvo no User)
  address?: string
  city?: string
  state?: string
  // Horários (7 entradas, um por dia)
  operatingHours: OperatingHourInput[]
  // Tempos
  defaultPreparationTime?: number
  defaultEstimatedDeliveryMinutes?: number
  // Entrega
  deliveryMode: DeliveryMode
  deliveryCityFee?: number        // WHOLE_CITY_FIXED
  deliveryCity?: string
  deliveryState?: string
  neighborhoodRows?: NeighborhoodRow[] // BY_NEIGHBORHOOD
  // Cardápio
  menu: MenuInput
  /** Logo enviada no wizard (staging trial-intake) */
  logoStaging?: { sessionId: string; filename: string }
  // Aquisição UTM
  acquisition?: {
    source?: string
    medium?: string
    campaign?: string
    fbclid?: string
    gclid?: string
    landingPage?: string
    referrerUrl?: string
  }
}

export type TrialTenantResult = {
  tenantId: string
  slug: string
  userId: string
  plainInviteToken: string
}

function slugFromStoreName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/--+/g, '-')
    .trim()
}

async function ensureUniqueSlug(base: string): Promise<string> {
  let candidate = base || `loja-${Date.now().toString(36)}`
  let counter = 1
  while (true) {
    const existing = await prisma.tenant.findUnique({ where: { slug: candidate } })
    if (!existing) return candidate
    candidate = `${base}${counter}`
    counter += 1
  }
}

/**
 * Provisiona um tenant trial completo: conta + loja + horários + entrega + lead comercial.
 * Não faz import de cardápio — delegado para `runTrialMenuProvisioning`.
 */
export async function provisionTrialTenant(input: TrialTenantInput): Promise<TrialTenantResult> {
  const baseSlug = slugFromStoreName(input.storeName)
  const finalSlug = await ensureUniqueSlug(baseSlug)

  // Verificar e-mail duplicado
  const existingUser = await prisma.user.findFirst({
    where: { email: input.email.toLowerCase().trim() },
    select: { id: true, tenantId: true },
  })
  if (existingUser) {
    throw new Error('Já existe uma conta com este e-mail. Faça login ou use outro e-mail.')
  }

  const plainToken = newOrganicInvitePlainToken()
  const tokenHash = hashTenantOrganicInviteToken(plainToken)
  const inviteExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)

  const { tenant, user } = await prisma.$transaction(async (tx) => {
    const tenantRow = await tx.tenant.create({
      data: {
        name: input.storeName,
        slug: finalSlug,
        email: input.email.toLowerCase().trim(),
        phone: input.phone || null,
        status: 'ACTIVE',
        subscriptionPlan: 'FREE',
        subscriptionEnds: null,
        onboardingCompleted: false,
        whatsappEnabled: true,
        whatsappWebhookUrl: getWhatsAppBotInternalBaseUrl(),
      },
    })

    const userRow = await tx.user.create({
      data: {
        name: input.ownerName,
        email: input.email.toLowerCase().trim(),
        password: null,
        phone: input.phone || null,
        role: 'TENANT_OWNER',
        tenantId: tenantRow.id,
        address: input.address || null,
        city: input.city || null,
        state: input.state || null,
        passwordInviteTokenHash: tokenHash,
        passwordInviteExpiresAt: inviteExpiresAt,
      },
    })

    // Aquisição UTM
    await (tx as any).tenantAcquisition.create({
      data: {
        tenantId: tenantRow.id,
        source: input.acquisition?.source || 'trial_intake',
        medium: input.acquisition?.medium || 'whatsapp',
        campaign: input.acquisition?.campaign || null,
        fbclid: input.acquisition?.fbclid || null,
        gclid: input.acquisition?.gclid || null,
        landingPage: input.acquisition?.landingPage || null,
        referrerUrl: input.acquisition?.referrerUrl || null,
        isPaidTraffic: Boolean(input.acquisition?.fbclid || input.acquisition?.gclid),
        rawParams: {},
      },
    })

    return { tenant: tenantRow, user: userRow }
  })

  await applyTenantIntakeData(tenant.id, {
    businessType: input.businessType || 'OUTROS',
    address: input.address,
    city: input.city,
    state: input.state,
    operatingHours: input.operatingHours,
    defaultPreparationTime: input.defaultPreparationTime,
    defaultEstimatedDeliveryMinutes: input.defaultEstimatedDeliveryMinutes,
    deliveryMode: input.deliveryMode,
    deliveryCityFee: input.deliveryCityFee,
    deliveryCity: input.deliveryCity,
    deliveryState: input.deliveryState,
    neighborhoodRows: input.neighborhoodRows,
    menu: input.menu,
    logoStaging: input.logoStaging,
    phone: input.phone,
  })

  // Bot Evolution em background (não bloqueia)
  void (async () => {
    try {
      const botApiUrl = getWhatsAppBotInternalBaseUrl()
      const created = await createBotClient(botApiUrl, input.storeName, tenant.id)
      if (created.success && created.data) {
        await prisma.tenant.update({
          where: { id: tenant.id },
          data: {
            whatsappClientId: created.data.id,
            whatsappBotToken: created.data.apiKey,
            whatsappWebhookUrl: botApiUrl,
          },
        })
      }
    } catch (err) {
      console.error('[trial-provision] Erro ao criar instância Evolution:', err)
    }
  })()

  return {
    tenantId: tenant.id,
    slug: finalSlug,
    userId: user.id,
    plainInviteToken: plainToken,
  }
}

/**
 * Atualiza o campo `provisioningStatus` nas internalNotes do SalesOnboardingContact.
 */
export async function updateTrialProvisioningStatus(
  tenantId: string,
  patch: Record<string, unknown>
): Promise<void> {
  const contact = await (prisma as any).salesOnboardingContact.findUnique({
    where: { tenantId },
    select: { internalNotes: true },
  })
  if (!contact) return

  const { structured, freeformTail } = splitSalesContactInternalNotes(contact.internalNotes)
  const next = { ...structured, ...patch }
  const noteStr = mergeSalesContactInternalNotes(next, freeformTail) ?? JSON.stringify(next)

  await (prisma as any).salesOnboardingContact.update({
    where: { tenantId },
    data: { internalNotes: noteStr },
  })
}
