import { NextRequest, NextResponse } from 'next/server'
import { UserRole, AuditAction } from '@prisma/client'
import { getSessionWithEffectiveTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { getBusinessWorkflow } from '@/lib/workflows/business-workflows'
import { createAuditLog } from '@/lib/utils/audit'
import {
  isValidOnboardingHowHeard,
  isValidOnboardingRevenue,
  isValidOnboardingSegment,
  isValidOnboardingTeamSize,
} from '@/lib/onboarding/store-onboarding-options'
import {
  mergeSalesContactInternalNotes,
  splitSalesContactInternalNotes,
} from '@/lib/marketing/sales-contact-internal-notes'
import { isValidStoreCoordinates } from '@/lib/delivery/geocode-address'

const DEFAULT_DAYS = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
] as const

function cleanStr(value: unknown, max = 200): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  return trimmed.slice(0, max)
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithEffectiveTenant()
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({})) as Record<string, unknown>

    const businessType = body.businessType
    if (!isValidOnboardingSegment(businessType)) {
      return NextResponse.json({ error: 'Selecione o segmento do negócio.' }, { status: 400 })
    }
    if (!isValidOnboardingRevenue(body.monthlyRevenue)) {
      return NextResponse.json({ error: 'Selecione o faturamento mensal.' }, { status: 400 })
    }
    if (!isValidOnboardingTeamSize(body.teamSize)) {
      return NextResponse.json({ error: 'Selecione o tamanho da equipe.' }, { status: 400 })
    }
    if (!isValidOnboardingHowHeard(body.howHeard)) {
      return NextResponse.json({ error: 'Selecione como conheceu a iDelivery.' }, { status: 400 })
    }

    const storeStreet = cleanStr(body.storeStreet, 300)
    const storeCity = cleanStr(body.storeCity, 120)
    const storeState = cleanStr(body.storeState, 2)
    const storeNumber = cleanStr(body.storeNumber, 30)
    if (!storeStreet || !storeCity || !storeState || !storeNumber) {
      return NextResponse.json(
        { error: 'Informe o endereço completo com número, cidade e estado.' },
        { status: 400 }
      )
    }

    const storeComplement = cleanStr(body.storeComplement, 120)
    const storeNeighborhood = cleanStr(body.storeNeighborhood, 120)
    const storeZipCode = cleanStr(body.storeZipCode, 12)
    const referralCode = cleanStr(body.referralCode, 40)?.toUpperCase() ?? null

    const lat = typeof body.storeLatitude === 'number' ? body.storeLatitude : Number(body.storeLatitude)
    const lng = typeof body.storeLongitude === 'number' ? body.storeLongitude : Number(body.storeLongitude)
    const hasCoords = isValidStoreCoordinates(lat, lng)

    const workflow = getBusinessWorkflow(businessType)
    const now = new Date().toISOString()

    const tenant = await prisma.$transaction(async (tx) => {
      const updated = await tx.tenant.update({
        where: { id: tenantId },
        data: {
          businessType,
          onboardingCompleted: true,
          onboardingMonthlyRevenue: body.monthlyRevenue as string,
          onboardingTeamSize: body.teamSize as string,
          onboardingHowHeard: body.howHeard as string,
          onboardingReferralCode: referralCode,
          onboardingSurveyCompletedAt: new Date(now),
          kitchenEnabled: workflow.requiresKitchen,
          kitchenMode: workflow.defaultKitchenMode,
          defaultPreparationTime: 15,
          defaultEstimatedDeliveryMinutes: 45,
          menuShowStoreAddress: true,
          storeStreet,
          storeNumber,
          storeComplement,
          storeNeighborhood,
          storeCity,
          storeState,
          storeZipCode,
          ...(hasCoords ? { storeLatitude: lat, storeLongitude: lng } : {}),
        },
      })

      for (const dayOfWeek of DEFAULT_DAYS) {
        await tx.operatingHours.upsert({
          where: { tenantId_dayOfWeek: { tenantId, dayOfWeek } },
          create: {
            tenantId,
            dayOfWeek,
            isOpen: true,
            openTime: '08:00',
            closeTime: '22:00',
          },
          update: {
            isOpen: true,
            openTime: '08:00',
            closeTime: '22:00',
          },
        })
      }

      const owner = await tx.user.findFirst({
        where: { tenantId, role: UserRole.TENANT_OWNER },
        select: { id: true },
      })
      if (owner) {
        const fullAddress = [storeStreet, storeNumber, storeNeighborhood, storeCity, storeState]
          .filter(Boolean)
          .join(', ')
        await tx.user.update({
          where: { id: owner.id },
          data: {
            address: fullAddress,
            city: storeCity,
            state: storeState,
          },
        })
      }

      const surveyPatch = {
        simpleOnboardingVersion: '1',
        simpleOnboardingCompletedAt: now,
        businessType: businessType as string,
        monthlyRevenue: body.monthlyRevenue as string,
        teamSize: body.teamSize as string,
        howHeard: body.howHeard as string,
        referralCodeAtOnboarding: referralCode,
        storeCity,
        storeState,
      }

      const contactPhone = updated.phone?.trim() || ''
      if (contactPhone) {
        const existingContact = await tx.salesOnboardingContact.findUnique({
          where: { tenantId },
          select: { internalNotes: true },
        })
        const { structured, freeformTail } = splitSalesContactInternalNotes(existingContact?.internalNotes)
        await tx.salesOnboardingContact.upsert({
          where: { tenantId },
          create: {
            tenantId,
            phone: contactPhone,
            internalNotes: mergeSalesContactInternalNotes({ ...structured, ...surveyPatch }, freeformTail),
          },
          update: {
            phone: contactPhone,
            internalNotes: mergeSalesContactInternalNotes({ ...structured, ...surveyPatch }, freeformTail),
          },
        })
      }

      const acquisition = await tx.tenantAcquisition.findUnique({
        where: { tenantId },
        select: { id: true, rawParams: true },
      })
      if (acquisition) {
        const prev =
          acquisition.rawParams && typeof acquisition.rawParams === 'object' && !Array.isArray(acquisition.rawParams)
            ? (acquisition.rawParams as Record<string, unknown>)
            : {}
        await tx.tenantAcquisition.update({
          where: { id: acquisition.id },
          data: {
            rawParams: { ...prev, onboardingSurvey: surveyPatch },
          },
        })
      } else {
        await tx.tenantAcquisition.create({
          data: {
            tenantId,
            rawParams: { onboardingSurvey: surveyPatch },
          },
        })
      }

      if (referralCode) {
        const affiliate = await tx.affiliateProfile.findFirst({
          where: { code: referralCode, isActive: true },
          include: { user: { select: { isActive: true, id: true } } },
        })
        if (affiliate?.user?.isActive) {
          const current = await tx.tenant.findUnique({
            where: { id: tenantId },
            select: { referredByUserId: true },
          })
          if (!current?.referredByUserId) {
            await tx.tenant.update({
              where: { id: tenantId },
              data: { referredByUserId: affiliate.userId },
            })
          }
        }
      }

      return updated
    })

    await createAuditLog({
      action: AuditAction.CREATE,
      entityType: 'TENANT_SIGNUP',
      entityId: tenant.id,
      tenantId: tenant.id,
      userId: session.user.id,
      notes: `Lojista '${tenant.name}' concluiu onboarding simplificado.`,
    })

    return NextResponse.json({
      success: true,
      redirectTo: '/tenant-dashboard',
    })
  } catch (error: unknown) {
    console.error('[onboarding/simple-complete]', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro ao salvar dados.' },
      { status: 500 }
    )
  }
}
