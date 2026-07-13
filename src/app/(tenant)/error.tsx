'use client'

import { useEffect } from 'react'
import { Button } from '@/components/ui/button'

export default function TenantError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('Tenant page error:', error)
  }, [error])

  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] p-8">
      <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">Algo deu errado</h2>
      <p className="text-gray-600 dark:text-gray-400 mb-6 text-center max-w-md">
        Ocorreu um erro ao carregar esta página. Tente novamente.
      </p>
      <Button onClick={reset} variant="default">
        Tentar novamente
      </Button>
    </div>
  )
}
