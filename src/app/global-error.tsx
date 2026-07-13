'use client'

import { useEffect } from 'react'
import * as Sentry from '@sentry/nextjs'

/**
 * Error boundary global do Next.js App Router
 * Captura erros que acontecem em qualquer parte da árvore
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    Sentry.captureException(error)
  }, [error])

  // Reporta erro ao backend (fallback próprio)
  if (typeof window !== 'undefined') {
    fetch('/api/errors/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        error: {
          message: error.message,
          stack: error.stack,
          name: error.name,
          digest: error.digest,
        },
        errorInfo: {},
        url: window.location.href,
        userAgent: navigator.userAgent,
      }),
    }).catch(() => {})
  }

  return (
    <html lang="pt-BR">
      <body className="min-h-screen flex flex-col items-center justify-center bg-gray-50 dark:bg-gray-900 p-4">
        <div className="max-w-md w-full bg-white dark:bg-gray-800 rounded-xl shadow-lg p-8 text-center">
          <div className="text-6xl mb-4">⚠️</div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
            Algo deu errado
          </h1>
          <p className="text-gray-600 dark:text-gray-300 mb-6">
            Ocorreu um erro inesperado. Nossa equipe foi notificada.
          </p>
          <div className="flex gap-3 justify-center">
            <button
              onClick={reset}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium"
            >
              Tentar novamente
            </button>
            <a
              href="/"
              className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 font-medium"
            >
              Ir para início
            </a>
          </div>
        </div>
      </body>
    </html>
  )
}
