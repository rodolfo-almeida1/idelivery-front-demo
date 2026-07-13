import { NextResponse } from 'next/server'
import { whatsappBotCircuitBreaker, openAICircuitBreaker } from '@/lib/resilience/circuit-breaker'
import { logger } from '@/lib/monitoring/logger'

/**
 * Endpoint de status do sistema
 * Retorna status de circuit breakers, health checks, etc
 */
export async function GET() {
  try {
    const circuitBreakers = {
      whatsappBot: whatsappBotCircuitBreaker.getStats(),
      openAI: openAICircuitBreaker.getStats(),
    }

    return NextResponse.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      circuitBreakers,
      uptime: process.uptime(),
      memory: {
        used: process.memoryUsage().heapUsed,
        total: process.memoryUsage().heapTotal,
        external: process.memoryUsage().external,
      },
    })
  } catch (error: any) {
    logger.error('Erro ao obter status do sistema', error)
    return NextResponse.json(
      { error: 'Erro ao obter status' },
      { status: 500 }
    )
  }
}
