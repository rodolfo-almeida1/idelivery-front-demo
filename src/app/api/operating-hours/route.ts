import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { DayOfWeek } from '@prisma/client'
import {
  mergeIntervals,
  mergePeriods,
  splitIntervals,
  splitPeriods,
  type TimeInterval,
} from '@/lib/operating-hours/period-encoding'

// Função para converter número (0-6) para enum DayOfWeek
function numberToDayOfWeek(num: number): DayOfWeek {
  const days: DayOfWeek[] = [
    'SUNDAY',    // 0
    'MONDAY',    // 1
    'TUESDAY',   // 2
    'WEDNESDAY', // 3
    'THURSDAY',  // 4
    'FRIDAY',    // 5
    'SATURDAY',  // 6
  ]
  return days[num]
}

// Função para converter enum DayOfWeek para número
function dayOfWeekToNumber(day: DayOfWeek): number {
  const dayMap: Record<DayOfWeek, number> = {
    'SUNDAY': 0,
    'MONDAY': 1,
    'TUESDAY': 2,
    'WEDNESDAY': 3,
    'THURSDAY': 4,
    'FRIDAY': 5,
    'SATURDAY': 6,
  }
  return dayMap[day] ?? 0
}

function resolveMergedPeriods(
  isOpen: boolean,
  body: {
    intervals?: TimeInterval[]
    openTime?: string | null
    closeTime?: string | null
    openTime2?: string | null
    closeTime2?: string | null
  }
) {
  if (!isOpen) {
    return { openTime: null, closeTime: null }
  }
  if (Array.isArray(body.intervals) && body.intervals.length > 0) {
    return mergeIntervals(body.intervals)
  }
  return mergePeriods(
    body.openTime ?? null,
    body.closeTime ?? null,
    body.openTime2 ?? null,
    body.closeTime2 ?? null
  )
}

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json(
        { error: 'Não autorizado' },
        { status: 401 }
      )
    }

    const hours = await prisma.operatingHours.findMany({
      where: {
        tenantId,
      },
      orderBy: {
        dayOfWeek: 'asc',
      },
    })

    // Converte enum DayOfWeek para número para compatibilidade com o frontend
    const convertedHours = hours.map((h) => {
      const periods = splitPeriods(h.openTime, h.closeTime)
      const intervals = splitIntervals(h.openTime, h.closeTime)
      return {
        ...h,
        dayOfWeek: dayOfWeekToNumber(h.dayOfWeek),
        intervals,
        ...periods,
      }
    })

    return NextResponse.json({ hours: convertedHours })
  } catch (error) {
    console.error('Error fetching operating hours:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar horários' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json(
        { error: 'Não autorizado' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const {
      dayOfWeek,
      isOpen,
      openTime,
      closeTime,
      openTime2,
      closeTime2,
      intervals: intervalsBody,
      deliveryEnabled,
      pickupEnabled,
    } = body

    if (dayOfWeek === undefined || dayOfWeek === null) {
      return NextResponse.json(
        { error: 'Dia da semana é obrigatório' },
        { status: 400 }
      )
    }

    // Converte número para enum DayOfWeek
    const dayOfWeekNum = typeof dayOfWeek === 'string' ? parseInt(dayOfWeek) : dayOfWeek
    if (dayOfWeekNum < 0 || dayOfWeekNum > 6) {
      return NextResponse.json(
        { error: 'Dia da semana inválido (deve ser 0-6)' },
        { status: 400 }
      )
    }
    const dayOfWeekEnum = numberToDayOfWeek(dayOfWeekNum)
    
    // Verifica se já existe
    const existing = await prisma.operatingHours.findFirst({
      where: {
        tenantId,
        dayOfWeek: dayOfWeekEnum,
      },
    })

    const mergedPeriods = resolveMergedPeriods(Boolean(isOpen), {
      intervals: intervalsBody,
      openTime,
      closeTime,
      openTime2,
      closeTime2,
    })

    if (existing) {
      // Atualiza
      const updated = await prisma.operatingHours.update({
        where: { id: existing.id },
        data: {
          isOpen,
          deliveryEnabled: isOpen ? Boolean(deliveryEnabled ?? true) : false,
          pickupEnabled: isOpen ? Boolean(pickupEnabled ?? true) : false,
          openTime: mergedPeriods.openTime,
          closeTime: mergedPeriods.closeTime,
        },
      })
      // Converte enum DayOfWeek para número na resposta
      const periods = splitPeriods(updated.openTime, updated.closeTime)
      const convertedUpdated = {
        ...updated,
        dayOfWeek: dayOfWeekToNumber(updated.dayOfWeek),
        intervals: splitIntervals(updated.openTime, updated.closeTime),
        ...periods,
      }
      return NextResponse.json({ hours: convertedUpdated }, { status: 200 })
    } else {
      // Cria novo
      const created = await prisma.operatingHours.create({
        data: {
          tenantId,
          dayOfWeek: dayOfWeekEnum,
          isOpen,
          deliveryEnabled: isOpen ? Boolean(deliveryEnabled ?? true) : false,
          pickupEnabled: isOpen ? Boolean(pickupEnabled ?? true) : false,
          openTime: mergedPeriods.openTime,
          closeTime: mergedPeriods.closeTime,
        },
      })
      // Converte enum DayOfWeek para número na resposta
      const periods = splitPeriods(created.openTime, created.closeTime)
      const convertedCreated = {
        ...created,
        dayOfWeek: dayOfWeekToNumber(created.dayOfWeek),
        intervals: splitIntervals(created.openTime, created.closeTime),
        ...periods,
      }
      return NextResponse.json({ hours: convertedCreated }, { status: 201 })
    }
  } catch (error: any) {
    console.error('Error creating/updating operating hours:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao salvar horários' },
      { status: 500 }
    )
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json(
        { error: 'Não autorizado' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const {
      dayOfWeek,
      isOpen,
      openTime,
      closeTime,
      openTime2,
      closeTime2,
      intervals: intervalsBody,
      deliveryEnabled,
      pickupEnabled,
    } = body

    if (dayOfWeek === undefined || dayOfWeek === null) {
      return NextResponse.json(
        { error: 'Dia da semana é obrigatório' },
        { status: 400 }
      )
    }

    // Converte número para enum DayOfWeek
    const dayOfWeekNum = typeof dayOfWeek === 'string' ? parseInt(dayOfWeek) : dayOfWeek
    if (dayOfWeekNum < 0 || dayOfWeekNum > 6) {
      return NextResponse.json(
        { error: 'Dia da semana inválido (deve ser 0-6)' },
        { status: 400 }
      )
    }
    const dayOfWeekEnum = numberToDayOfWeek(dayOfWeekNum)
    
    const existing = await prisma.operatingHours.findFirst({
      where: {
        tenantId,
        dayOfWeek: dayOfWeekEnum,
      },
    })

    if (!existing) {
      return NextResponse.json(
        { error: 'Horário não encontrado' },
        { status: 404 }
      )
    }

    const mergedPeriods = resolveMergedPeriods(Boolean(isOpen), {
      intervals: intervalsBody,
      openTime,
      closeTime,
      openTime2,
      closeTime2,
    })

    const updated = await prisma.operatingHours.update({
      where: { id: existing.id },
      data: {
        isOpen,
        deliveryEnabled: isOpen ? Boolean(deliveryEnabled ?? true) : false,
        pickupEnabled: isOpen ? Boolean(pickupEnabled ?? true) : false,
        openTime: mergedPeriods.openTime,
        closeTime: mergedPeriods.closeTime,
      },
    })

    // Converte enum DayOfWeek para número na resposta
    const periods = splitPeriods(updated.openTime, updated.closeTime)
    const convertedUpdated = {
      ...updated,
      dayOfWeek: dayOfWeekToNumber(updated.dayOfWeek),
      intervals: splitIntervals(updated.openTime, updated.closeTime),
      ...periods,
    }
    return NextResponse.json({ hours: convertedUpdated })
  } catch (error: any) {
    console.error('Error updating operating hours:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao atualizar horários' },
      { status: 500 }
    )
  }
}

