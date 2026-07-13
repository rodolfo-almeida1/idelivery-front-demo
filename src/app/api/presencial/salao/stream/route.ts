import { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { getSalaoSnapshotVersion } from '@/lib/presencial/build-salao-snapshot'
import { requirePresencialEnabled } from '@/lib/presencial/presencial-api-access'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const gate = await requirePresencialEnabled(request)
    if (!gate.ok) {
      return new Response('Não autorizado', { status: 401 })
    }

    const tenantId = gate.access.tenantId
    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder()
        let lastVersion = ''
        let stopped = false

        const send = (data: object) => {
          if (stopped) return
          try {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`))
          } catch {
            stopped = true
          }
        }

        const tick = async () => {
          if (stopped) return
          try {
            const version = await getSalaoSnapshotVersion(prisma, tenantId)
            if (version !== lastVersion) {
              lastVersion = version
              send({ type: 'salao_changed', version })
            }
          } catch (error) {
            console.error('[salao/stream]', error)
          }
        }

        await tick()
        const interval = setInterval(() => void tick(), 2000)

        request.signal.addEventListener('abort', () => {
          stopped = true
          clearInterval(interval)
          try {
            controller.close()
          } catch {
            /* ignore */
          }
        })
      },
    })

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    })
  } catch (error) {
    console.error('[salao/stream GET]', error)
    return new Response('Erro ao criar stream', { status: 500 })
  }
}
