/**
 * Error Tracking com Sentry
 * Captura e reporta erros automaticamente
 */

interface ErrorTracker {
  captureException(error: Error, context?: Record<string, any>): void | Promise<void>
  captureMessage(message: string, level?: 'info' | 'warning' | 'error'): void | Promise<void>
  setUser(userId: string, email?: string, username?: string): void | Promise<void>
  setContext(key: string, context: Record<string, any>): void | Promise<void>
}

class SentryErrorTracker implements ErrorTracker {
  private enabled = Boolean(process.env.SENTRY_DSN)

  constructor() {
    // Init real do SDK é opcional e pode ser feito via instrumentation.ts.
  }

  async captureException(error: Error, context?: Record<string, any>) {
    if (!this.enabled) {
      // Fallback: log estruturado
      console.error('[ErrorTracker] Exception:', {
        error: error.message,
        stack: error.stack,
        context,
      })
      return
    }

    try {
      const Sentry = await import('@sentry/nextjs')
      Sentry.captureException(error, { contexts: context ? { custom: context } : undefined })
    } catch {
      console.error('[ErrorTracker] Sentry indisponível para captureException', {
        error: error.message,
        context,
      })
    }
  }

  async captureMessage(message: string, level: 'info' | 'warning' | 'error' = 'info') {
    if (!this.enabled) {
      console.log(`[ErrorTracker] ${level.toUpperCase()}:`, message)
      return
    }

    try {
      const Sentry = await import('@sentry/nextjs')
      Sentry.captureMessage(message, level)
    } catch {
      console.log('[ErrorTracker] Sentry indisponível para captureMessage', { level, message })
    }
  }

  async setUser(userId: string, email?: string, username?: string) {
    if (!this.enabled) return
    try {
      const Sentry = await import('@sentry/nextjs')
      Sentry.setUser({ id: userId, email, username })
    } catch {
      // noop fallback
    }
  }

  async setContext(key: string, context: Record<string, any>) {
    if (!this.enabled) return
    try {
      const Sentry = await import('@sentry/nextjs')
      Sentry.setContext(key, context)
    } catch {
      // noop fallback
    }
  }
}

// Fallback tracker que sempre funciona
class ConsoleErrorTracker implements ErrorTracker {
  captureException(error: Error, context?: Record<string, any>) {
    console.error('[ErrorTracker] Exception:', {
      name: error.name,
      message: error.message,
      stack: error.stack,
      context,
      timestamp: new Date().toISOString(),
    })
  }

  captureMessage(message: string, level: 'info' | 'warning' | 'error' = 'info') {
    const logMethod = level === 'error' ? console.error : level === 'warning' ? console.warn : console.log
    logMethod(`[ErrorTracker] ${level.toUpperCase()}:`, message, new Date().toISOString())
  }

  setUser(userId: string, email?: string, username?: string) {
    // No-op para console tracker
  }

  setContext(key: string, context: Record<string, any>) {
    // No-op para console tracker
  }
}

// Exporta o tracker apropriado
export const errorTracker: ErrorTracker = process.env.SENTRY_DSN
  ? new SentryErrorTracker()
  : new ConsoleErrorTracker()
