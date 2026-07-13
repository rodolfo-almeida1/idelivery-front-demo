/**
 * Worker PM2: fila de WhatsApp (outbox) + wake opcional via Redis pub/sub.
 *
 * Uso na VPS:
 *   REDIS_URL=redis://127.0.0.1:6379/0 DATABASE_URL=... npx tsx src/workers/outbound-whatsapp-worker.ts
 *
 * Carrega `.env` do cwd (PM2 `cwd` = diretório do app na VPS).
 */
import 'dotenv/config'

import IORedis from 'ioredis'
import { prisma } from '@/lib/prisma/client'
import {
  claimNextOutboundJob,
  processOutboundIntegrationJob,
  claimOutboundJobById,
} from '@/lib/outbound/process-outbound-whatsapp-job'
import { OUTBOUND_WHATSAPP_PUB_SUB } from '@/lib/outbound/enqueue-outbound-whatsapp'

const POLL_MS = Number(process.env.OUTBOUND_WORKER_POLL_MS || '1800')

async function tick() {
  for (let i = 0; i < 8; i++) {
    const id = await claimNextOutboundJob()
    if (!id) break
    await processOutboundIntegrationJob(id)
  }
}

async function main() {
  console.log('[outbound-whatsapp-worker] iniciando poll=%dms', POLL_MS)

  const url = process.env.REDIS_URL?.trim()
  let sub: IORedis | null = null
  if (url) {
    sub = new IORedis(url, { maxRetriesPerRequest: null })
    sub.on('error', (e) => console.warn('[outbound-whatsapp-worker] redis', e.message))
    sub.subscribe(OUTBOUND_WHATSAPP_PUB_SUB, (err) => {
      if (err) console.warn('[outbound-whatsapp-worker] subscribe', err.message)
    })
    sub.on('message', (_ch, jobId) => {
      if (typeof jobId === 'string' && jobId.length > 0) {
        void (async () => {
          const ok = await claimOutboundJobById(jobId)
          if (ok) await processOutboundIntegrationJob(jobId)
        })()
      }
    })
    console.log('[outbound-whatsapp-worker] redis pub/sub ativo (%s)', OUTBOUND_WHATSAPP_PUB_SUB)
  } else {
    console.log('[outbound-whatsapp-worker] REDIS_URL ausente — só polling (ok para começar)')
  }

  const poll = setInterval(() => void tick(), POLL_MS)
  await tick()

  const shutdown = async () => {
    clearInterval(poll)
    await sub?.quit().catch(() => {})
    await prisma.$disconnect()
    process.exit(0)
  }
  process.on('SIGINT', () => void shutdown())
  process.on('SIGTERM', () => void shutdown())
}

main().catch((e) => {
  console.error('[outbound-whatsapp-worker] fatal', e)
  process.exit(1)
})
