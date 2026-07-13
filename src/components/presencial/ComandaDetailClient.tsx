'use client'

import { useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ArrowLeft, Receipt, Send, Printer, CreditCard, Minus, Plus, Trash2, XCircle, Loader2 } from 'lucide-react'
import { isComandaEmptyForCancel } from '@/lib/presencial/cancel-empty-comanda'
import { ComandaCloseModal } from '@/components/presencial/ComandaCloseModal'
import { formatCurrency } from '@/lib/utils/format'
import { toast } from '@/hooks/useToast'
import { printComanda } from '@/lib/presencial/print-comanda-window'
import { useTenantPrintPrefs } from '@/contexts/TenantPrintPrefsContext'

interface ComandaItem {
  id: string
  quantity: number
  unitPrice: number
  totalPrice: number
  notes?: string | null
  product?: { id: string; name: string; image?: string | null }
}

interface Comanda {
  id: string
  status: string
  subtotal: number
  discount: number
  total: number
  closedAt: string | null
  mesa: { id: string; name: string; status?: string } | null
  items: ComandaItem[]
}

interface Category {
  id: string
  name: string
  products: Array<{ id: string; name: string; price: number; image?: string | null }>
}

interface ComandaDetailClientProps {
  initialComanda: Comanda
  categories: Category[]
  presencialEnviarCozinha: boolean
  presencialImprimirComanda: boolean
}

export function ComandaDetailClient({
  initialComanda,
  categories,
  presencialEnviarCozinha,
  presencialImprimirComanda,
}: ComandaDetailClientProps) {
  const router = useRouter()
  const printPrefs = useTenantPrintPrefs()
  const [comanda, setComanda] = useState<Comanda>(initialComanda)
  const [loading, setLoading] = useState(false)
  const [closeOpen, setCloseOpen] = useState(false)
  const [cancelling, setCancelling] = useState(false)

  const isOpen = comanda.status === 'OPEN'
  const canCancelEmpty = isComandaEmptyForCancel(comanda)

  const handlePrint = useCallback(
    async (type: 'conta' | 'cozinha') => {
      if (comanda.items.length === 0) {
        toast({ title: 'Nenhum item para imprimir', variant: 'destructive' })
        return
      }
      const ok = await printComanda(comanda, type, printPrefs.thermalPaperWidth, {
        printAssistantEnabled: printPrefs.printAssistantEnabled,
      })
      if (!ok) {
        toast({ title: 'Não foi possível imprimir', variant: 'destructive' })
      }
    },
    [comanda, printPrefs.thermalPaperWidth, printPrefs.printAssistantEnabled]
  )

  const handleAddItem = async (productId: string, quantity: number) => {
    if (!isOpen) return
    setLoading(true)
    try {
      const res = await fetch(`/api/presencial/comandas/${comanda.id}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, quantity }),
      })
      if (res.ok) {
        const data = await res.json()
        setComanda((prev) => ({
          ...prev,
          items: [...prev.items, data.item],
          subtotal: data.comanda?.subtotal ?? prev.subtotal,
          total: data.comanda?.total ?? prev.total,
        }))
        router.refresh()
      } else {
        const err = await res.json()
        toast({ title: err.error || 'Erro ao adicionar', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erro ao adicionar item', variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }

  const handleUpdateItemQuantity = async (item: ComandaItem, nextQuantity: number) => {
    if (!isOpen) return
    if (nextQuantity < 1) {
      await handleRemoveItem(item)
      return
    }
    setLoading(true)
    try {
      const res = await fetch(`/api/presencial/comandas/${comanda.id}/items/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantity: nextQuantity }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao atualizar item')
      setComanda((prev) => ({
        ...prev,
        items: prev.items.map((i) => (i.id === item.id ? data.item : i)),
        subtotal: data.comanda?.subtotal ?? prev.subtotal,
        total: data.comanda?.total ?? prev.total,
      }))
    } catch (err: unknown) {
      toast({
        title: err instanceof Error ? err.message : 'Erro ao atualizar item',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  const handleRemoveItem = async (item: ComandaItem) => {
    if (!isOpen) return
    if (!confirm(`Remover ${item.product?.name ?? 'item'} da comanda?`)) return
    setLoading(true)
    try {
      const res = await fetch(`/api/presencial/comandas/${comanda.id}/items/${item.id}`, {
        method: 'DELETE',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao remover item')
      setComanda((prev) => ({
        ...prev,
        items: prev.items.filter((i) => i.id !== item.id),
        subtotal: data.comanda?.subtotal ?? prev.subtotal,
        total: data.comanda?.total ?? prev.total,
      }))
    } catch (err: unknown) {
      toast({
        title: err instanceof Error ? err.message : 'Erro ao remover item',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/presencial/comandas">
          <Button variant="outline" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">
            Comanda {comanda.mesa?.name ? `- Mesa ${comanda.mesa.name}` : ''}
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Status: {comanda.status} • Total: {formatCurrency(comanda.total)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-4">
          <h2 className="font-semibold text-gray-900 dark:text-white mb-3">Itens</h2>
          {comanda.items.length === 0 ? (
            <p className="text-gray-500 dark:text-gray-400 text-sm">
              Nenhum item na comanda.
              {canCancelEmpty ? (
                <span className="mt-1 block text-amber-700 dark:text-amber-400">
                  Cancele a comanda para liberar a mesa sem passar pelo caixa.
                </span>
              ) : null}
            </p>
          ) : (
            <ul className="space-y-2">
              {comanda.items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 text-sm text-gray-700 dark:text-gray-300">
                  <div className="min-w-0">
                    <span>{item.quantity}x {item.product?.name ?? 'Item'}</span>
                    {item.notes && <p className="text-xs text-gray-500 dark:text-gray-400">Obs.: {item.notes}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    {isOpen && (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          className="h-7 w-7"
                          disabled={loading}
                          onClick={() => handleUpdateItemQuantity(item, item.quantity - 1)}
                        >
                          <Minus className="h-3 w-3" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          className="h-7 w-7"
                          disabled={loading}
                          onClick={() => handleUpdateItemQuantity(item, item.quantity + 1)}
                        >
                          <Plus className="h-3 w-3" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-red-600"
                          disabled={loading}
                          onClick={() => handleRemoveItem(item)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    )}
                    <span>{formatCurrency(item.totalPrice)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 pt-3 border-t border-gray-200 dark:border-gray-700 flex justify-between font-medium text-gray-900 dark:text-white">
            <span>Subtotal</span>
            <span>{formatCurrency(comanda.subtotal)}</span>
          </div>
          {comanda.discount > 0 && (
            <div className="flex justify-between text-sm text-gray-600 dark:text-gray-400">
              <span>Desconto</span>
              <span>-{formatCurrency(comanda.discount)}</span>
            </div>
          )}
          <div className="flex justify-between font-semibold text-gray-900 dark:text-white mt-1">
            <span>Total</span>
            <span>{formatCurrency(comanda.total)}</span>
          </div>
        </div>

        {isOpen && (
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-4">
            <h2 className="font-semibold text-gray-900 dark:text-white mb-3">Adicionar item</h2>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {categories.map((cat) => (
                <div key={cat.id}>
                  <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">{cat.name}</p>
                  {cat.products.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between py-1 text-sm"
                    >
                      <span className="text-gray-700 dark:text-gray-300">{p.name}</span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={loading}
                        onClick={() => handleAddItem(p.id, 1)}
                      >
                        + R$ {formatCurrency(p.price)}
                      </Button>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {isOpen && canCancelEmpty && (
          <Button
            variant="outline"
            disabled={cancelling}
            className="border-red-300 text-red-700 hover:bg-red-50 dark:border-red-800 dark:text-red-300"
            onClick={async () => {
              const msg = comanda.mesa
                ? `Cancelar a comanda da Mesa ${comanda.mesa.name} sem consumo?`
                : 'Cancelar esta comanda de balcão sem itens?'
              if (!window.confirm(msg)) return
              setCancelling(true)
              try {
                const res = await fetch(`/api/presencial/comandas/${comanda.id}/cancel`, {
                  method: 'POST',
                })
                const data = await res.json().catch(() => ({}))
                if (!res.ok) throw new Error(data.error || 'Erro ao cancelar')
                toast({ title: 'Comanda cancelada' })
                router.refresh()
                router.push(comanda.mesa ? '/presencial/mesas' : '/presencial/comandas')
              } catch (e) {
                toast({
                  title: e instanceof Error ? e.message : 'Erro',
                  variant: 'destructive',
                })
              } finally {
                setCancelling(false)
              }
            }}
          >
            {cancelling ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <XCircle className="h-4 w-4 mr-2" />
            )}
            Cancelar comanda
          </Button>
        )}
        {isOpen && comanda.items.length > 0 && (
          <Button
            onClick={() => setCloseOpen(true)}
            className="bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <CreditCard className="h-4 w-4 mr-2" />
            Fechar comanda
          </Button>
        )}
        {presencialEnviarCozinha && isOpen && (
          <Button
            variant="outline"
            onClick={() => handlePrint('cozinha')}
            disabled={comanda.items.length === 0}
            title="Imprimir para cozinha (só itens)"
          >
            <Send className="h-4 w-4 mr-2" />
            Enviar cozinha
          </Button>
        )}
        {presencialImprimirComanda && (
          <Button
            variant="outline"
            onClick={() => handlePrint('conta')}
            disabled={comanda.items.length === 0}
            title="Imprimir conta completa"
          >
            <Printer className="h-4 w-4 mr-2" />
            Imprimir
          </Button>
        )}
      </div>

      <ComandaCloseModal
        comanda={{
          id: comanda.id,
          subtotal: comanda.subtotal,
          mesa: comanda.mesa ? { name: comanda.mesa.name } : null,
        }}
        open={closeOpen && isOpen}
        onClose={() => setCloseOpen(false)}
        onSuccess={() => {
          router.refresh()
          router.push(comanda.mesa ? '/presencial/mesas' : '/presencial/comandas')
        }}
      />
    </div>
  )
}
