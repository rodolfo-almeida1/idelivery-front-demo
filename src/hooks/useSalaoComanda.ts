'use client'

import { useCallback, useState } from 'react'
import type { SalaoCatalogCategory, SalaoComandaDetail } from '@/lib/presencial/types'
import { toast } from '@/hooks/useToast'

export function useSalaoComanda() {
  const [comanda, setComanda] = useState<SalaoComandaDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [catalog, setCatalog] = useState<SalaoCatalogCategory[] | null>(null)
  const [catalogLoading, setCatalogLoading] = useState(false)

  const loadComanda = useCallback(async (comandaId: string) => {
    setLoading(true)
    try {
      const res = await fetch(`/api/presencial/comandas/${comandaId}`, { cache: 'no-store' })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Erro ao carregar comanda')
      }
      const data = await res.json()
      const row = data.comanda as SalaoComandaDetail
      const normalized: SalaoComandaDetail = {
        ...row,
        payments: (row.payments ?? []).map((p) => ({
          ...p,
          createdAt:
            typeof p.createdAt === 'string'
              ? p.createdAt
              : new Date(p.createdAt as unknown as string).toISOString(),
        })),
        createdAt:
          typeof row.createdAt === 'string'
            ? row.createdAt
            : new Date(row.createdAt as unknown as string).toISOString(),
        closedAt: row.closedAt
          ? typeof row.closedAt === 'string'
            ? row.closedAt
            : new Date(row.closedAt as unknown as string).toISOString()
          : null,
        billRequestedAt: row.billRequestedAt
          ? typeof row.billRequestedAt === 'string'
            ? row.billRequestedAt
            : new Date(row.billRequestedAt as unknown as string).toISOString()
          : null,
      }
      setComanda(normalized)
      return normalized
    } finally {
      setLoading(false)
    }
  }, [])

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true)
    try {
      const res = await fetch('/api/presencial/catalog', { cache: 'no-store' })
      if (!res.ok) throw new Error('Erro ao carregar cardápio')
      const data = await res.json()
      const cats = (data.categories || []) as SalaoCatalogCategory[]
      setCatalog(cats)
      return cats
    } finally {
      setCatalogLoading(false)
    }
  }, [])

  const openComandaForMesa = useCallback(async (mesaId: string | null, label?: string) => {
    setLoading(true)
    try {
      const res = await fetch('/api/presencial/comandas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mesaId,
          ...(mesaId == null && label !== undefined ? { label: label.trim() } : {}),
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Erro ao abrir comanda')
      }
      const { comanda: created } = await res.json()
      await loadComanda(created.id)
      return created.id as string
    } finally {
      setLoading(false)
    }
  }, [loadComanda])

  const addItem = useCallback(
    async (
      comandaId: string,
      productId: string,
      quantity = 1,
      notes?: string | null,
      options?: { variantIds?: string[]; extraIds?: string[] }
    ) => {
      const res = await fetch(`/api/presencial/comandas/${comandaId}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId,
          quantity,
          ...(notes?.trim() ? { notes: notes.trim() } : {}),
          ...(options?.variantIds?.length ? { variantIds: options.variantIds } : {}),
          ...(options?.extraIds?.length ? { extraIds: options.extraIds } : {}),
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Erro ao adicionar item')
      }
      const data = await res.json()
      setComanda((prev) => {
        if (!prev || prev.id !== comandaId) return prev
        return {
          ...prev,
          items: [...prev.items, data.item],
          subtotal: data.comanda?.subtotal ?? prev.subtotal,
          total: data.comanda?.total ?? prev.total,
        }
      })
      if (data.stockWarning) {
        toast({
          title: 'Atenção ao estoque',
          description: String(data.stockWarning),
        })
      }
    },
    []
  )

  const updateItemQuantity = useCallback(
    async (comandaId: string, itemId: string, quantity: number) => {
      const res = await fetch(`/api/presencial/comandas/${comandaId}/items/${itemId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantity }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao atualizar item')
      setComanda((prev) => {
        if (!prev || prev.id !== comandaId) return prev
        return {
          ...prev,
          items: prev.items.map((i) => (i.id === itemId ? data.item : i)),
          subtotal: data.comanda?.subtotal ?? prev.subtotal,
          total: data.comanda?.total ?? prev.total,
        }
      })
    },
    []
  )

  const removeItem = useCallback(async (comandaId: string, itemId: string) => {
    const res = await fetch(`/api/presencial/comandas/${comandaId}/items/${itemId}`, {
      method: 'DELETE',
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Erro ao remover item')
    setComanda((prev) => {
      if (!prev || prev.id !== comandaId) return prev
      return {
        ...prev,
        items: prev.items.filter((i) => i.id !== itemId),
        subtotal: data.comanda?.subtotal ?? prev.subtotal,
        total: data.comanda?.total ?? prev.total,
      }
    })
  }, [])

  const sendToKitchen = useCallback(async (comandaId: string) => {
    const res = await fetch(`/api/presencial/comandas/${comandaId}/send-kitchen`, {
      method: 'POST',
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Erro ao enviar para cozinha')
    await loadComanda(comandaId)
    return data as { orderId: string; orderNumber: string; itemsSent: number }
  }, [loadComanda])

  const sendToBar = useCallback(async (comandaId: string) => {
    const res = await fetch(`/api/presencial/comandas/${comandaId}/send-bar`, {
      method: 'POST',
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Erro ao enviar para copa')
    await loadComanda(comandaId)
    return data as { orderId: string; orderNumber: string; itemsSent: number }
  }, [loadComanda])

  /** Envia itens DRAFT para cozinha e copa conforme destino de cada linha. */
  const sendToPrep = useCallback(async (comandaId: string) => {
    const res = await fetch(`/api/presencial/comandas/${comandaId}/send-prep`, {
      method: 'POST',
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Erro ao enviar para produção')
    await loadComanda(comandaId)
    return data as {
      batches: Array<{
        station: 'kitchen' | 'bar'
        orderNumber: string
        itemsSent: number
      }>
    }
  }, [loadComanda])

  const requestBill = useCallback(async (comandaId: string) => {
    const res = await fetch(`/api/presencial/comandas/${comandaId}/request-bill`, {
      method: 'POST',
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Erro ao pedir conta')
    if (data.comanda) {
      setComanda((prev) =>
        prev && prev.id === comandaId
          ? {
              ...prev,
              billRequestedAt: data.billRequestedAt ?? prev.billRequestedAt,
              mesa: data.comanda.mesa ?? prev.mesa,
            }
          : prev
      )
    }
    return data
  }, [])

  const updateServiceFeePct = useCallback(async (comandaId: string, serviceFeePct: number | null) => {
    const res = await fetch(`/api/presencial/comandas/${comandaId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serviceFeePct }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Erro ao atualizar taxa')
    const row = data.comanda as SalaoComandaDetail
    setComanda((prev) =>
      prev && prev.id === comandaId
        ? {
            ...prev,
            serviceFeePct: row.serviceFeePct ?? null,
            serviceFeeAmt: row.serviceFeeAmt ?? 0,
            subtotal: row.subtotal ?? prev.subtotal,
            total: row.total ?? prev.total,
          }
        : prev
    )
    return row
  }, [])

  const updateBalcaoLabel = useCallback(async (comandaId: string, label: string) => {
    const res = await fetch(`/api/presencial/comandas/${comandaId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Erro ao renomear comanda')
    setComanda((prev) =>
      prev && prev.id === comandaId
        ? { ...prev, label: data.comanda?.label ?? (label.trim() || null) }
        : prev
    )
    return data.comanda as SalaoComandaDetail
  }, [])

  const cancelEmptyComanda = useCallback(
    async (comandaId: string) => {
      const res = await fetch(`/api/presencial/comandas/${comandaId}/cancel`, {
        method: 'POST',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao cancelar comanda')
      setComanda(null)
      return data
    },
    []
  )

  const registerPartialPayment = useCallback(
    async (comandaId: string, amount: number, paymentMethod: string) => {
      const res = await fetch(`/api/presencial/comandas/${comandaId}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount, paymentMethod }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao registrar pagamento')
      const row = data.comanda as SalaoComandaDetail
      await loadComanda(comandaId)
      return row
    },
    [loadComanda]
  )

  const clear = useCallback(() => {
    setComanda(null)
  }, [])

  return {
    comanda,
    setComanda,
    loading,
    catalog,
    catalogLoading,
    loadComanda,
    loadCatalog,
    openComandaForMesa,
    addItem,
    updateItemQuantity,
    removeItem,
    sendToKitchen,
    sendToBar,
    sendToPrep,
    requestBill,
    updateBalcaoLabel,
    updateServiceFeePct,
    cancelEmptyComanda,
    registerPartialPayment,
    clear,
  }
}
