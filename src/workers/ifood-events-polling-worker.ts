/**
 * Worker PM2: polling iFood Events API (padrão 2s; homologação + fallback ao webhook).
 *
 * Uso na VPS:
 *   DATABASE_URL=... npx tsx src/workers/ifood-events-polling-worker.ts
 */
import 'dotenv/config'

import { prisma } from '@/lib/prisma/client'
import { runIfoodEventsPollingTick } from '@/lib/ifood/ifood-events-polling'

const POLL_MS = Number(process.env.IFOOD_EVENTS_POLL_MS || '2000')

let tickCount = 0

async function tick() {
  try {
    const stats = await runIfoodEventsPollingTick()
    tickCount += 1
    const shouldLog =
      stats.eventsReceived > 0 ||
      stats.errors.length > 0 ||
      tickCount % 20 === 0
    if (shouldLog) {
      console.log('[ifood-polling]', JSON.stringify(stats))
    }
  } catch (e) {
    console.error('[ifood-polling] tick failed', e)
  }
}

async function main() {
  console.log('[ifood-polling] iniciando intervalo=%dms', POLL_MS)
  const poll = setInterval(() => void tick(), POLL_MS)
  await tick()

  const shutdown = async () => {
    clearInterval(poll)
    await prisma.$disconnect()
    process.exit(0)
  }
  process.on('SIGINT', () => void shutdown())
  process.on('SIGTERM', () => void shutdown())
}

void main()
