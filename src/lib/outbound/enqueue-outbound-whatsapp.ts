import { prisma } from '@/lib/prisma/client'
import type { OrderStatus } from '@prisma/client'
import IORedis from 'ioredis'

const CHANNEL_STATUS = 'WHATSAPP_ORDER_STATUS'
const CHANNEL_CREATED = 'WHATSAPP_ORDER_CREATED'

/** Canal Redis opcional para “acordar” o worker sem esperar o próximo poll. */
export const OUTBOUND_WHATSAPP_PUB_SUB = 'idelivery:outbound:whatsapp'

let pub: IORedis | null = null

function getRedisPublisher(): IORedis | null {
  const url = process.env.REDIS_URL?.trim()
  if (!url) return null
  if (!pub) {
    pub = new IORedis(url, { maxRetriesPerRequest: null })
    pub.on('error', (e) => console.warn('[outbound-redis-pub]', e.message))
  }
  return pub
}

function wakeWorker(jobId: string) {
  void getRedisPublisher()?.publish(OUTBOUND_WHATSAPP_PUB_SUB, jobId).catch(() => {})
}

export async function enqueueWhatsappOrderStatusNotification(args: {
  tenantId: string
  orderId: string
  status: OrderStatus
}): Promise<void> {
  const idempotencyKey = `wa:status:${args.orderId}:${args.status}`
  try {
    const row = await prisma.outboundIntegrationJob.create({
      data: {
        tenantId: args.tenantId,
        orderId: args.orderId,
        channel: CHANNEL_STATUS,
        payload: { status: args.status },
        priority: 10,
        idempotencyKey,
        status: 'PENDING',
        maxAttempts: 8,
      },
    })
    wakeWorker(row.id)
  } catch (e: unknown) {
    if (typeof e === 'object' && e !== null && 'code' in e && (e as { code?: string }).code === 'P2002') return
    throw e
  }
}

export async function enqueueWhatsappOrderCreatedNotification(args: { tenantId: string; orderId: string }): Promise<void> {
  const idempotencyKey = `wa:created:${args.orderId}`
  try {
    const row = await prisma.outboundIntegrationJob.create({
      data: {
        tenantId: args.tenantId,
        orderId: args.orderId,
        channel: CHANNEL_CREATED,
        payload: {},
        priority: 5,
        idempotencyKey,
        status: 'PENDING',
        maxAttempts: 8,
      },
    })
    wakeWorker(row.id)
  } catch (e: unknown) {
    if (typeof e === 'object' && e !== null && 'code' in e && (e as { code?: string }).code === 'P2002') return
    throw e
  }
}
