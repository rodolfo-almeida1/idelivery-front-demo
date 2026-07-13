/**
 * Rate Limiting
 * Previne abuso e sobrecarga do sistema
 */

interface RateLimitOptions {
  windowMs: number // Janela de tempo em ms
  max: number // Máximo de requisições na janela
  message?: string
  skipSuccessfulRequests?: boolean
  skipFailedRequests?: boolean
}

interface RateLimitStore {
  [key: string]: {
    count: number
    resetTime: number
  }
}

class RateLimiter {
  private store: RateLimitStore = {}
  private cleanupInterval: NodeJS.Timeout | null = null

  constructor() {
    // Limpa entradas expiradas a cada minuto
    this.cleanupInterval = setInterval(() => {
      this.cleanup()
    }, 60000)
  }

  /**
   * Verifica se requisição está dentro do limite
   */
  check(key: string, options: RateLimitOptions): { allowed: boolean; remaining: number; resetTime: number } {
    const now = Date.now()
    const entry = this.store[key]

    // Se não existe ou expirou, cria nova entrada
    if (!entry || now > entry.resetTime) {
      this.store[key] = {
        count: 1,
        resetTime: now + options.windowMs,
      }
      return {
        allowed: true,
        remaining: options.max - 1,
        resetTime: now + options.windowMs,
      }
    }

    // Se excedeu o limite
    if (entry.count >= options.max) {
      return {
        allowed: false,
        remaining: 0,
        resetTime: entry.resetTime,
      }
    }

    // Incrementa contador
    entry.count++
    return {
      allowed: true,
      remaining: options.max - entry.count,
      resetTime: entry.resetTime,
    }
  }

  /**
   * Limpa entradas expiradas
   */
  private cleanup() {
    const now = Date.now()
    Object.keys(this.store).forEach((key) => {
      if (this.store[key].resetTime < now) {
        delete this.store[key]
      }
    })
  }

  /**
   * Reseta limite para uma chave
   */
  reset(key: string) {
    delete this.store[key]
  }

  /**
   * Limpa todo o store
   */
  clear() {
    this.store = {}
  }
}

export const rateLimiter = new RateLimiter()

/**
 * Middleware de rate limiting para Next.js API routes
 */
export function createRateLimitMiddleware(options: RateLimitOptions) {
  return async (req: Request, identifier: string) => {
    const result = rateLimiter.check(identifier, options)

    if (!result.allowed) {
      return {
        allowed: false,
        message: options.message || 'Too many requests, please try again later.',
        resetTime: result.resetTime,
      }
    }

    return {
      allowed: true,
      remaining: result.remaining,
      resetTime: result.resetTime,
    }
  }
}

// Rate limits pré-configurados
export const apiRateLimit = createRateLimitMiddleware({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 100, // 100 requisições por 15 minutos
  message: 'Muitas requisições. Aguarde alguns minutos.',
})

export const authRateLimit = createRateLimitMiddleware({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 5, // 5 tentativas de login por 15 minutos
  message: 'Muitas tentativas de login. Aguarde 15 minutos.',
})

export const whatsappRateLimit = createRateLimitMiddleware({
  windowMs: 60 * 1000, // 1 minuto
  max: 10, // 10 requisições por minuto
  message: 'Muitas requisições ao WhatsApp. Aguarde um minuto.',
})
