'use client'

import React from 'react'

interface ErrorBoundaryProps {
  children: React.ReactNode
  fallback?: React.ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
  error?: Error
}

const CHUNK_RELOAD_FLAG = '__idelivery_chunk_reload_once__'

function isChunkLoadError(error: Error): boolean {
  const message = String(error?.message || '').toLowerCase()
  const name = String((error as any)?.name || '').toLowerCase()
  return (
    message.includes('chunkloaderror') ||
    message.includes('loading chunk') ||
    message.includes('failed to fetch dynamically imported module') ||
    name.includes('chunkloaderror')
  )
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props)
    this.state = { hasError: false }
  }

  componentDidMount() {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    if (params.has('__chunk_reload')) {
      params.delete('__chunk_reload')
      const next = `${window.location.pathname}${params.toString() ? `?${params}` : ''}${window.location.hash}`
      window.history.replaceState(null, '', next)
    }
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo)

    // Recupera automaticamente erros de chunk após deploy (arquivos em cache antigos)
    if (typeof window !== 'undefined' && isChunkLoadError(error)) {
      const hasReloaded = window.sessionStorage.getItem(CHUNK_RELOAD_FLAG) === '1'
      if (!hasReloaded) {
        window.sessionStorage.setItem(CHUNK_RELOAD_FLAG, '1')
        const url = new URL(window.location.href)
        url.searchParams.set('__chunk_reload', Date.now().toString())
        window.location.replace(url.toString())
        return
      }
      // Se já recarregou uma vez e ainda falhou, libera o botão manual
      window.sessionStorage.removeItem(CHUNK_RELOAD_FLAG)
    }
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback
      return (
        <div className="min-h-[200px] flex flex-col items-center justify-center p-6 bg-gray-50 dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700">
          <p className="text-gray-700 dark:text-gray-300 font-medium">Algo deu errado.</p>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.sessionStorage.removeItem(CHUNK_RELOAD_FLAG)
                window.location.reload()
                return
              }
              this.setState({ hasError: false })
            }}
            className="mt-3 text-sm text-blue-600 dark:text-blue-400 hover:underline"
          >
            Tentar novamente
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
