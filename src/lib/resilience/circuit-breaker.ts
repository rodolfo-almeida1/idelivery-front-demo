/**
 * Circuit Breaker Pattern
 * Previne cascata de falhas em APIs externas
 */

export enum CircuitState {
  CLOSED = 'CLOSED', // Normal operation
  OPEN = 'OPEN', // Failing, reject requests immediately
  HALF_OPEN = 'HALF_OPEN', // Testing if service recovered
}

interface CircuitBreakerOptions {
  failureThreshold: number // Número de falhas antes de abrir
  resetTimeout: number // Tempo (ms) antes de tentar novamente
  successThreshold: number // Sucessos necessários para fechar
  timeout: number // Timeout para requisições (ms)
}

const DEFAULT_OPTIONS: CircuitBreakerOptions = {
  failureThreshold: 5,
  resetTimeout: 60000, // 1 minuto
  successThreshold: 2,
  timeout: 10000, // 10 segundos
}

export class CircuitBreaker {
  private state: CircuitState = CircuitState.CLOSED
  private failureCount = 0
  private successCount = 0
  private lastFailureTime: number | null = null
  private options: CircuitBreakerOptions

  constructor(
    private name: string,
    options?: Partial<CircuitBreakerOptions>
  ) {
    this.options = { ...DEFAULT_OPTIONS, ...options }
  }

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    // Verifica se deve tentar resetar
    if (this.state === CircuitState.OPEN) {
      if (this.lastFailureTime && Date.now() - this.lastFailureTime >= this.options.resetTimeout) {
        this.state = CircuitState.HALF_OPEN
        this.successCount = 0
        console.log(`[CircuitBreaker:${this.name}] Tentando resetar para HALF_OPEN`)
      } else {
        throw new Error(`Circuit breaker ${this.name} is OPEN. Service unavailable.`)
      }
    }

    try {
      // Executa com timeout
      const result = await Promise.race([
        fn(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Request timeout')), this.options.timeout)
        ),
      ])

      // Sucesso
      this.onSuccess()
      return result
    } catch (error: any) {
      // Falha - passa o erro para onFailure verificar se é rate limiting
      this.onFailure(error)
      throw error
    }
  }

  private onSuccess() {
    if (this.state === CircuitState.HALF_OPEN) {
      this.successCount++
      if (this.successCount >= this.options.successThreshold) {
        this.state = CircuitState.CLOSED
        this.failureCount = 0
        console.log(`[CircuitBreaker:${this.name}] ✅ Circuito fechado. Serviço recuperado.`)
      }
    } else if (this.state === CircuitState.CLOSED) {
      // Reset contador de falhas em caso de sucesso
      this.failureCount = 0
    }
  }

  private onFailure(error?: any) {
    // Verifica se é rate limiting - não conta como falha real
    const isRateLimit = error?.message?.includes('429') || 
                       error?.message?.includes('Muitas requisições') ||
                       error?.status === 429
    
    if (isRateLimit) {
      // Rate limiting não é falha do serviço, apenas bloqueio temporário
      console.log(`[CircuitBreaker:${this.name}] ⚠️ Rate limiting detectado (não conta como falha)`)
      return // Não incrementa contador de falhas
    }
    
    this.failureCount++
    this.lastFailureTime = Date.now()

    if (this.state === CircuitState.HALF_OPEN) {
      // Se falhar em HALF_OPEN, volta para OPEN
      this.state = CircuitState.OPEN
      this.successCount = 0
      console.log(`[CircuitBreaker:${this.name}] ❌ Circuito aberto novamente após falha em HALF_OPEN`)
    } else if (this.state === CircuitState.CLOSED && this.failureCount >= this.options.failureThreshold) {
      // Se atingir threshold, abre o circuito
      this.state = CircuitState.OPEN
      console.log(`[CircuitBreaker:${this.name}] ⚠️ Circuito ABERTO após ${this.failureCount} falhas`)
    }
  }

  getState(): CircuitState {
    return this.state
  }

  getStats() {
    return {
      name: this.name,
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount,
      lastFailureTime: this.lastFailureTime,
    }
  }

  reset() {
    this.state = CircuitState.CLOSED
    this.failureCount = 0
    this.successCount = 0
    this.lastFailureTime = null
    console.log(`[CircuitBreaker:${this.name}] 🔄 Circuito resetado manualmente`)
  }
}

// Circuit breakers pré-configurados para serviços críticos
export const whatsappBotCircuitBreaker = new CircuitBreaker('WhatsAppBot', {
  failureThreshold: 5, // Aumentado para 5 falhas antes de abrir
  resetTimeout: 15000, // 15 segundos (reduzido para tentar mais rápido após rate limiting)
  timeout: 30000, // 30 segundos (aumentado para não dar timeout durante retries normais)
})

export const openAICircuitBreaker = new CircuitBreaker('OpenAI', {
  failureThreshold: 5,
  resetTimeout: 60000, // 1 minuto
  timeout: 30000, // 30 segundos
})
