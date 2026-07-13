/**
 * Opções compartilhadas do Sentry (servidor, edge e cliente).
 * Variáveis:
 * - SENTRY_DSN: obrigatório no servidor / build da API
 * - NEXT_PUBLIC_SENTRY_DSN: obrigatório para erros no navegador (mesmo valor do DSN do projeto)
 * - SENTRY_ENVIRONMENT: opcional (ex.: production)
 * - SENTRY_TRACES_SAMPLE_RATE: opcional, 0 = só erros, sem performance
 */

import type { BrowserOptions } from '@sentry/nextjs'

export function tracesSampleRate(): number {
  const raw = process.env.SENTRY_TRACES_SAMPLE_RATE
  if (raw === undefined || raw === '') return 0
  const n = Number(raw)
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0
}

export function getSentryEnvironment(): string {
  return (process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development').trim()
}

/** DSN para runtime Node (API, SSR). */
export function getServerSentryDsn(): string | undefined {
  const dsn = process.env.SENTRY_DSN?.trim()
  return dsn || undefined
}

/** DSN para o bundle do browser (precisa ser público no build). */
export function getClientSentryDsn(): string | undefined {
  const pub = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim()
  const fallback = process.env.SENTRY_DSN?.trim()
  return pub || fallback || undefined
}

export function getBrowserSentryOptions(): BrowserOptions | null {
  const dsn = getClientSentryDsn()
  if (!dsn) return null
  return {
    dsn,
    environment: getSentryEnvironment(),
    tracesSampleRate: tracesSampleRate(),
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
  }
}
