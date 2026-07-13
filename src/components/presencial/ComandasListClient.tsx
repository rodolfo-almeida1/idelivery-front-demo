'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Plus, Receipt, X } from 'lucide-react'
import { toast } from '@/hooks/useToast'
import { formatCurrency } from '@/lib/utils/format'
import { formatDateTime } from '@/lib/utils/format'

interface Mesa {
  id: string
  name: string
  status: string
}

interface ComandaItem {
  id: string
  quantity: number
  unitPrice: number
  totalPrice: number
  product?: { id: string; name: string }
}

interface Comanda {
  id: string
  status: 'OPEN' | 'CLOSED'
  subtotal: number
  discount: number
  total: number
  closedAt: string | null
  createdAt: string
  updatedAt: string
  mesa: { id: string; name: string } | null
  items: ComandaItem[]
}

interface ComandasListClientProps {
  initialComandas: Comanda[]
}

export function ComandasListClient({ initialComandas }: ComandasListClientProps) {
  const router = useRouter()
  const [comandas, setComandas] = useState<Comanda[]>(initialComandas)
  const [filter, setFilter] = useState<'all' | 'OPEN' | 'CLOSED'>('all')
  const [newOpen, setNewOpen] = useState(false)
  const [mesas, setMesas] = useState<Mesa[]>([])
  const [selectedMesaId, setSelectedMesaId] = useState<string>('')
  const [loading, setLoading] = useState(false)

  const loadComandas = useCallback(async () => {
    try {
      const url = filter === 'all' ? '/api/presencial/comandas' : `/api/presencial/comandas?status=${filter}`
      const res = await fetch(url)
      if (res.ok) {
        const data = await res.json()
        setComandas(data.comandas || [])
      }
    } catch (e) {
      console.error(e)
    }
  }, [filter])

  useEffect(() => {
    void loadComandas()
  }, [loadComandas])

  const loadMesas = async () => {
    try {
      const res = await fetch('/api/presencial/mesas')
      if (res.ok) {
        const data = await res.json()
        setMesas(data.mesas || [])
        setSelectedMesaId('')
      }
    } catch (e) {
      console.error(e)
    }
  }

  useEffect(() => {
    if (newOpen) loadMesas()
  }, [newOpen])

  const handleNewComanda = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const res = await fetch('/api/presencial/comandas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mesaId: selectedMesaId || null }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Erro ao criar comanda')
      }
      const { comanda } = await res.json()
      toast({ title: 'Comanda criada!' })
      setNewOpen(false)
      router.push(`/presencial/comandas/${comanda.id}`)
      router.refresh()
    } catch (err: unknown) {
      toast({
        title: err instanceof Error ? err.message : 'Erro ao criar comanda',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  const list = comandas

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-2">
          <Button
            variant={filter === 'all' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('all')}
          >
            Todas
          </Button>
          <Button
            variant={filter === 'OPEN' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('OPEN')}
          >
            Abertas
          </Button>
          <Button
            variant={filter === 'CLOSED' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('CLOSED')}
          >
            Fechadas
          </Button>
        </div>
        <Button
          onClick={() => setNewOpen(true)}
          className="bg-blue-600 hover:bg-blue-700 text-white"
        >
          <Plus className="h-4 w-4 mr-2" />
          Nova comanda
        </Button>
      </div>

      <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 dark:bg-gray-700/50">
              <tr>
                <th className="text-left py-3 px-4 font-medium text-gray-700 dark:text-gray-300">
                  Mesa / Balcão
                </th>
                <th className="text-left py-3 px-4 font-medium text-gray-700 dark:text-gray-300">
                  Status
                </th>
                <th className="text-right py-3 px-4 font-medium text-gray-700 dark:text-gray-300">
                  Total
                </th>
                <th className="text-left py-3 px-4 font-medium text-gray-700 dark:text-gray-300">
                  Atualizado
                </th>
                <th className="w-20 py-3 px-4" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {list.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-gray-500 dark:text-gray-400">
                    Nenhuma comanda. Clique em &quot;Nova comanda&quot; para criar.
                  </td>
                </tr>
              ) : (
                list.map((c) => (
                  <tr key={c.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/30">
                    <td className="py-3 px-4 font-medium text-gray-900 dark:text-white">
                      {c.mesa ? c.mesa.name : 'Balcão'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                          c.status === 'OPEN'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400'
                            : 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400'
                        }`}
                      >
                        {c.status === 'OPEN' ? 'Aberta' : 'Fechada'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-medium text-gray-900 dark:text-white">
                      {formatCurrency(c.total)}
                    </td>
                    <td className="py-3 px-4 text-gray-500 dark:text-gray-400">
                      {formatDateTime(c.updatedAt)}
                    </td>
                    <td className="py-3 px-4">
                      <Link
                        href={`/presencial/comandas/${c.id}`}
                        className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline text-sm font-medium"
                      >
                        Abrir <Receipt className="h-3.5 w-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {newOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                Nova comanda
              </h2>
              <button
                type="button"
                onClick={() => setNewOpen(false)}
                className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleNewComanda} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Mesa (opcional)
                </label>
                <select
                  value={selectedMesaId}
                  onChange={(e) => setSelectedMesaId(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white px-3 py-2"
                >
                  <option value="">Balcão</option>
                  {mesas.filter((m) => m.status === 'FREE').map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setNewOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={loading} className="bg-blue-600 hover:bg-blue-700">
                  {loading ? 'Criando...' : 'Criar'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
