/**
 * Retry Logic com Exponential Backoff
 * Retenta operações falhas com delay exponencial
 */

export interface RetryOptions {
  maxAttempts?: number
  initialDelay?: number // ms
  maxDelay?: number // ms
  multiplier?: number
  retryable?: (error: any) => boolean // Determina se erro é retryable
}

const DEFAULT_OPTIONS: Required<RetryOptions> = {
  maxAttempts: 3,
  initialDelay: 1000, // 1 segundo
  maxDelay: 30000, // 30 segundos
  multiplier: 2,
  retryable: () => true, // Por padrão, tenta retry em qualquer erro
}

/**
 * Retenta uma operação com exponential backoff
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const opts = { ...DEFAULT_OPTIONS, ...options }
  let lastError: any

  for (let attempt = 1; attempt <= opts.maxAttempts; attempt++) {
    try {
      return await fn()
    } catch (error: any) {
      lastError = error

      // Verifica se erro é retryable
      if (!opts.retryable(error)) {
        throw error
      }

      // Se não é a última tentativa, aguarda antes de retry
      if (attempt < opts.maxAttempts) {
        const delay = Math.min(
          opts.initialDelay * Math.pow(opts.multiplier, attempt - 1),
          opts.maxDelay
        )

        console.log(
          `[Retry] Tentativa ${attempt}/${opts.maxAttempts} falhou. Retentando em ${delay}ms...`
        )

        await new Promise((resolve) => setTimeout(resolve, delay))
      }
    }
  }

  // Todas as tentativas falharam
  throw lastError
}

/**
 * Retry específico para operações de rede
 */
export async function retryNetworkOperation<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  return retryWithBackoff(fn, {
    ...options,
    retryable: (error) => {
      // Retry apenas em erros de rede/timeout
      return (
        error?.code === 'ECONNREFUSED' ||
        error?.code === 'ETIMEDOUT' ||
        error?.code === 'ENOTFOUND' ||
        error?.message?.includes('timeout') ||
        error?.message?.includes('network') ||
        (error?.response?.status && error.response.status >= 500) // Erros 5xx
      )
    },
  })
}
