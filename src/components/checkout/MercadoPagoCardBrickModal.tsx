'use client'

import { useEffect, useRef, useState } from 'react'

declare global {
  interface Window {
    MercadoPago: new (
      publicKey: string,
      options?: { locale?: string }
    ) => {
      /** Qualidade MP / antifraude — device ID do MercadoPago.js V2 */
      getDeviceId?: () => Promise<string>
      bricks: () => {
        create: (
          type: string,
          containerId: string,
          settings: Record<string, unknown>
        ) => Promise<{ unmount?: () => void }>
      }
    }
  }
}

type MpBrickError = {
  type?: string
  cause?: string
  field?: string
  message?: string
}

type Props = {
  open: boolean
  onClose: () => void
  publicKey: string
  amount: number
  orderId: string
  paymentMethod: 'CREDIT_CARD' | 'DEBIT_CARD'
  onPaid: () => void
}

export function MercadoPagoCardBrickModal({
  open,
  onClose,
  publicKey,
  amount,
  orderId,
  paymentMethod,
  onPaid,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const brickControllerRef = useRef<{ unmount?: () => void } | null>(null)
  const mpInstanceRef = useRef<InstanceType<Window['MercadoPago']> | null>(null)
  const deviceIdRef = useRef<string>('')
  const onPaidRef = useRef(onPaid)
  onPaidRef.current = onPaid

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [errorCause, setErrorCause] = useState<string | null>(null)
  const [scriptReady, setScriptReady] = useState(false)
  const [pendingStatus, setPendingStatus] = useState(false)
  // Incrementado a cada retry para forçar um container ID único e evitar ALREADY_INITIALIZED do SDK do MP
  const [retryKey, setRetryKey] = useState(0)

  const containerId = `mpBrick_${orderId}_${retryKey}`

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (window.MercadoPago) {
      setScriptReady(true)
      return
    }
    const existing = document.querySelector('script[src="https://sdk.mercadopago.com/js/v2"]')
    if (existing) {
      existing.addEventListener('load', () => setScriptReady(true))
      return
    }
    const s = document.createElement('script')
    s.src = 'https://sdk.mercadopago.com/js/v2'
    s.async = true
    s.onload = () => setScriptReady(true)
    s.onerror = () => setError('Não foi possível carregar o SDK do Mercado Pago. Verifique sua conexão.')
    document.body.appendChild(s)
  }, [])

  useEffect(() => {
    if (!open || !scriptReady || !publicKey) return

    let cancelled = false

    ;(async () => {
      setLoading(true)
      setError(null)
      setErrorCause(null)
      setPendingStatus(false)
      try {
        if (brickControllerRef.current?.unmount) {
          brickControllerRef.current.unmount()
          brickControllerRef.current = null
        }
        const el = containerRef.current
        if (el) el.innerHTML = ''

        const safeAmount = Number(Number(amount).toFixed(2))
        if (!safeAmount || safeAmount <= 0) {
          setError('Valor do pedido inválido para pagamento online.')
          setLoading(false)
          return
        }

        const mp = new window.MercadoPago(publicKey, { locale: 'pt-BR' })
        mpInstanceRef.current = mp
        deviceIdRef.current = ''

        const bricksBuilder = mp.bricks()
        // Brick `payment` é multi-método e costuma falhar com payment_brick_initialization_failed
        // em contas/WebViews restritos; `cardPayment` é o fluxo oficial só-cartão (Checkout Transparente).
        const controller = await bricksBuilder.create('cardPayment', containerId, {
          initialization: {
            amount: safeAmount,
          },
          customization: {
            paymentMethods: {
              maxInstallments: paymentMethod === 'CREDIT_CARD' ? 12 : 1,
              minInstallments: 1,
              types: {
                included:
                  paymentMethod === 'CREDIT_CARD'
                    ? (['credit_card', 'prepaid-card'] as const)
                    : (['debit_card'] as const),
              },
            },
          },
          callbacks: {
            onReady: () => {
              if (!cancelled) setLoading(false)
            },
            onError: (e: unknown) => {
              console.error('[MercadoPago Brick error]', e)
              const mpErr = (e ?? {}) as MpBrickError
              const cause = mpErr.cause ?? mpErr.type ?? mpErr.message ?? ''
              setErrorCause(cause || null)
              setError('Erro ao carregar o formulário de pagamento.')
              setLoading(false)
            },
            onSubmit: (formData: Record<string, unknown>) => {
              return new Promise<void>((resolve, reject) => {
                ;(async () => {
                  try {
                    if (!deviceIdRef.current) {
                      const inst = mpInstanceRef.current
                      const fn = inst?.getDeviceId
                      if (typeof fn === 'function') {
                        try {
                          deviceIdRef.current = await fn.call(inst)
                        } catch {
                          /* segue sem device_id */
                        }
                      }
                    }
                    const res = await fetch('/api/payment/process-card', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        orderId,
                        formData,
                        ...(deviceIdRef.current ? { deviceId: deviceIdRef.current } : {}),
                      }),
                    })
                    const data = await res.json().catch(() => ({}))
                    if (!res.ok) {
                      reject(new Error(typeof data.error === 'string' ? data.error : 'Pagamento recusado'))
                      return
                    }
                    const status = String(data.status || '').toLowerCase()
                    if (status === 'approved') {
                      onPaidRef.current()
                      resolve()
                    } else if (['rejected', 'cancelled'].includes(status)) {
                      reject(new Error(
                        typeof data.error === 'string'
                          ? data.error
                          : 'Cartão recusado. Verifique os dados ou tente outro cartão.'
                      ))
                    } else {
                      setPendingStatus(true)
                      resolve()
                    }
                  } catch (err) {
                    reject(err instanceof Error ? err : new Error('Erro ao processar'))
                  }
                })()
              })
            },
          },
        })
        brickControllerRef.current = controller as { unmount?: () => void }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Erro ao iniciar pagamento')
          setLoading(false)
        }
      }
    })()

    return () => {
      cancelled = true
      mpInstanceRef.current = null
      if (brickControllerRef.current?.unmount) {
        brickControllerRef.current.unmount()
        brickControllerRef.current = null
      }
    }
  }, [open, scriptReady, publicKey, amount, orderId, paymentMethod, containerId])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-gray-800 p-5 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">Pagar com cartão</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
              Preencha os dados abaixo. O pagamento é processado com segurança pelo Mercado Pago.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 text-sm font-medium"
          >
            Fechar
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 text-sm p-3">
            <p className="font-semibold">{error}</p>
            {errorCause && (
              <p className="mt-1 text-xs opacity-75 font-mono">Código: {errorCause}</p>
            )}
            <button
              type="button"
              onClick={() => setRetryKey((k) => k + 1)}
              className="mt-2 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg"
            >
              Tentar novamente
            </button>
          </div>
        )}

        {pendingStatus && !error && (
          <div className="mb-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-300 text-sm p-3">
            <p className="font-semibold">Pagamento em análise</p>
            <p className="mt-0.5 text-amber-700 dark:text-amber-400">
              Seu pagamento foi enviado e está sendo processado. Você receberá a confirmação em breve e
              o status do pedido será atualizado automaticamente.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-2 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg"
            >
              Acompanhar pedido
            </button>
          </div>
        )}

        {loading && !error && (
          <div className="flex items-center justify-center py-16 text-gray-500 dark:text-gray-400 text-sm">
            Carregando formulário…
          </div>
        )}

        <div
          id={containerId}
          ref={containerRef}
          className={`min-h-[420px] ${loading && !error ? 'opacity-40 pointer-events-none' : ''}`}
        />
      </div>
    </div>
  )
}
