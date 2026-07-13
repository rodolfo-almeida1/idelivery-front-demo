'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarPlus, Loader2, UserCheck, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/hooks/useToast'
import { formatDateTime } from '@/lib/utils/format'
import type { MesaReservationRow } from '@/lib/presencial/reservation-types'
import {
  RESERVATION_STATUS_LABEL,
  reservationStatusClass,
} from '@/lib/presencial/reservation-labels'
import type { MesaReservationStatus } from '@prisma/client'
import { cn } from '@/lib/utils'
import Link from 'next/link'

type MesaOption = { id: string; name: string; zone?: string | null }

type Props = {
  mesas: MesaOption[]
}

function todayIsoDate(): string {
  const d = new Date()
  return d.toISOString().slice(0, 10)
}

export function ReservasPanel({ mesas }: Props) {
  const [reservas, setReservas] = useState<MesaReservationRow[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [guestName, setGuestName] = useState('')
  const [guestPhone, setGuestPhone] = useState('')
  const [partySize, setPartySize] = useState('2')
  const [date, setDate] = useState(todayIsoDate())
  const [time, setTime] = useState('19:00')
  const [mesaId, setMesaId] = useState('')
  const [notes, setNotes] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const from = new Date()
      from.setHours(0, 0, 0, 0)
      const to = new Date(from)
      to.setDate(to.getDate() + 14)
      const res = await fetch(
        `/api/presencial/reservas?from=${from.toISOString()}&to=${to.toISOString()}`,
        { cache: 'no-store' }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar')
      setReservas(data.reservas || [])
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const upcoming = useMemo(() => {
    const now = Date.now()
    return reservas.filter(
      (r) =>
        (r.status === 'PENDING' || r.status === 'CONFIRMED') &&
        new Date(r.scheduledAt).getTime() >= now - 30 * 60 * 1000
    )
  }, [reservas])

  const resetForm = () => {
    setGuestName('')
    setGuestPhone('')
    setPartySize('2')
    setDate(todayIsoDate())
    setTime('19:00')
    setMesaId('')
    setNotes('')
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch('/api/presencial/reservas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guestName,
          guestPhone: guestPhone || undefined,
          partySize: parseInt(partySize, 10) || 2,
          date,
          time,
          mesaId: mesaId || undefined,
          notes: notes || undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao criar')
      toast({ title: 'Reserva criada' })
      setFormOpen(false)
      resetForm()
      void load()
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Erro',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const patchStatus = async (id: string, status: MesaReservationStatus) => {
    try {
      const res = await fetch(`/api/presencial/reservas/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro')
      void load()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro',
        variant: 'destructive',
      })
    }
  }

  const seatGuest = async (r: MesaReservationRow) => {
    try {
      const res = await fetch(`/api/presencial/reservas/${r.id}/seat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ openComanda: true }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro')
      toast({ title: 'Cliente na mesa — comanda aberta no PDV' })
      void load()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro',
        variant: 'destructive',
      })
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Reservas dos próximos 14 dias. Ao chegar, use &quot;Sentar&quot; para abrir a comanda.
        </p>
        <Button
          type="button"
          size="sm"
          className="bg-violet-600 hover:bg-violet-700"
          onClick={() => setFormOpen(true)}
        >
          <CalendarPlus className="h-4 w-4 mr-1.5" />
          Nova reserva
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
        </div>
      ) : upcoming.length === 0 ? (
        <p className="text-sm text-gray-500 py-8 text-center border border-dashed rounded-xl">
          Nenhuma reserva ativa no período.
        </p>
      ) : (
        <ul className="space-y-2">
          {upcoming.map((r) => (
            <li
              key={r.id}
              className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/50 p-4 flex flex-wrap gap-3 justify-between"
            >
              <div className="min-w-0">
                <p className="font-semibold text-gray-900 dark:text-white">{r.guestName}</p>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {formatDateTime(r.scheduledAt)} · {r.partySize} pessoa(s)
                  {r.mesa ? ` · ${r.mesa.name}` : ' · mesa a definir'}
                </p>
                {r.guestPhone ? (
                  <p className="text-xs text-gray-500 mt-0.5">{r.guestPhone}</p>
                ) : null}
                {r.notes ? <p className="text-xs text-gray-500 mt-1">{r.notes}</p> : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    'text-xs font-semibold px-2 py-0.5 rounded-full',
                    reservationStatusClass(r.status)
                  )}
                >
                  {RESERVATION_STATUS_LABEL[r.status]}
                </span>
                {(r.status === 'PENDING' || r.status === 'CONFIRMED') && r.mesaId ? (
                  <>
                    <Button type="button" size="sm" variant="outline" onClick={() => void seatGuest(r)}>
                      <UserCheck className="h-4 w-4 mr-1" />
                      Sentar
                    </Button>
                    <Link
                      href="/pdv?tab=mesas"
                      className="inline-flex h-8 items-center justify-center rounded-md px-3 text-sm font-medium text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
                    >
                      PDV
                    </Link>
                  </>
                ) : null}
                {r.status === 'PENDING' || r.status === 'CONFIRMED' ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-red-600"
                    onClick={() => void patchStatus(r.id, 'CANCELLED')}
                  >
                    Cancelar
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      {formOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-xl w-full max-w-md p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">Nova reserva</h2>
              <button type="button" onClick={() => setFormOpen(false)} className="p-1 rounded-lg hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={submit} className="space-y-3">
              <div>
                <Label>Nome *</Label>
                <Input value={guestName} onChange={(e) => setGuestName(e.target.value)} required className="mt-1" />
              </div>
              <div>
                <Label>Telefone</Label>
                <Input value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} className="mt-1" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Data *</Label>
                  <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required className="mt-1" />
                </div>
                <div>
                  <Label>Hora *</Label>
                  <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} required className="mt-1" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Pessoas</Label>
                  <Input
                    type="number"
                    min={1}
                    max={99}
                    value={partySize}
                    onChange={(e) => setPartySize(e.target.value)}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>Mesa</Label>
                  <select
                    value={mesaId}
                    onChange={(e) => setMesaId(e.target.value)}
                    className="mt-1 w-full h-10 rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-sm px-2"
                  >
                    <option value="">A definir</option>
                    {mesas.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                        {m.zone ? ` (${m.zone})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <Label>Observações</Label>
                <Input value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={saving} className="bg-violet-600 hover:bg-violet-700">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}
