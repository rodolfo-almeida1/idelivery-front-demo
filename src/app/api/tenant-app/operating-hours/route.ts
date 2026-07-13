import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'
import { DayOfWeek } from '@prisma/client'
import { mergePeriods, splitPeriods } from '@/lib/operating-hours/period-encoding'

const DAY_ORDER: DayOfWeek[] = [
  DayOfWeek.MONDAY,
  DayOfWeek.TUESDAY,
  DayOfWeek.WEDNESDAY,
  DayOfWeek.THURSDAY,
  DayOfWeek.FRIDAY,
  DayOfWeek.SATURDAY,
  DayOfWeek.SUNDAY,
]

export async function GET(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const hours = await prisma.operatingHours.findMany({
      where: { tenantId: auth.tenantId },
      orderBy: { dayOfWeek: 'asc' },
    })

    const byDay = new Map(hours.map((h) => [h.dayOfWeek, h]))
    const result = DAY_ORDER.map((day) => {
      const row = byDay.get(day)
      if (!row) {
        return {
          id: null,
          dayOfWeek: day,
          isOpen: false,
          deliveryEnabled: false,
          pickupEnabled: false,
          openTime: null,
          closeTime: null,
          openTime2: null,
          closeTime2: null,
          tenantId: auth.tenantId,
        }
      }
      const periods = splitPeriods(row.openTime, row.closeTime)
      return {
        id: row.id,
        dayOfWeek: day,
        isOpen: row.isOpen,
        deliveryEnabled: row.deliveryEnabled,
        pickupEnabled: row.pickupEnabled,
        tenantId: auth.tenantId,
        ...periods,
      }
    })

    return NextResponse.json({ hours: result })
  } catch (e) {
    console.error('[GET /api/tenant-app/operating-hours]', e)
    return NextResponse.json({ error: 'Erro ao carregar horários' }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const body = (await request.json().catch(() => ({}))) as {
      hours?: Array<{
        dayOfWeek: string
        isOpen: boolean
        deliveryEnabled?: boolean
        pickupEnabled?: boolean
        openTime?: string | null
        closeTime?: string | null
        openTime2?: string | null
        closeTime2?: string | null
      }>
    }

    if (!Array.isArray(body.hours)) {
      return NextResponse.json({ error: 'hours[] obrigatório' }, { status: 400 })
    }

    for (const h of body.hours) {
      if (!h.isOpen) continue
      const o1 = (h.openTime ?? '').trim()
      const c1 = (h.closeTime ?? '').trim()
      if (!o1 || !c1) {
        return NextResponse.json(
          { error: `No dia ${h.dayOfWeek}, informe abertura e fechamento do 1º turno.` },
          { status: 400 }
        )
      }
    }

    try {
      await prisma.$transaction(
        body.hours.map((h) => {
          let openTime: string | null = h.openTime?.trim() ?? null
          let closeTime: string | null = h.closeTime?.trim() ?? null
          if (h.isOpen) {
            const merged = mergePeriods(openTime, closeTime, h.openTime2, h.closeTime2)
            openTime = merged.openTime
            closeTime = merged.closeTime
          } else {
            openTime = null
            closeTime = null
          }
          return prisma.operatingHours.upsert({
            where: { tenantId_dayOfWeek: { tenantId: auth.tenantId, dayOfWeek: h.dayOfWeek as DayOfWeek } },
            create: {
              tenantId: auth.tenantId,
              dayOfWeek: h.dayOfWeek as DayOfWeek,
              isOpen: h.isOpen,
              deliveryEnabled: h.isOpen ? Boolean(h.deliveryEnabled ?? true) : false,
              pickupEnabled: h.isOpen ? Boolean(h.pickupEnabled ?? true) : false,
              openTime,
              closeTime,
            },
            update: {
              isOpen: h.isOpen,
              deliveryEnabled: h.isOpen ? Boolean(h.deliveryEnabled ?? true) : false,
              pickupEnabled: h.isOpen ? Boolean(h.pickupEnabled ?? true) : false,
              openTime,
              closeTime,
            },
          })
        })
      )
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Erro ao salvar horários'
      return NextResponse.json({ error: msg }, { status: 400 })
    }

    return NextResponse.json({ success: true })
  } catch (e) {
    console.error('[PUT /api/tenant-app/operating-hours]', e)
    return NextResponse.json({ error: 'Erro ao salvar horários' }, { status: 500 })
  }
}
