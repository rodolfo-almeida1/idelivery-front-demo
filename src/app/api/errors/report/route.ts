import { NextRequest, NextResponse } from 'next/server'
import { errorTracker } from '@/lib/monitoring/error-tracker'
import { logger } from '@/lib/monitoring/logger'

/**
 * Endpoint para reportar erros do frontend
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { error, errorInfo, url, userAgent } = body

    // Log do erro
    logger.error('Erro reportado do frontend', new Error(error.message), {
      errorInfo,
      url,
      userAgent,
    })

    // Envia para error tracker
    errorTracker.captureException(new Error(error.message), {
      stack: error.stack,
      componentStack: errorInfo?.componentStack,
      url,
      userAgent,
    })

    return NextResponse.json({ success: true })
  } catch (error: any) {
    logger.error('Erro ao processar report de erro', error)
    return NextResponse.json({ success: false }, { status: 500 })
  }
}
