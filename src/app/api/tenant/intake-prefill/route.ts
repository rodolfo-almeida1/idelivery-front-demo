import { NextResponse } from 'next/server'
import { getSessionWithEffectiveTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { splitPeriods } from '@/lib/operating-hours/period-encoding'
import { splitSalesContactInternalNotes } from '@/lib/marketing/sales-contact-internal-notes'

export async function GET() {
  try {
    const { session, tenantId } = await getSessionWithEffectiveTenant()
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
    }

    const [tenant, owner, hours, zones, contact] = await Promise.all([
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
          id: true,
          name: true,
          slug: true,
          email: true,
          phone: true,
          logo: true,
          businessType: true,
          defaultPreparationTime: true,
          defaultEstimatedDeliveryMinutes: true,
          deliveryEnabled: true,
          pickupEnabled: true,
        },
      }),
      prisma.user.findFirst({
        where: { tenantId, role: 'TENANT_OWNER' },
        select: { name: true, email: true, phone: true, address: true, city: true, state: true },
      }),
      prisma.operatingHours.findMany({
        where: { tenantId },
        orderBy: { dayOfWeek: 'asc' },
      }),
      prisma.deliveryZone.findMany({
        where: { tenantId, isActive: true },
        orderBy: { createdAt: 'asc' },
      }),
      (prisma as any).salesOnboardingContact.findUnique({
        where: { tenantId },
        select: { internalNotes: true },
      }),
    ])

    if (!tenant) {
      return NextResponse.json({ error: 'Loja não encontrada.' }, { status: 404 })
    }

    const { structured } = splitSalesContactInternalNotes(contact?.internalNotes)
    const trialIntakeSubmittedAt =
      typeof structured.trialIntakeSubmittedAt === 'string' ? structured.trialIntakeSubmittedAt : null

    let deliveryMode: 'WHOLE_CITY_FIXED' | 'BY_NEIGHBORHOOD' | 'PICKUP_ONLY' = tenant.deliveryEnabled
      ? 'WHOLE_CITY_FIXED'
      : 'PICKUP_ONLY'
    let deliveryCityFee = 0
    const neighborhoodRows: Array<{ neighborhood: string; fee: number; estimatedTime: number | null }> = []

    if (!tenant.deliveryEnabled) {
      deliveryMode = 'PICKUP_ONLY'
    } else if (zones.length === 1 && (!zones[0].neighborhoods || (zones[0].neighborhoods as string[]).length === 0)) {
      deliveryMode = 'WHOLE_CITY_FIXED'
      deliveryCityFee = zones[0].price
    } else if (zones.length > 0) {
      deliveryMode = 'BY_NEIGHBORHOOD'
      for (const z of zones) {
        const hoods = Array.isArray(z.neighborhoods) ? (z.neighborhoods as string[]) : []
        if (hoods.length === 0) {
          neighborhoodRows.push({
            neighborhood: z.name,
            fee: z.price,
            estimatedTime: z.estimatedTime,
          })
        } else {
          for (const n of hoods) {
            neighborhoodRows.push({
              neighborhood: n,
              fee: z.price,
              estimatedTime: z.estimatedTime,
            })
          }
        }
      }
    }

    if (typeof structured.deliveryMode === 'string') {
      deliveryMode = structured.deliveryMode as typeof deliveryMode
    }

    return NextResponse.json({
      ownerName: owner?.name || session.user.name || '',
      email: owner?.email || tenant.email || session.user.email || '',
      phone: owner?.phone || tenant.phone || '',
      storeName: tenant.name,
      businessType: tenant.businessType || '',
      logo: tenant.logo || '',
      address: owner?.address || '',
      city: owner?.city || zones[0]?.city || '',
      state: owner?.state || zones[0]?.state || '',
      defaultPreparationTime: tenant.defaultPreparationTime ?? 15,
      defaultEstimatedDeliveryMinutes: tenant.defaultEstimatedDeliveryMinutes ?? 45,
      operatingHours: hours.map((h) => {
        const periods = splitPeriods(h.openTime, h.closeTime)
        return {
          dayOfWeek: h.dayOfWeek,
          isOpen: h.isOpen,
          openTime: periods.openTime || '08:00',
          closeTime: periods.closeTime || '22:00',
          openTime2: periods.openTime2 || '',
          closeTime2: periods.closeTime2 || '',
          twoShifts: Boolean(periods.openTime2 && periods.closeTime2),
        }
      }),
      deliveryMode,
      deliveryCityFee,
      neighborhoodRows,
      trialIntakeSubmittedAt,
      onboardingMode: structured.onboardingMode || null,
    })
  } catch (error: any) {
    console.error('[tenant/intake-prefill]', error)
    return NextResponse.json({ error: error?.message || 'Erro ao carregar dados.' }, { status: 500 })
  }
}
