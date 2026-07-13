'use client'

import { ErrorBoundary } from '@/components/shared/ErrorBoundary'

export function ErrorBoundaryProvider({ children }: { children: React.ReactNode }) {
  return <ErrorBoundary>{children}</ErrorBoundary>
}
