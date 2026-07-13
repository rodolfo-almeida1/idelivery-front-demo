import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'

export type IfoodWebhookEventRegistration =
  | { status: 'created' }
  | { status: 'pending_processing' }
  | { status: 'already_processed'; orderId: string | null }

/** Registra evento para processamento; idempotente (persist-before-ack + webhook). */
export async function registerIfoodWebhookEventForProcessing(args: {
  integrationId: string
  eventId: string
  rawPayload: unknown
}): Promise<IfoodWebhookEventRegistration | { status: 'error' }> {
  const eventId = args.eventId.trim()
  if (!eventId) return { status: 'error' }

  try {
    await prisma.ifoodWebhookEvent.create({
      data: {
        integrationId: args.integrationId,
        eventId,
        payload: args.rawPayload as object,
      },
    })
    return { status: 'created' }
  } catch (e: unknown) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const existing = await prisma.ifoodWebhookEvent.findFirst({
        where: { integrationId: args.integrationId, eventId },
        select: { processedAt: true, orderId: true },
      })
      if (existing?.processedAt) {
        return { status: 'already_processed', orderId: existing.orderId ?? null }
      }
      return { status: 'pending_processing' }
    }
    console.warn('[ifood:persist] falha ao registrar evento', eventId, e)
    return { status: 'error' }
  }
}

/** Persiste evento bruto antes do ACK (boas práticas iFood + idempotência). */
export async function persistIfoodEventBeforeAck(args: {
  integrationId: string
  eventId: string
  rawPayload: unknown
}): Promise<boolean> {
  const reg = await registerIfoodWebhookEventForProcessing(args)
  return reg.status !== 'error'
}

export async function persistIfoodPollRawItems(args: {
  integrationId: string
  rawItems: unknown[]
}): Promise<number> {
  let persisted = 0
  for (const row of args.rawItems) {
    if (row === null || typeof row !== 'object' || Array.isArray(row)) continue
    const eventId = String((row as Record<string, unknown>).id ?? '').trim()
    if (!eventId) continue
    const ok = await persistIfoodEventBeforeAck({
      integrationId: args.integrationId,
      eventId,
      rawPayload: row,
    })
    if (ok) persisted += 1
  }
  return persisted
}
