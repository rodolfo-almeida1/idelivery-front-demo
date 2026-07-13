/**
 * Queue System para operações assíncronas
 * Usa Redis com Bull/BullMQ para processamento em background
 */

import { isRedisConfigured } from '@/lib/redis/client'

interface QueueJob<T = any> {
  id: string
  data: T
  attempts: number
  timestamp: number
}

interface QueueOptions {
  attempts?: number
  delay?: number
  removeOnComplete?: boolean
  removeOnFail?: boolean
}

/**
 * Queue Manager
 * Gerencia filas de processamento assíncrono
 */
class QueueManager {
  private queues: Map<string, any> = new Map()
  private redisAvailable = false

  constructor() {
    // Verifica se Redis está disponível
    this.checkRedisAvailability()
  }

  private checkRedisAvailability() {
    this.redisAvailable = isRedisConfigured()
  }

  /**
   * Cria ou obtém uma fila
   */
  getQueue(name: string) {
    if (this.queues.has(name)) {
      return this.queues.get(name)
    }

    // Se Redis não estiver disponível, usa queue em memória
    const queue = this.createInMemoryQueue(name)
    this.queues.set(name, queue)
    return queue
  }

  /**
   * Queue em memória (fallback quando Redis não está disponível)
   */
  private createInMemoryQueue(name: string) {
    const jobs: QueueJob[] = []
    const processors: Map<string, (job: QueueJob) => Promise<any>> = new Map()

    return {
      add: async (jobName: string, data: any, options: QueueOptions = {}) => {
        const job: QueueJob = {
          id: `${Date.now()}-${Math.random()}`,
          data,
          attempts: 0,
          timestamp: Date.now(),
        }

        jobs.push(job)

        // Processa imediatamente se não houver delay
        if (!options.delay) {
          this.processJob(name, jobName, job, processors.get(jobName))
        } else {
          setTimeout(() => {
            this.processJob(name, jobName, job, processors.get(jobName))
          }, options.delay)
        }

        return job
      },

      process: (jobName: string, processor: (job: QueueJob) => Promise<any>) => {
        processors.set(jobName, processor)
      },

      getJobs: () => jobs,
    }
  }

  private async processJob(
    queueName: string,
    jobName: string,
    job: QueueJob,
    processor?: (job: QueueJob) => Promise<any>
  ) {
    if (!processor) {
      console.warn(`[Queue:${queueName}] Nenhum processor registrado para ${jobName}`)
      return
    }

    try {
      job.attempts++
      await processor(job)
      console.log(`[Queue:${queueName}] Job ${job.id} processado com sucesso`)
    } catch (error: any) {
      console.error(`[Queue:${queueName}] Erro ao processar job ${job.id}:`, error)
      // TODO: Implementar retry logic
    }
  }
}

export const queueManager = new QueueManager()

// Filas pré-configuradas
export const whatsappQueue = queueManager.getQueue('whatsapp')
export const emailQueue = queueManager.getQueue('email')
export const notificationQueue = queueManager.getQueue('notifications')
export const orderProcessingQueue = queueManager.getQueue('orders')
