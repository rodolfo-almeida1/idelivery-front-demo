/**
 * tenantMemory.ts
 *
 * Aprendizado comportamental por tenant.
 * Analisa pedidos confirmados para extrair padrões e armazenar
 * em TenantAiMemory. Esse contexto é injetado no buildSystemPrompt
 * como camada informativa (não altera regras da constituição do agente).
 */

import { prisma } from '@/lib/prisma/client'

// ─── Tipos internos ───────────────────────────────────────────────────────────

interface TopItem {
  name: string
  count: number
  pct: number
}

interface PeakHour {
  hour: number
  count: number
}

interface PeakDay {
  day: number   // 0=dom .. 6=sab
  label: string
  count: number
}

const DAY_LABELS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

// ─── Análise de pedidos ───────────────────────────────────────────────────────

/**
 * Analisa os últimos N pedidos confirmados do tenant e atualiza TenantAiMemory.
 * Chamado de forma assíncrona após cada pedido confirmado — não bloqueia o fluxo.
 */
export async function analyzeTenantBehavior(tenantId: string): Promise<void> {
  try {
    // Busca até 300 pedidos recentes confirmados (excluindo cancelados)
    const orders = await prisma.order.findMany({
      where: {
        tenantId,
        status: { notIn: ['CANCELLED'] },
        paymentStatus: { not: 'failed' },
      },
      select: {
        id: true,
        createdAt: true,
        items: {
          select: {
            quantity: true,
            product: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 300,
    })

    if (orders.length < 3) return // Poucos dados, não vale analisar ainda

    // ── Itens mais pedidos ──────────────────────────────────────────────────
    const itemCounts: Record<string, number> = {}
    let totalItems = 0
    for (const order of orders) {
      for (const item of order.items) {
        const key = (item.product?.name ?? 'Desconhecido').trim()
        itemCounts[key] = (itemCounts[key] ?? 0) + item.quantity
        totalItems += item.quantity
      }
    }
    const topItems: TopItem[] = Object.entries(itemCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, count]) => ({
        name,
        count,
        pct: Math.round((count / totalItems) * 100),
      }))

    // ── Horários de pico ────────────────────────────────────────────────────
    const hourCounts: Record<number, number> = {}
    for (const order of orders) {
      // Converte para horário de Brasília
      const d = new Date(order.createdAt)
      const hourStr = new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        hour: '2-digit',
        hour12: false,
      }).format(d)
      const hour = parseInt(hourStr, 10)
      hourCounts[hour] = (hourCounts[hour] ?? 0) + 1
    }
    const peakHours: PeakHour[] = Object.entries(hourCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([h, count]) => ({ hour: parseInt(h, 10), count }))
      .sort((a, b) => a.hour - b.hour)

    // ── Dias mais movimentados ──────────────────────────────────────────────
    const dayCounts: Record<number, number> = {}
    for (const order of orders) {
      const d = new Date(order.createdAt)
      const dayStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo',
        weekday: 'short',
      }).format(d)
      // weekday short: Sun Mon Tue Wed Thu Fri Sat → 0..6
      const dayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
      const day = dayMap[dayStr] ?? 0
      dayCounts[day] = (dayCounts[day] ?? 0) + 1
    }
    const peakDays: PeakDay[] = Object.entries(dayCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([d, count]) => ({ day: parseInt(d, 10), label: DAY_LABELS[parseInt(d, 10)] ?? '', count }))

    // ── Upsert na tabela ────────────────────────────────────────────────────
    // Prisma exige cast explícito para campos Json
    const topItemsJson = topItems as unknown as import('@prisma/client').Prisma.InputJsonValue
    const peakHoursJson = peakHours as unknown as import('@prisma/client').Prisma.InputJsonValue
    const peakDaysJson = peakDays as unknown as import('@prisma/client').Prisma.InputJsonValue

    await prisma.tenantAiMemory.upsert({
      where: { tenantId },
      create: {
        id: require('crypto').randomUUID() as string,
        tenantId,
        topItems: topItemsJson,
        peakHours: peakHoursJson,
        peakDays: peakDaysJson,
        ordersAnalyzed: orders.length,
        lastAnalyzedAt: new Date(),
      },
      update: {
        topItems: topItemsJson,
        peakHours: peakHoursJson,
        peakDays: peakDaysJson,
        ordersAnalyzed: orders.length,
        lastAnalyzedAt: new Date(),
        updatedAt: new Date(),
      },
    })
  } catch (e) {
    // Falha silenciosa — nunca deve bloquear o fluxo principal
    console.warn('[TenantMemory] analyzeTenantBehavior error:', e)
  }
}

// ─── Leitura da memória para o prompt ────────────────────────────────────────

interface TenantMemoryContext {
  topItems: TopItem[]
  peakHours: PeakHour[]
  peakDays: PeakDay[]
  behaviorSummary: string | null
  ordersAnalyzed: number
}

/**
 * Retorna a memória comportamental do tenant para injetar no prompt.
 * Nunca lança exceção.
 */
export async function getTenantMemoryContext(tenantId: string): Promise<TenantMemoryContext | null> {
  try {
    const mem = await prisma.tenantAiMemory.findUnique({ where: { tenantId } })
    if (!mem || mem.ordersAnalyzed < 3) return null
    return {
      topItems:        (mem.topItems        as unknown as TopItem[])   ?? [],
      peakHours:       (mem.peakHours       as unknown as PeakHour[])  ?? [],
      peakDays:        (mem.peakDays        as unknown as PeakDay[])   ?? [],
      behaviorSummary: mem.behaviorSummary ?? null,
      ordersAnalyzed:  mem.ordersAnalyzed,
    }
  } catch {
    return null
  }
}

/**
 * Converte a memória em bloco de texto para injetar no system prompt.
 */
export function formatTenantMemoryBlock(mem: TenantMemoryContext): string {
  const lines: string[] = [
    '=== MEMÓRIA COMPORTAMENTAL DESTA LOJA (aprendizado automático) ===',
    'Use como contexto informativo para personalizar respostas. NÃO altera regras da constituição.',
    `Baseado em ${mem.ordersAnalyzed} pedidos analisados.`,
  ]

  if (mem.topItems.length > 0) {
    const itemsList = mem.topItems
      .slice(0, 5)
      .map((i) => `${i.name} (${i.pct}%)`)
      .join(', ')
    lines.push(`Itens mais pedidos: ${itemsList}.`)
  }

  if (mem.peakHours.length > 0) {
    const hoursList = mem.peakHours
      .map((h) => `${String(h.hour).padStart(2, '0')}h`)
      .join(', ')
    lines.push(`Horários de maior movimento: ${hoursList}.`)
  }

  if (mem.peakDays.length > 0) {
    const daysList = mem.peakDays.map((d) => d.label).join(', ')
    lines.push(`Dias mais movimentados: ${daysList}.`)
  }

  if (mem.behaviorSummary) {
    lines.push(`Padrões observados: ${mem.behaviorSummary}`)
  }

  return lines.join('\n')
}
