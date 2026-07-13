/**
 * Graceful Shutdown
 * Encerra aplicação de forma segura, finalizando conexões e processos
 */

import { prisma } from '@/lib/prisma/client'
import { logger } from '@/lib/monitoring/logger'

let shutdownInProgress = false

export function setupGracefulShutdown() {
  const signals: NodeJS.Signals[] = ['SIGTERM', 'SIGINT', 'SIGUSR2']

  signals.forEach((signal) => {
    process.on(signal, async () => {
      if (shutdownInProgress) {
        logger.warn('Shutdown já em progresso, forçando saída...')
        process.exit(1)
        return
      }

      shutdownInProgress = true
      logger.info(`Recebido sinal ${signal}. Iniciando graceful shutdown...`)

      try {
        await gracefulShutdown()
        logger.info('✅ Graceful shutdown concluído')
        process.exit(0)
      } catch (error: any) {
        logger.error('Erro durante graceful shutdown', error)
        process.exit(1)
      }
    })
  })

  // Trata erros não capturados
  process.on('uncaughtException', (error) => {
    logger.fatal('Uncaught Exception', error)
    gracefulShutdown().finally(() => {
      process.exit(1)
    })
  })

  process.on('unhandledRejection', (reason, promise) => {
    logger.error('Unhandled Rejection', new Error(String(reason)))
    gracefulShutdown().finally(() => {
      process.exit(1)
    })
  })
}

async function gracefulShutdown() {
  const shutdownTimeout = 30000 // 30 segundos máximo
  const startTime = Date.now()

  logger.info('Iniciando graceful shutdown...')

  // 1. Para de aceitar novas requisições (Next.js faz isso automaticamente)
  logger.info('Parando de aceitar novas requisições...')

  // 2. Fecha conexões do banco de dados
  try {
    logger.info('Fechando conexões do banco de dados...')
    await Promise.race([
      prisma.$disconnect(),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Timeout ao desconectar Prisma')), 10000)
      ),
    ])
    logger.info('✅ Conexões do banco fechadas')
  } catch (error: any) {
    logger.error('Erro ao fechar conexões do banco', error)
  }

  // 3. Finaliza processos em background (queues, etc)
  try {
    logger.info('Finalizando processos em background...')
    // TODO: Finalizar queues, workers, etc
  } catch (error: any) {
    logger.error('Erro ao finalizar processos em background', error)
  }

  // 4. Salva estado se necessário
  try {
    logger.info('Salvando estado...')
    // TODO: Salvar estado crítico se necessário
  } catch (error: any) {
    logger.error('Erro ao salvar estado', error)
  }

  const elapsed = Date.now() - startTime
  logger.info(`Graceful shutdown concluído em ${elapsed}ms`)

  // Se demorou muito, força saída
  if (elapsed > shutdownTimeout) {
    logger.warn('Shutdown demorou muito, forçando saída...')
  }
}
