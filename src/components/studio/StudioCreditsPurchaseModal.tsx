'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, ShoppingBag } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type PackRow = {
  id: string
  credits: number
  priceBrl: number
  title: string
  description: string
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

type Props = {
  open: boolean
  onClose: () => void
  onCheckoutStarted?: () => void
}

export function StudioCreditsPurchaseModal({ open, onClose, onCheckoutStarted }: Props) {
  const [packs, setPacks] = useState<PackRow[]>([])
  const [loadingPacks, setLoadingPacks] = useState(false)
  const [payingId, setPayingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadPacks = useCallback(async () => {
    setLoadingPacks(true)
    setError(null)
    try {
      const res = await fetch('/api/tenant/studio/purchase-credits')
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar pacotes')
      setPacks(Array.isArray(data.packs) ? data.packs : [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro')
    } finally {
      setLoadingPacks(false)
    }
  }, [])

  useEffect(() => {
    if (open) void loadPacks()
  }, [open, loadPacks])

  async function buy(packId: string) {
    setPayingId(packId)
    setError(null)
    try {
      const res = await fetch('/api/tenant/studio/purchase-credits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Falha ao abrir pagamento')
      const url = typeof data.checkoutUrl === 'string' ? data.checkoutUrl : ''
      if (!url) throw new Error('Sem link de pagamento')
      onCheckoutStarted?.()
      window.open(url, '_blank', 'noopener,noreferrer')
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro')
    } finally {
      setPayingId(null)
    }
  }

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[140] flex items-end justify-center sm:items-center bg-black/60 p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Comprar créditos Studio AI"
    >
      <button type="button" className="absolute inset-0" aria-label="Fechar" onClick={onClose} />

      <div
        className={cn(
          'relative z-10 flex max-h-[min(94vh,640px)] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-zinc-800 bg-[#0c0c0f] shadow-2xl sm:rounded-2xl'
        )}
      >
        <div className="flex items-center gap-3 border-b border-zinc-800 px-5 py-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-400">
            <ShoppingBag className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Créditos Studio AI</p>
            <p className="text-xs text-zinc-500">
              Pagamento via Mercado Pago. Uma nova aba abrirá para concluir a compra.
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {error ? (
            <p className="mb-4 rounded-xl border border-red-900/50 bg-red-950/35 px-3 py-2 text-xs text-red-200">
              {error}
            </p>
          ) : null}

          {loadingPacks ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-blue-400" />
            </div>
          ) : packs.length === 0 ? (
            <p className="text-center text-sm text-zinc-500 py-10">Nenhum pacote disponível.</p>
          ) : (
            <ul className="space-y-3">
              {packs.map((p) => (
                <li
                  key={p.id}
                  className="flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-950/50 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-zinc-200">{p.title}</p>
                    <p className="mt-1 text-xs text-zinc-500">{p.description}</p>
                    <p className="mt-2 text-lg font-semibold tabular-nums text-blue-300">
                      {brl.format(p.priceBrl)}
                      <span className="ml-2 text-xs font-normal text-zinc-500">
                        ({p.credits} {p.credits === 1 ? 'crédito' : 'créditos'})
                      </span>
                    </p>
                  </div>
                  <Button
                    type="button"
                    disabled={payingId != null}
                    onClick={() => void buy(p.id)}
                    className="shrink-0 rounded-xl bg-blue-600 hover:bg-blue-500"
                  >
                    {payingId === p.id ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Abrindo…
                      </>
                    ) : (
                      'Pagar'
                    )}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-zinc-800 px-5 py-3">
          <Button
            type="button"
            variant="outline"
            className="w-full border-zinc-700 text-zinc-300 hover:bg-white/5"
            onClick={onClose}
          >
            Voltar ao Studio AI
          </Button>
        </div>
      </div>
    </div>
  )
}
