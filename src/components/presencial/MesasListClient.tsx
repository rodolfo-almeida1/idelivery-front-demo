'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Plus,
  Pencil,
  Trash2,
  X,
  LayoutGrid,
  List,
  Receipt,
  QrCode,
  Copy,
  ExternalLink,
  CreditCard,
} from 'lucide-react'
import { ComandaCloseModal, type ComandaCloseTarget } from '@/components/presencial/ComandaCloseModal'
import { toast } from '@/hooks/useToast'
import { formatCurrency } from '@/lib/utils/format'

type MesaStatus = 'FREE' | 'OCCUPIED' | 'BILL_REQUESTED'

interface Mesa {
  id: string
  name: string
  zone?: string | null
  status: MesaStatus
  order: number
}

interface OpenComanda {
  id: string
  total: number
  mesaId: string | null
}

interface MesasListClientProps {
  initialMesas: Mesa[]
  tenantSlug: string
}

export function MesasListClient({ initialMesas, tenantSlug }: MesasListClientProps) {
  const router = useRouter()
  const [mesas, setMesas] = useState<Mesa[]>(initialMesas)
  const [viewMode, setViewMode] = useState<'lista' | 'mapa'>('mapa')
  const [openComandas, setOpenComandas] = useState<OpenComanda[]>([])
  const [createOpen, setCreateOpen] = useState(false)
  const [createName, setCreateName] = useState('')
  const [createZone, setCreateZone] = useState('')
  const [createLoading, setCreateLoading] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editZone, setEditZone] = useState('')
  const [openLoading, setOpenLoading] = useState<string | null>(null)
  const [qrMesa, setQrMesa] = useState<Mesa | null>(null)
  const [closeTarget, setCloseTarget] = useState<ComandaCloseTarget | null>(null)
  const [closeLoading, setCloseLoading] = useState<string | null>(null)

  const getMesaUrl = (mesaId: string) => {
    if (typeof window === 'undefined') return ''
    return `${window.location.origin}/${tenantSlug}/mesa/${mesaId}`
  }

  const getQrImageUrl = (mesaId: string) => {
    const url = getMesaUrl(mesaId)
    return `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(url)}&margin=16`
  }

  const handleCopyUrl = (mesaId: string) => {
    navigator.clipboard.writeText(getMesaUrl(mesaId))
    toast({ title: 'Link copiado!' })
  }

  const mesaToComanda = Object.fromEntries(
    openComandas.filter((c) => c.mesaId).map((c) => [c.mesaId!, c])
  )

  useEffect(() => {
    if (viewMode === 'mapa') {
      fetch('/api/presencial/comandas?status=OPEN')
        .then((r) => r.ok ? r.json() : [])
        .then((data) => setOpenComandas(data.comandas || data || []))
        .catch(() => setOpenComandas([]))
    }
  }, [viewMode])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!createName.trim()) {
      toast({ title: 'Digite o nome da mesa', variant: 'destructive' })
      return
    }
    setCreateLoading(true)
    try {
      const res = await fetch('/api/presencial/mesas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: createName.trim(),
          zone: createZone.trim() || null,
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Erro ao criar mesa')
      }
      const { mesa } = await res.json()
      setMesas((prev) => [...prev, mesa])
      toast({ title: 'Mesa criada com sucesso!' })
      setCreateOpen(false)
      setCreateName('')
      setCreateZone('')
      router.refresh()
    } catch (err: unknown) {
      toast({
        title: err instanceof Error ? err.message : 'Erro ao criar mesa',
        variant: 'destructive',
      })
    } finally {
      setCreateLoading(false)
    }
  }

  const startEdit = (m: Mesa) => {
    setEditingId(m.id)
    setEditName(m.name)
    setEditZone(m.zone ?? '')
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditName('')
    setEditZone('')
  }

  const handleUpdate = async (id: string) => {
    if (!editName.trim()) {
      toast({ title: 'Nome não pode ser vazio', variant: 'destructive' })
      return
    }
    try {
      const res = await fetch(`/api/presencial/mesas/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editName.trim(),
          zone: editZone.trim() || null,
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Erro ao atualizar mesa')
      }
      const { mesa } = await res.json()
      setMesas((prev) => prev.map((x) => (x.id === id ? mesa : x)))
      setEditingId(null)
      setEditName('')
      toast({ title: 'Mesa atualizada!' })
      router.refresh()
    } catch (err: unknown) {
      toast({
        title: err instanceof Error ? err.message : 'Erro ao atualizar',
        variant: 'destructive',
      })
    }
  }

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Excluir a mesa "${name}"?`)) return
    try {
      const res = await fetch(`/api/presencial/mesas/${id}`, { method: 'DELETE' })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Erro ao excluir mesa')
      }
      setMesas((prev) => prev.filter((x) => x.id !== id))
      toast({ title: 'Mesa excluída.' })
      router.refresh()
    } catch (err: unknown) {
      toast({
        title: err instanceof Error ? err.message : 'Erro ao excluir',
        variant: 'destructive',
      })
    }
  }

  const handleFecharConta = async (mesa: Mesa, comandaId: string) => {
    setCloseLoading(comandaId)
    try {
      const res = await fetch(`/api/presencial/comandas/${comandaId}`)
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Erro ao carregar comanda')
      }
      const { comanda } = await res.json()
      if (comanda.status !== 'OPEN' || !comanda.items?.length) {
        toast({
          title: 'Comanda vazia ou já fechada',
          variant: 'destructive',
        })
        return
      }
      setCloseTarget({
        id: comanda.id,
        subtotal: comanda.subtotal,
        mesa: { name: mesa.name },
      })
    } catch (err: unknown) {
      toast({
        title: err instanceof Error ? err.message : 'Erro',
        variant: 'destructive',
      })
    } finally {
      setCloseLoading(null)
    }
  }

  const handleOpenMesa = async (mesa: Mesa) => {
    if (mesa.status === 'OCCUPIED') {
      const comanda = mesaToComanda[mesa.id]
      if (comanda) router.push(`/presencial/comandas/${comanda.id}`)
      return
    }
    setOpenLoading(mesa.id)
    try {
      const res = await fetch('/api/presencial/comandas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mesaId: mesa.id }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Erro ao abrir comanda')
      }
      const { comanda } = await res.json()
      toast({ title: 'Comanda aberta!' })
      router.push(`/presencial/comandas/${comanda.id}`)
      router.refresh()
    } catch (err: unknown) {
      toast({
        title: err instanceof Error ? err.message : 'Erro ao abrir comanda',
        variant: 'destructive',
      })
    } finally {
      setOpenLoading(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-2">
          <Button
            type="button"
            variant={viewMode === 'mapa' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setViewMode('mapa')}
            className={viewMode === 'mapa' ? 'bg-blue-600 hover:bg-blue-700' : ''}
          >
            <LayoutGrid className="h-4 w-4 mr-1.5" />
            Mapa
          </Button>
          <Button
            type="button"
            variant={viewMode === 'lista' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setViewMode('lista')}
            className={viewMode === 'lista' ? 'bg-blue-600 hover:bg-blue-700' : ''}
          >
            <List className="h-4 w-4 mr-1.5" />
            Lista
          </Button>
        </div>
        <Button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="bg-blue-600 hover:bg-blue-700 text-white"
        >
          <Plus className="h-4 w-4 mr-2" />
          Nova mesa
        </Button>
      </div>

      {/* Mapa visual de mesas */}
      {viewMode === 'mapa' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
          {mesas.map((m) => {
            const comanda = mesaToComanda[m.id]
            const isFree = m.status === 'FREE'
            return (
              <div key={m.id} className="relative group">
                <button
                  type="button"
                  onClick={() => handleOpenMesa(m)}
                  disabled={openLoading !== null}
                  className={`w-full flex flex-col items-center justify-center p-5 rounded-xl border-2 transition-all min-h-[120px] ${
                    isFree
                      ? 'border-green-300 dark:border-green-700 bg-green-50 dark:bg-green-900/20 hover:bg-green-100 dark:hover:bg-green-900/30 hover:border-green-400 dark:hover:border-green-600'
                      : 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 hover:bg-amber-100 dark:hover:bg-amber-900/30 hover:border-amber-400 dark:hover:border-amber-600'
                  }`}
                >
                  <span className="font-bold text-lg text-gray-900 dark:text-white">
                    {m.name}
                  </span>
                  <span
                    className={`mt-1 text-xs font-medium px-2 py-0.5 rounded ${
                      isFree
                        ? 'bg-green-200 dark:bg-green-800 text-green-800 dark:text-green-200'
                        : 'bg-amber-200 dark:bg-amber-800 text-amber-800 dark:text-amber-200'
                    }`}
                  >
                    {isFree ? 'Livre' : 'Ocupada'}
                  </span>
                  {comanda && (
                    <span className="mt-2 flex items-center gap-1 text-sm font-semibold text-gray-700 dark:text-gray-300">
                      <Receipt className="h-4 w-4" />
                      {formatCurrency(comanda.total)}
                    </span>
                  )}
                  {openLoading === m.id && (
                    <span className="mt-2 text-xs text-gray-500 animate-pulse">
                      Abrindo...
                    </span>
                  )}
                </button>
                {!isFree && comanda && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleFecharConta(m, comanda.id)
                    }}
                    disabled={closeLoading === comanda.id}
                    className="absolute bottom-1.5 left-1.5 right-1.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex items-center justify-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    Fechar conta
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setQrMesa(m) }}
                  className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-white/80 dark:bg-gray-800/80 hover:bg-white dark:hover:bg-gray-700 text-gray-500 hover:text-blue-600 shadow-sm transition-colors opacity-0 group-hover:opacity-100"
                  title="Ver QR Code"
                >
                  <QrCode className="h-4 w-4" />
                </button>
              </div>
            )
          })}
        </div>
      )}

      {/* Lista (modo tabela) */}
      {viewMode === 'lista' && (
      <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 dark:bg-gray-700/50">
            <tr>
              <th className="text-left py-3 px-4 font-medium text-gray-700 dark:text-gray-300">
                Mesa
              </th>
              <th className="text-left py-3 px-4 font-medium text-gray-700 dark:text-gray-300">
                Status
              </th>
              <th className="w-24 py-3 px-4" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
            {mesas.length === 0 ? (
              <tr>
                <td colSpan={3} className="py-8 text-center text-gray-500 dark:text-gray-400">
                  Nenhuma mesa. Clique em &quot;Nova mesa&quot; para criar.
                </td>
              </tr>
            ) : (
              mesas.map((m) => (
                <tr key={m.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/30">
                  <td className="py-3 px-4">
                    {editingId === m.id ? (
                      <div className="flex flex-col gap-1 max-w-[200px]">
                        <Input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="dark:bg-gray-700"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleUpdate(m.id)
                            if (e.key === 'Escape') cancelEdit()
                          }}
                        />
                        <Input
                          value={editZone}
                          onChange={(e) => setEditZone(e.target.value)}
                          placeholder="Zona"
                          className="dark:bg-gray-700 text-sm"
                        />
                      </div>
                    ) : (
                      <div>
                        <span className="font-medium text-gray-900 dark:text-white">{m.name}</span>
                        {m.zone ? (
                          <p className="text-xs text-gray-500 dark:text-gray-400">{m.zone}</p>
                        ) : null}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                        m.status === 'FREE'
                          ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400'
                      }`}
                    >
                      {m.status === 'FREE' ? 'Livre' : 'Ocupada'}
                    </span>
                  </td>
                  <td className="py-3 px-4 flex items-center gap-1">
                    {editingId === m.id ? (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleUpdate(m.id)}
                          className="h-8 text-green-600 hover:text-green-700"
                        >
                          Salvar
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={cancelEdit}
                          className="h-8"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setQrMesa(m)}
                          className="p-1.5 rounded hover:bg-blue-100 dark:hover:bg-blue-900/30 text-blue-600 dark:text-blue-400"
                          aria-label="QR Code"
                        >
                          <QrCode className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(m)}
                          className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-600 dark:text-gray-400"
                          aria-label="Editar"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(m.id, m.name)}
                          className="p-1.5 rounded hover:bg-red-100 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400"
                          aria-label="Excluir"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      )}

      {/* Modal QR Code */}
      {qrMesa && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl border border-gray-200 dark:border-gray-700 w-full max-w-sm p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                  QR Code — {qrMesa.name}
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  O cliente escaneia e faz o pedido direto na mesa
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQrMesa(null)}
                className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex justify-center mb-4">
              <div className="bg-white p-2 rounded-xl border border-gray-200 shadow-sm">
                <Image
                  src={getQrImageUrl(qrMesa.id)}
                  alt={`QR ${qrMesa.name}`}
                  width={240}
                  height={240}
                  unoptimized
                />
              </div>
            </div>

            <p className="text-xs text-center text-gray-500 dark:text-gray-400 mb-4 break-all">
              {typeof window !== 'undefined' ? getMesaUrl(qrMesa.id) : ''}
            </p>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1 gap-2"
                onClick={() => handleCopyUrl(qrMesa.id)}
              >
                <Copy className="h-4 w-4" />
                Copiar link
              </Button>
              <Button
                type="button"
                className="flex-1 gap-2 bg-blue-600 hover:bg-blue-700 text-white"
                onClick={() => window.open(getMesaUrl(qrMesa.id), '_blank')}
              >
                <ExternalLink className="h-4 w-4" />
                Abrir
              </Button>
            </div>

            <p className="text-xs text-center text-gray-400 mt-3">
              Imprima ou coloque o QR em um suporte na mesa.
            </p>
          </div>
        </div>
      )}

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                Nova mesa
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <Label htmlFor="mesa-name">Nome *</Label>
                <Input
                  id="mesa-name"
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  placeholder="Ex: Mesa 1"
                  className="mt-1 dark:bg-gray-700 dark:border-gray-600"
                  required
                />
              </div>
              <div>
                <Label htmlFor="mesa-zone">Zona (opcional)</Label>
                <Input
                  id="mesa-zone"
                  value={createZone}
                  onChange={(e) => setCreateZone(e.target.value)}
                  placeholder="Ex: Salão, Varanda"
                  className="mt-1 dark:bg-gray-700 dark:border-gray-600"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={createLoading} className="bg-blue-600 hover:bg-blue-700">
                  {createLoading ? 'Criando...' : 'Criar'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {closeTarget && (
        <ComandaCloseModal
          comanda={closeTarget}
          open={!!closeTarget}
          onClose={() => setCloseTarget(null)}
          onSuccess={() => {
            setCloseTarget(null)
            router.refresh()
            fetch('/api/presencial/comandas?status=OPEN')
              .then((r) => (r.ok ? r.json() : { comandas: [] }))
              .then((data) => setOpenComandas(data.comandas || data || []))
              .catch(() => setOpenComandas([]))
          }}
        />
      )}
    </div>
  )
}
