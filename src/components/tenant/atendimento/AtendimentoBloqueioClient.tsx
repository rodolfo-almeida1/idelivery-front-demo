'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Ban, Trash2 } from 'lucide-react'
import { toast } from '@/hooks/useToast'

type BlockedItem = {
  contactId: string
  phone: string
  name: string | null
  blockedAt: string
}

export function AtendimentoBloqueioClient() {
  const [items, setItems] = useState<BlockedItem[]>([])
  const [loading, setLoading] = useState(true)
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/tenant/whatsapp-block-list', { cache: 'no-store' })
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const block = async () => {
    setBusy(true)
    try {
      const res = await fetch('/api/tenant/whatsapp-block-list', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      })
      if (res.ok) {
        setPhone('')
        void load()
        toast({ title: 'Contato bloqueado', description: 'O agente não responderá este número.' })
      } else {
        const err = await res.json().catch(() => ({}))
        toast({ title: err.error || 'Erro', variant: 'destructive' })
      }
    } finally {
      setBusy(false)
    }
  }

  const unblock = async (item: BlockedItem) => {
    const res = await fetch('/api/tenant/whatsapp-block-list', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contactId: item.contactId }),
    })
    if (res.ok) {
      void load()
      toast({ title: 'Contato desbloqueado' })
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Lista de bloqueio</h2>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          Números bloqueados não recebem respostas do agente automático.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Label htmlFor="block-phone">Telefone (com DDD)</Label>
          <Input
            id="block-phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="81999999999"
            className="mt-1"
          />
        </div>
        <Button type="button" disabled={busy} onClick={block} className="bg-red-600 hover:bg-red-700 shrink-0">
          <Ban className="mr-2 h-4 w-4" />
          Bloquear
        </Button>
      </div>

      {loading ? (
        <p className="text-sm text-gray-500">Carregando…</p>
      ) : items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-gray-300 py-8 text-center text-sm text-gray-500 dark:border-gray-600">
          Nenhum número bloqueado.
        </p>
      ) : (
        <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200 dark:divide-gray-700 dark:border-gray-700">
          {items.map((item) => (
            <li key={item.contactId} className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="font-medium text-gray-900 dark:text-white">
                  {item.name || item.phone || item.contactId}
                </p>
                <p className="text-xs text-gray-500">{item.phone}</p>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={() => unblock(item)}>
                <Trash2 className="mr-1 h-3.5 w-3.5" />
                Desbloquear
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
