'use client'

import { useCallback, useEffect, useState } from 'react'
import { ArrowRightLeft, GitMerge, History, Loader2, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { SalaoComandaDetail, SalaoSnapshot } from '@/lib/presencial/types'
import { balcaoComandaDisplayLabel } from '@/lib/presencial/balcao-display'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import { toast } from '@/hooks/useToast'

type MesaHistoryRow = {
  id: string
  total: number
  guestCount: number | null
  closedAt: string | null
  createdAt: string
  itemsCount: number
  itemsPreview: Array<{ quantity: number; name: string }>
}

type Props = {
  comanda: SalaoComandaDetail
  salaoSnapshot: SalaoSnapshot | null
  onChanged: () => void
  onTransferComplete?: (mesaId: string) => void
}

export function SalaoComandaOpsPanel({
  comanda,
  salaoSnapshot,
  onChanged,
  onTransferComplete,
}: Props) {
  const [guestCount, setGuestCount] = useState(String(comanda.guestCount ?? ''))
  const [guestSaving, setGuestSaving] = useState(false)
  const [targetMesaId, setTargetMesaId] = useState('')
  const [transferBusy, setTransferBusy] = useState(false)
  const [mergeSourceId, setMergeSourceId] = useState('')
  const [mergeBusy, setMergeBusy] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyRows, setHistoryRows] = useState<MesaHistoryRow[]>([])

  const mesaId = comanda.mesa?.id ?? null
  const isMesa = Boolean(mesaId)

  useEffect(() => {
    setGuestCount(String(comanda.guestCount ?? ''))
  }, [comanda.guestCount, comanda.id])

  const saveGuestCount = async () => {
    setGuestSaving(true)
    try {
      const raw = guestCount.trim()
      const res = await fetch(`/api/presencial/comandas/${comanda.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guestCount: raw ? parseInt(raw, 10) : null }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar')
      toast({ title: 'Pessoas na mesa atualizado' })
      onChanged()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro',
        variant: 'destructive',
      })
    } finally {
      setGuestSaving(false)
    }
  }

  const runTransfer = async (mergeIfOccupied: boolean) => {
    if (!targetMesaId) {
      toast({ title: 'Selecione a mesa de destino', variant: 'destructive' })
      return
    }
    setTransferBusy(true)
    try {
      const res = await fetch(`/api/presencial/comandas/${comanda.id}/transfer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetMesaId, mergeIfOccupied }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.status === 409 && !mergeIfOccupied) {
        const ok = window.confirm(
          `${data.error ?? 'Mesa ocupada'}\n\nDeseja juntar as comandas na mesa de destino?`
        )
        if (ok) await runTransfer(true)
        return
      }
      if (!res.ok) throw new Error(data.error || 'Erro ao transferir')
      toast({
        title: data.merged ? 'Comandas unidas na mesa destino' : 'Mesa transferida',
      })
      onChanged()
      onTransferComplete?.(data.mesaId)
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao transferir',
        variant: 'destructive',
      })
    } finally {
      setTransferBusy(false)
    }
  }

  const runMerge = async () => {
    if (!mergeSourceId) {
      toast({ title: 'Selecione a comanda para juntar', variant: 'destructive' })
      return
    }
    if (
      !window.confirm(
        'Todos os itens da outra comanda serão movidos para esta e a comanda de origem será fechada. Continuar?'
      )
    ) {
      return
    }
    setMergeBusy(true)
    try {
      const res = await fetch(`/api/presencial/comandas/${comanda.id}/merge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceComandaId: mergeSourceId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao juntar')
      toast({ title: 'Comandas unidas' })
      setMergeSourceId('')
      onChanged()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao juntar',
        variant: 'destructive',
      })
    } finally {
      setMergeBusy(false)
    }
  }

  const loadHistory = useCallback(async () => {
    if (!mesaId) return
    setHistoryLoading(true)
    try {
      const res = await fetch(`/api/presencial/mesas/${mesaId}/history?limit=8`, {
        cache: 'no-store',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar histórico')
      setHistoryRows(data.comandas || [])
      setHistoryOpen(true)
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro',
        variant: 'destructive',
      })
    } finally {
      setHistoryLoading(false)
    }
  }, [mesaId])

  const otherMesas =
    salaoSnapshot?.mesas.filter((m) => m.id !== mesaId) ?? []

  const mergeCandidates = [
    ...(salaoSnapshot?.balcaoComandas.filter((c) => c.id !== comanda.id) ?? []).map((c) => ({
      id: c.id,
      label: balcaoComandaDisplayLabel(c),
    })),
    ...(salaoSnapshot?.mesas
      .filter((m) => m.openComanda && m.openComanda.id !== comanda.id)
      .map((m) => ({
        id: m.openComanda!.id,
        label: `${m.name} (${formatCurrency(m.openComanda!.total)})`,
      })) ?? []),
  ]

  return (
    <div className="lg:col-span-2 rounded-2xl border border-gray-200 dark:border-gray-700 bg-white/60 dark:bg-gray-900/40 p-4 space-y-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        Operações avançadas
      </p>

      <div className="flex flex-wrap items-end gap-2">
        <div className="w-24">
          <label className="text-xs text-gray-500 mb-1 flex items-center gap-1">
            <Users className="h-3 w-3" />
            Pessoas
          </label>
          <Input
            type="number"
            min={1}
            max={99}
            value={guestCount}
            onChange={(e) => setGuestCount(e.target.value.replace(/\D/g, '').slice(0, 2))}
            placeholder="—"
            className="h-9"
          />
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={guestSaving}
          onClick={() => void saveGuestCount()}
        >
          {guestSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar'}
        </Button>
      </div>

      {isMesa ? (
        <div className="space-y-2 pt-2 border-t border-gray-100 dark:border-gray-800">
          <p className="text-xs font-medium text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
            <ArrowRightLeft className="h-3.5 w-3.5" />
            Transferir para outra mesa
          </p>
          <div className="flex flex-wrap gap-2">
            <select
              value={targetMesaId}
              onChange={(e) => setTargetMesaId(e.target.value)}
              className="flex-1 min-w-[140px] h-9 rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-sm px-2"
            >
              <option value="">Mesa destino…</option>
              {otherMesas.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                  {m.zone ? ` (${m.zone})` : ''}
                  {m.openComanda ? ' · ocupada' : ''}
                </option>
              ))}
            </select>
            <Button
              type="button"
              size="sm"
              disabled={transferBusy || !targetMesaId}
              onClick={() => void runTransfer(false)}
            >
              {transferBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Transferir'}
            </Button>
          </div>
        </div>
      ) : null}

      {mergeCandidates.length > 0 ? (
        <div className="space-y-2 pt-2 border-t border-gray-100 dark:border-gray-800">
          <p className="text-xs font-medium text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
            <GitMerge className="h-3.5 w-3.5" />
            Juntar outra comanda aqui
          </p>
          <div className="flex flex-wrap gap-2">
            <select
              value={mergeSourceId}
              onChange={(e) => setMergeSourceId(e.target.value)}
              className="flex-1 min-w-[140px] h-9 rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-sm px-2"
            >
              <option value="">Comanda de origem…</option>
              {mergeCandidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={mergeBusy || !mergeSourceId}
              onClick={() => void runMerge()}
            >
              {mergeBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Juntar'}
            </Button>
          </div>
        </div>
      ) : null}

      {isMesa ? (
        <div className="pt-2 border-t border-gray-100 dark:border-gray-800">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="text-blue-600"
            disabled={historyLoading}
            onClick={() => void loadHistory()}
          >
            {historyLoading ? (
              <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
            ) : (
              <History className="h-4 w-4 mr-1.5" />
            )}
            Histórico da mesa
          </Button>
          {historyOpen ? (
            <ul className="mt-2 space-y-2 max-h-40 overflow-y-auto text-sm">
              {historyRows.length === 0 ? (
                <li className="text-gray-500">Nenhuma comanda fechada ainda.</li>
              ) : (
                historyRows.map((row) => (
                  <li
                    key={row.id}
                    className="rounded-lg border border-gray-100 dark:border-gray-800 px-3 py-2"
                  >
                    <div className="flex justify-between gap-2 font-medium">
                      <span>{formatCurrency(row.total)}</span>
                      <span className="text-xs text-gray-500">
                        {row.closedAt ? formatDateTime(row.closedAt) : '—'}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {row.itemsCount} item(ns)
                      {row.guestCount ? ` · ${row.guestCount} pessoa(s)` : ''}
                    </p>
                  </li>
                ))
              )}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
