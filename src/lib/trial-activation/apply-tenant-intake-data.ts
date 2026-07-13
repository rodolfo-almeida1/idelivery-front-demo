import { prisma } from '@/lib/prisma/client'
import {
  mergeSalesContactInternalNotes,
  splitSalesContactInternalNotes,
} from '@/lib/marketing/sales-contact-internal-notes'
import { mergePeriods } from '@/lib/operating-hours/period-encoding'
import { promoteTrialIntakeFileToTenant } from '@/lib/uploads/trial-intake'
import type { MenuInput, OperatingHourInput, NeighborhoodRow, DeliveryMode } from './provision-trial-tenant'

export type ApplyTenantIntakeInput = {
  businessType: string
  address?: string
  city?: string
  state?: string
  operatingHours: OperatingHourInput[]
  defaultPreparationTime?: number
  defaultEstimatedDeliveryMinutes?: number
  deliveryMode: DeliveryMode
  deliveryCityFee?: number
  deliveryCity?: string
  deliveryState?: string
  neighborhoodRows?: NeighborhoodRow[]
  menu: MenuInput
  logoStaging?: { sessionId: string; filename: string }
  logoUrl?: string
  phone?: string
}

function buildIntakeNotesPatch(input: ApplyTenantIntakeInput): Record<string, unknown> {
  const now = new Date().toISOString()
  const notes: Record<string, unknown> = {
    trialIntakeVersion: '1',
    trialIntakeSubmittedAt: now,
    onboardingMode: input.menu.source === 'ASSISTED' ? 'ASSISTED' : 'SELF_SERVICE',
    onboardingModeUpdatedAt: now,
    deliveryMode: input.deliveryMode,
    menuSource: input.menu.source,
    provisioningStatus: input.menu.source === 'SKIP' ? 'MENU_SKIPPED' : 'PENDING',
  }

  if (input.menu.source === 'ANOTA_URL' || input.menu.source === 'IFOOD_URL' || input.menu.source === 'OTHER_URL') {
    notes.menuSourceUrl = (input.menu as { url: string }).url
  }
  if (input.menu.source === 'ASSISTED') {
    const m = input.menu as { brief: string; fileUrl?: string }
    notes.assistedBrief = m.brief || ''
    notes.assistedFileUrl = m.fileUrl || null
    notes.assistedSubmittedAt = now
  }
  if (input.menu.source === 'FILE') {
    const m = input.menu as { fileUrl: string; fileName?: string }
    notes.menuSourceUrl = m.fileUrl
    notes.menuFileName = m.fileName || null
  }

  return notes
}

export async function applyTenantIntakeData(tenantId: string, input: ApplyTenantIntakeInput): Promise<void> {
  let logo = input.logoUrl || null

  if (input.logoStaging?.sessionId && input.logoStaging?.filename) {
    const promoted = promoteTrialIntakeFileToTenant({
      tenantId,
      sessionId: input.logoStaging.sessionId,
      kind: 'logo',
      filename: input.logoStaging.filename,
      targetType: 'tenant',
    })
    if (promoted) logo = promoted
  }

  await prisma.$transaction(async (tx) => {
    await tx.tenant.update({
      where: { id: tenantId },
      data: {
        businessType: input.businessType || null,
        defaultPreparationTime: input.defaultPreparationTime ?? 15,
        defaultEstimatedDeliveryMinutes: input.defaultEstimatedDeliveryMinutes ?? 45,
        deliveryEnabled: input.deliveryMode !== 'PICKUP_ONLY',
        pickupEnabled: true,
        // Intake /ativar já configura loja (horários, entrega, cardápio) — não repetir /onboarding no 1º login
        onboardingCompleted: true,
        ...(logo ? { logo } : {}),
      },
    })

    const owner = await tx.user.findFirst({
      where: { tenantId, role: 'TENANT_OWNER' },
      select: { id: true },
    })
    if (owner) {
      await tx.user.update({
        where: { id: owner.id },
        data: {
          address: input.address || null,
          city: input.city || null,
          state: input.state || null,
        },
      })
    }

    for (const hour of input.operatingHours) {
      let openTime: string | null = null
      let closeTime: string | null = null
      if (hour.isOpen && hour.openTime && hour.closeTime) {
        if (hour.openTime2 && hour.closeTime2) {
          const merged = mergePeriods(hour.openTime, hour.closeTime, hour.openTime2, hour.closeTime2)
          openTime = merged.openTime
          closeTime = merged.closeTime
        } else {
          openTime = hour.openTime
          closeTime = hour.closeTime
        }
      }

      await tx.operatingHours.upsert({
        where: { tenantId_dayOfWeek: { tenantId, dayOfWeek: hour.dayOfWeek as any } },
        create: {
          tenantId,
          dayOfWeek: hour.dayOfWeek as any,
          isOpen: hour.isOpen,
          openTime,
          closeTime,
        },
        update: {
          isOpen: hour.isOpen,
          openTime,
          closeTime,
        },
      })
    }

    await tx.deliveryZone.updateMany({
      where: { tenantId },
      data: { isActive: false },
    })

    if (input.deliveryMode === 'WHOLE_CITY_FIXED' && input.deliveryCity) {
      await tx.deliveryZone.create({
        data: {
          tenantId,
          name: 'Toda a cidade',
          type: 'NEIGHBORHOOD',
          city: input.deliveryCity,
          state: input.deliveryState || null,
          price: input.deliveryCityFee ?? 0,
          neighborhoods: [],
          isActive: true,
        },
      })
    } else if (input.deliveryMode === 'BY_NEIGHBORHOOD' && input.neighborhoodRows?.length) {
      const byFee = new Map<number, NeighborhoodRow[]>()
      for (const row of input.neighborhoodRows) {
        if (!row.neighborhood.trim()) continue
        const key = Number(row.fee) || 0
        if (!byFee.has(key)) byFee.set(key, [])
        byFee.get(key)!.push(row)
      }
      for (const [fee, rows] of byFee.entries()) {
        const neighborhoods = rows.map((r) => r.neighborhood.trim())
        await tx.deliveryZone.create({
          data: {
            tenantId,
            name:
              neighborhoods.length === 1
                ? neighborhoods[0]
                : `Bairros R$${fee.toFixed(2).replace('.', ',')}`,
            type: 'NEIGHBORHOOD',
            city: input.deliveryCity || null,
            state: input.deliveryState || null,
            price: fee,
            neighborhoods,
            estimatedTime: rows[0]?.estimatedTime ? Number(rows[0].estimatedTime) : null,
            isActive: true,
          },
        })
      }
    }

    const patch = buildIntakeNotesPatch(input)
    const contact = await (tx as any).salesOnboardingContact.findUnique({
      where: { tenantId },
      select: { internalNotes: true, phone: true },
    })
    const { structured, freeformTail } = splitSalesContactInternalNotes(contact?.internalNotes)
    const next = { ...structured, ...patch }
    const noteStr = mergeSalesContactInternalNotes(next, freeformTail) ?? JSON.stringify(next)

    await (tx as any).salesOnboardingContact.upsert({
      where: { tenantId },
      create: {
        tenantId,
        phone: input.phone || contact?.phone || `pending_${tenantId}`,
        status: input.menu.source === 'ASSISTED' ? 'HUMAN_ASSIGNED' : 'PENDING',
        attempts: 0,
        internalNotes: noteStr,
      },
      update: {
        status: input.menu.source === 'ASSISTED' ? 'HUMAN_ASSIGNED' : undefined,
        internalNotes: noteStr,
        ...(input.phone ? { phone: input.phone } : {}),
      },
    })
  })

  if (input.phone) {
    const { mergeProspectQualIntoContact } = await import('@/lib/marketing/sales-prospect-session')
    void mergeProspectQualIntoContact(input.phone, tenantId).catch(() => null)
  }
}
