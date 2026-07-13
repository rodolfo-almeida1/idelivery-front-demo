import { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { resolveTenantOrdersApiAuth } from '@/lib/tenant-app/orders-api-auth'

export async function GET(request: NextRequest) {
  try {
    const { ok, tenantId } = await resolveTenantOrdersApiAuth(request)

    if (!ok || !tenantId) {
      return new Response('Não autorizado', { status: 401 })
    }

    // Cria um stream SSE
    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder()

        // Envia dados iniciais
        const sendData = (data: any) => {
          try {
            const message = `data: ${JSON.stringify(data)}\n\n`
            controller.enqueue(encoder.encode(message))
          } catch (error) {
            console.error('Erro ao enviar dados SSE:', error)
          }
        }

        // Marca d'água por conexão: só notifica pedidos novos após abrir o stream (sem repetir antigos).
        let watermarkMs = Date.now()
        let panelSignalWatermarkMs = Date.now()

        const pollTick = async () => {
          try {
            const recentOrders = await prisma.order.findMany({
              where: {
                tenantId,
                createdAt: { gt: new Date(watermarkMs) },
              },
              take: 50,
              orderBy: { createdAt: 'asc' },
            })

            if (recentOrders.length > 0) {
              for (const o of recentOrders) {
                watermarkMs = Math.max(watermarkMs, o.createdAt.getTime())
              }
              sendData({
                type: 'new_order',
                orders: recentOrders,
              })
            }

            const recentSignals = await prisma.tenantPanelAttentionSignal.findMany({
              where: {
                tenantId,
                createdAt: { gt: new Date(panelSignalWatermarkMs) },
              },
              take: 30,
              orderBy: { createdAt: 'asc' },
              select: { id: true, kind: true, contactId: true, orderId: true, summary: true, createdAt: true },
            })

            if (recentSignals.length > 0) {
              for (const s of recentSignals) {
                panelSignalWatermarkMs = Math.max(panelSignalWatermarkMs, s.createdAt.getTime())
              }
              sendData({
                type: 'panel_attention',
                signals: recentSignals,
              })
            }
          } catch (error) {
            console.error('Erro no stream SSE:', error)
          }
        }

        void pollTick()
        const interval = setInterval(() => void pollTick(), 1000)

        // Limpa o intervalo quando a conexão é fechada
        request.signal.addEventListener('abort', () => {
          clearInterval(interval)
          try {
            controller.close()
          } catch (error) {
            // Ignora erros ao fechar
          }
        })
      },
    })

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    })
  } catch (error) {
    console.error('Erro ao criar stream SSE:', error)
    return new Response('Erro ao criar stream', { status: 500 })
  }
}

