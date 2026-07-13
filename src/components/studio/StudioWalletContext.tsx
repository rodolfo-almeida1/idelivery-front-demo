'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'

export type StudioWalletState = {
  freeLifetimeLimit: number
  freeConsumed: number
  remainingFree: number
  purchasedCredits: number
  disposable: number
}

type StudioWalletContextValue = {
  wallet: StudioWalletState | null
  loading: boolean
  reload: () => Promise<void>
}

const StudioWalletContext = createContext<StudioWalletContextValue | null>(null)

export function StudioWalletProvider({ children }: { children: React.ReactNode }) {
  const [wallet, setWallet] = useState<StudioWalletState | null>(null)
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/tenant/studio/wallet')
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
      if (!res.ok) {
        setWallet(null)
        return
      }
      setWallet({
        freeLifetimeLimit: typeof data.freeLifetimeLimit === 'number' ? data.freeLifetimeLimit : 3,
        freeConsumed: typeof data.freeConsumed === 'number' ? data.freeConsumed : 0,
        remainingFree: typeof data.remainingFree === 'number' ? data.remainingFree : 0,
        purchasedCredits: typeof data.purchasedCredits === 'number' ? data.purchasedCredits : 0,
        disposable: typeof data.disposable === 'number' ? data.disposable : 0,
      })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const value = useMemo(
    () => ({ wallet, loading, reload }),
    [wallet, loading, reload]
  )

  return (
    <StudioWalletContext.Provider value={value}>{children}</StudioWalletContext.Provider>
  )
}

export function useStudioWallet() {
  const ctx = useContext(StudioWalletContext)
  if (!ctx) {
    throw new Error('useStudioWallet deve ser usado dentro de StudioWalletProvider')
  }
  return ctx
}
