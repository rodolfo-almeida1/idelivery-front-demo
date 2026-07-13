'use client'

import { useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Receipt, Plus, Minus, Trash2, ShoppingCart, X } from 'lucide-react'
import { toast } from '@/hooks/useToast'
import { formatCurrency } from '@/lib/utils/format'

interface Product {
  id: string
  name: string
  price: number
  image: string | null
}

interface Category {
  id: string
  name: string
  products: Product[]
}

interface CartItem {
  productId: string
  name: string
  unitPrice: number
  quantity: number
  notes?: string
}

interface ComandaOption {
  id: string
  mesa: { id: string; name: string } | null
  total: number
  status: string
}

interface PDVClientProps {
  categories: Category[]
}

export function PDVClient({ categories }: PDVClientProps) {
  const router = useRouter()
  const [cart, setCart] = useState<CartItem[]>([])
  const [sendOpen, setSendOpen] = useState(false)
  const [openComandas, setOpenComandas] = useState<ComandaOption[]>([])
  const [selectedComandaId, setSelectedComandaId] = useState<string>('')
  const [useNewComanda, setUseNewComanda] = useState(true)
  const [sending, setSending] = useState(false)

  const addToCart = useCallback((product: Product, qty: number = 1) => {
    setCart((prev) => {
      const i = prev.findIndex((x) => x.productId === product.id)
      if (i >= 0) {
        const next = [...prev]
        next[i] = { ...next[i], quantity: next[i].quantity + qty }
        return next
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          unitPrice: product.price,
          quantity: qty,
        },
      ]
    })
  }, [])

  const updateCartQty = useCallback((productId: string, delta: number) => {
    setCart((prev) => {
      const i = prev.findIndex((x) => x.productId === productId)
      if (i < 0) return prev
      const next = [...prev]
      const newQty = next[i].quantity + delta
      if (newQty <= 0) return prev.filter((_, j) => j !== i)
      next[i] = { ...next[i], quantity: newQty }
      return next
    })
  }, [])

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((x) => x.productId !== productId))
  }, [])

  const updateCartNotes = useCallback((productId: string, notes: string) => {
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId ? { ...item, notes: notes.slice(0, 300) } : item
      )
    )
  }, [])

  const cartTotal = cart.reduce(
    (s, i) => s + i.unitPrice * i.quantity,
    0
  )

  const openSendModal = useCallback(async () => {
    setSendOpen(true)
    setUseNewComanda(true)
    setSelectedComandaId('')
    try {
      const res = await fetch('/api/presencial/comandas?status=OPEN')
      if (res.ok) {
        const data = await res.json()
        setOpenComandas(data.comandas || [])
      }
    } catch (e) {
      console.error(e)
    }
  }, [])

  const sendToComanda = async () => {
    if (cart.length === 0) {
      toast({ title: 'Carrinho vazio', variant: 'destructive' })
      return
    }
    setSending(true)
    try {
      let comandaId = selectedComandaId
      if (useNewComanda || !comandaId) {
        const createRes = await fetch('/api/presencial/comandas', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mesaId: null }),
        })
        if (!createRes.ok) {
          const data = await createRes.json().catch(() => ({}))
          throw new Error(data.error || 'Erro ao criar comanda')
        }
        const { comanda } = await createRes.json()
        comandaId = comanda.id
      }
      const res = await fetch(`/api/presencial/comandas/${comandaId}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            notes: item.notes?.trim() || undefined,
          })),
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Erro ao adicionar itens na comanda')
      }
      setCart([])
      setSendOpen(false)
      toast({ title: 'Itens enviados para a comanda!' })
      router.refresh()
      router.push(`/presencial/comandas/${comandaId}`)
    } catch (err: unknown) {
      toast({
        title: err instanceof Error ? err.message : 'Erro ao enviar',
        variant: 'destructive',
      })
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] md:flex-row gap-4">
      {/* Cardápio */}
      <div className="flex-1 min-h-0 flex flex-col rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden">
        <div className="flex-shrink-0 p-3 border-b border-gray-200 dark:border-gray-700">
          <h2 className="font-semibold text-gray-900 dark:text-white">
            Cardápio
          </h2>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          {categories.map((cat) => (
            <div key={cat.id} className="mb-6">
              <p className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-2 sticky top-0 bg-white dark:bg-gray-800 py-1">
                {cat.name}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {cat.products.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addToCart(p, 1)}
                    className="text-left p-3 rounded-lg border border-gray-200 dark:border-gray-700 hover:border-blue-400 dark:hover:border-blue-600 hover:bg-blue-50/50 dark:hover:bg-blue-900/20 transition-colors"
                  >
                    <span className="font-medium block truncate text-sm text-gray-900 dark:text-white">
                      {p.name}
                    </span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {formatCurrency(p.price)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
          {categories.length === 0 && (
            <p className="text-gray-500 dark:text-gray-400 text-center py-8">
              Nenhuma categoria ou produto ativo. Cadastre em Produtos.
            </p>
          )}
        </div>
      </div>

      {/* Carrinho */}
      <div className="w-full md:w-96 flex-shrink-0 flex flex-col rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden">
        <div className="flex-shrink-0 p-3 border-b border-gray-200 dark:border-gray-700 flex items-center gap-2">
          <ShoppingCart className="h-5 w-5 text-gray-600 dark:text-gray-400" />
          <h2 className="font-semibold text-gray-900 dark:text-white">
            Carrinho
          </h2>
        </div>
        <div className="flex-1 overflow-y-auto p-3 divide-y divide-gray-100 dark:divide-gray-700">
          {cart.length === 0 ? (
            <p className="text-sm text-gray-500 dark:text-gray-400 py-6 text-center">
              Clique nos itens do cardápio para adicionar.
            </p>
          ) : (
            cart.map((item) => (
              <div
                key={item.productId}
                className="flex items-center justify-between gap-2 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                    {item.name}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {item.quantity} × {formatCurrency(item.unitPrice)} ={' '}
                    {formatCurrency(item.unitPrice * item.quantity)}
                  </p>
                  <Input
                    value={item.notes || ''}
                    onChange={(e) => updateCartNotes(item.productId, e.target.value)}
                    placeholder="Obs. do item"
                    className="mt-2 h-8 text-xs"
                    maxLength={300}
                  />
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => updateCartQty(item.productId, -1)}
                    className="h-8 w-8 rounded border border-gray-300 dark:border-gray-600 flex items-center justify-center text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="w-7 text-center text-sm tabular-nums">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateCartQty(item.productId, 1)}
                    className="h-8 w-8 rounded border border-gray-300 dark:border-gray-600 flex items-center justify-center text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFromCart(item.productId)}
                    className="p-1.5 rounded hover:bg-red-100 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400"
                    aria-label="Remover"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
        <div className="flex-shrink-0 p-3 border-t border-gray-200 dark:border-gray-700 space-y-2">
          <div className="flex justify-between text-lg font-bold">
            <span className="text-gray-700 dark:text-gray-300">Total</span>
            <span>{formatCurrency(cartTotal)}</span>
          </div>
          <Button
            className="w-full gap-2 bg-blue-600 hover:bg-blue-700"
            disabled={cart.length === 0}
            onClick={openSendModal}
          >
            <Receipt className="h-4 w-4" />
            Enviar para comanda
          </Button>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            <Link
              href="/presencial/comandas"
              className="text-blue-600 dark:text-blue-400 hover:underline"
            >
              Ver comandas
            </Link>
          </p>
        </div>
      </div>

      {/* Modal Enviar para comanda */}
      {sendOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 w-full max-w-md">
            <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                Enviar para comanda
              </h2>
              <button
                type="button"
                onClick={() => !sending && setSendOpen(false)}
                className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-4 space-y-4">
              <div className="space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="comandaTarget"
                    checked={useNewComanda}
                    onChange={() => {
                      setUseNewComanda(true)
                      setSelectedComandaId('')
                    }}
                    className="rounded-full"
                  />
                  <span className="text-gray-900 dark:text-white">
                    Nova comanda (balcão)
                  </span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="comandaTarget"
                    checked={!useNewComanda}
                    onChange={() => setUseNewComanda(false)}
                    className="rounded-full"
                  />
                  <span className="text-gray-900 dark:text-white">
                    Comanda existente
                  </span>
                </label>
              </div>
              {!useNewComanda && (
                <div>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">
                    Selecione a comanda:
                  </p>
                  <select
                    value={selectedComandaId}
                    onChange={(e) => setSelectedComandaId(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white px-3 py-2"
                  >
                    <option value="">-- Selecione --</option>
                    {openComandas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.mesa?.name ?? 'Balcão'} — {formatCurrency(c.total)}
                      </option>
                    ))}
                  </select>
                  {openComandas.length === 0 && (
                    <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                      Nenhuma comanda aberta. Use &quot;Nova comanda&quot;.
                    </p>
                  )}
                </div>
              )}
            </div>
            <div className="flex gap-2 p-4 border-t border-gray-200 dark:border-gray-700">
              <Button
                variant="outline"
                className="flex-1"
                disabled={sending}
                onClick={() => setSendOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                className="flex-1 bg-blue-600 hover:bg-blue-700"
                disabled={
                  sending ||
                  (!useNewComanda &&
                    (openComandas.length === 0 || !selectedComandaId))
                }
                onClick={sendToComanda}
              >
                {sending ? 'Enviando...' : 'Enviar'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
