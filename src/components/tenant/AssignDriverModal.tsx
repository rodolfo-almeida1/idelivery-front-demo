'use client'

import { useEffect, useState } from 'react'
import { X, Loader2, Radio } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toast } from '@/hooks/useToast'
import { TENANT_MODAL_Z } from '@/lib/constants/tenant-modal-z'

interface AssignDriverModalProps {
  orderId: string
  currentDriverId: string | null
  onDriverAssigned: () => void
  onClose: () => void
  /** Permite marcar "saiu para entrega" sem atribuir entregador (ex.: loja entrega própria). */
  allowMarkOutWithoutDriver?: boolean
  title?: string
  onMarkOutWithoutDriver?: () => void | Promise<void>
}

export function AssignDriverModal({
  orderId,
  currentDriverId,
  onDriverAssigned,
  onClose,
  allowMarkOutWithoutDriver = false,
  title,
  onMarkOutWithoutDriver,
}: AssignDriverModalProps) {
  const [drivers, setDrivers] = useState<
    Array<{ id: string; name: string; phone?: string | null; status?: string; isActive?: boolean }>
  >([])
  const [loading, setLoading] = useState(true)
  const [assigning, setAssigning] = useState(false)
  const [markingOut, setMarkingOut] = useState(false)
  const [releasingPool, setReleasingPool] = useState(false)
  const [driverPoolEnabled, setDriverPoolEnabled] = useState(false)
  const [selectedId, setSelectedId] = useState('')

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const settingsRes = await fetch('/api/tenant/settings')
        const settingsData = await settingsRes.json().catch(() => ({}))
        if (!cancelled && settingsRes.ok) {
          setDriverPoolEnabled(Boolean(settingsData?.driverPoolEnabled))
        }
      } catch {
        /* ignore */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch('/api/delivery-drivers')
        const data = await res.json().catch(() => ({}))
        if (cancelled) return
        if (!res.ok) {
          toast({ title: data.error || 'Erro ao listar entregadores', variant: 'destructive' })
          return
        }
        const list = (data.drivers || []).filter((d: { isActive?: boolean }) => d.isActive !== false)
        setDrivers(list)
      } catch {
        if (!cancelled) {
          toast({ title: 'Erro ao listar entregadores', variant: 'destructive' })
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const releaseToPool = async () => {
    setReleasingPool(true)
    try {
      const res = await fetch(`/api/orders/${orderId}/release-to-pool`, { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast({ title: data.error || 'Erro ao publicar na rede', variant: 'destructive' })
        return
      }
      toast({
        title: 'Pedido na rede de entregadores',
        description: 'Pilotos do app podem aceitar a corrida.',
        variant: 'success',
      })
      onDriverAssigned()
    } catch {
      toast({ title: 'Erro de rede', variant: 'destructive' })
    } finally {
      setReleasingPool(false)
    }
  }

  const callAssign = async (driverId: string | null) => {
    setAssigning(true)
    try {
      const res = await fetch(`/api/orders/${orderId}/assign-driver`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ driverId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast({ title: data.error || 'Erro ao atualizar entregador', variant: 'destructive' })
        return
      }
      toast({
        title: driverId ? 'Entregador atribuído' : 'Entregador removido',
        variant: 'success',
      })
      onDriverAssigned()
    } catch {
      toast({ title: 'Erro de rede', variant: 'destructive' })
    } finally {
      setAssigning(false)
    }
  }

  return (
    <div
      className={`fixed inset-0 ${TENANT_MODAL_Z.nested} flex items-end sm:items-center justify-center p-0 sm:p-4`}
    >
      <button type="button" className="absolute inset-0 bg-black/50 dark:bg-black/70" aria-label="Fechar" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className="relative w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-white dark:bg-gray-800 shadow-2xl border border-gray-200 dark:border-gray-700 p-5 sm:p-6"
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">
            {title || 'Atribuir entregador'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading ? (
          <div className="py-10 flex justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
          </div>
        ) : (
          <>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Entregador
            </label>
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full h-10 rounded-md border border-input bg-background dark:bg-gray-700 dark:text-white dark:border-gray-600 px-3 text-sm mb-4"
            >
              <option value="">Selecione…</option>
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                  {d.phone ? ` — ${d.phone}` : ''}
                  {d.status ? ` (${d.status})` : ''}
                </option>
              ))}
            </select>
            <div className="flex flex-col sm:flex-row gap-2">
              <Button
                className="flex-1"
                disabled={assigning || !selectedId}
                onClick={() => callAssign(selectedId)}
              >
                {assigning ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Atribuir'}
              </Button>
              {currentDriverId && (
                <Button variant="outline" className="flex-1" disabled={assigning} onClick={() => callAssign(null)}>
                  Remover
                </Button>
              )}
            </div>
            {driverPoolEnabled && !currentDriverId && (
              <Button
                type="button"
                variant="outline"
                className="w-full mt-3 border-orange-300 text-orange-700 hover:bg-orange-50 dark:border-orange-600 dark:text-orange-300 dark:hover:bg-orange-950"
                disabled={assigning || releasingPool}
                onClick={() => void releaseToPool()}
              >
                {releasingPool ? (
                  <Loader2 className="h-4 w-4 animate-spin inline" />
                ) : (
                  <>
                    <Radio className="h-4 w-4 mr-2 inline" />
                    Enviar para rede de entregadores
                  </>
                )}
              </Button>
            )}
            {allowMarkOutWithoutDriver && onMarkOutWithoutDriver && (
              <Button
                type="button"
                variant="outline"
                className="w-full mt-3"
                disabled={assigning || markingOut}
                onClick={async () => {
                  setMarkingOut(true)
                  try {
                    await onMarkOutWithoutDriver()
                    onDriverAssigned()
                  } finally {
                    setMarkingOut(false)
                  }
                }}
              >
                {markingOut ? (
                  <Loader2 className="h-4 w-4 animate-spin inline" />
                ) : (
                  'Marcar saiu para entrega sem entregador'
                )}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
