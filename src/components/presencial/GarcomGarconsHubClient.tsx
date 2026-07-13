'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from '@/hooks/useToast'
import { formatBrazilPhoneForInput, normalizeDigits } from '@/lib/utils/brazil-phone'
import { Pencil, Trash2, UserPlus } from 'lucide-react'

type WaiterRow = {
  id: string
  name: string
  phone: string | null
  isActive: boolean
  order: number
}

type MesaRow = {
  id: string
  name: string
  zone: string | null
  assignedWaiterId: string | null
  assignedWaiter?: { id: string; name: string } | null
}

function displayPhone(phone: string | null): string {
  if (!phone) return 'Sem telefone'
  return formatBrazilPhoneForInput(phone) || phone
}

const IOS_STORE_URL = process.env.NEXT_PUBLIC_WAITER_APP_IOS_URL?.trim() || ''
const ANDROID_STORE_URL = process.env.NEXT_PUBLIC_WAITER_APP_ANDROID_URL?.trim() || ''

export function GarcomGarconsHubClient() {
  const storeHint = 'App iDelivery Garçom — bundle com.idelivery.waiter'
  const loginHint =
    'No app: telefone cadastrado abaixo + PIN. Ative o módulo em Configurações → Salão → Garçom.'

  const [waiters, setWaiters] = useState<WaiterRow[]>([])
  const [mesas, setMesas] = useState<MesaRow[]>([])
  const [pushScope, setPushScope] = useState<'all' | 'mesa_assigned'>('all')
  const [loading, setLoading] = useState(true)
  const [mesaAssignBusy, setMesaAssignBusy] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [pin, setPin] = useState('')
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editPhone, setEditPhone] = useState('')
  const [editPin, setEditPin] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [waitersRes, mesasRes, settingsRes] = await Promise.all([
        fetch('/api/presencial/waiters'),
        fetch('/api/presencial/mesas'),
        fetch('/api/tenant/settings'),
      ])
      const waitersData = await waitersRes.json().catch(() => ({}))
      const mesasData = await mesasRes.json().catch(() => ({}))
      const settingsData = await settingsRes.json().catch(() => ({}))
      if (!waitersRes.ok) throw new Error(waitersData.error || 'Erro ao listar garçons')
      if (!mesasRes.ok) throw new Error(mesasData.error || 'Erro ao listar mesas')
      setWaiters(waitersData.waiters || [])
      setMesas(mesasData.mesas || [])
      setPushScope(
        settingsData.presencialGarcomPushScope === 'mesa_assigned' ? 'mesa_assigned' : 'all'
      )
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [])

  const assignMesaWaiter = async (mesaId: string, waiterId: string | null) => {
    setMesaAssignBusy(mesaId)
    try {
      const res = await fetch(`/api/presencial/mesas/${mesaId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignedWaiterId: waiterId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar')
      setMesas((prev) =>
        prev.map((m) =>
          m.id === mesaId
            ? {
                ...m,
                assignedWaiterId: data.mesa?.assignedWaiterId ?? waiterId,
                assignedWaiter: data.mesa?.assignedWaiter ?? null,
              }
            : m
        )
      )
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Erro',
        variant: 'destructive',
      })
    } finally {
      setMesaAssignBusy(null)
    }
  }

  useEffect(() => {
    void load()
  }, [load])

  const criar = async (e: React.FormEvent) => {
    e.preventDefault()
    const phoneDigits = normalizeDigits(phone)
    const pinDigits = pin.replace(/\D/g, '')
    if (!name.trim() || phoneDigits.length < 10 || pinDigits.length < 4) {
      toast({
        title: 'Nome, telefone (com DDD) e PIN (4–6 dígitos) são obrigatórios',
        variant: 'destructive',
      })
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/presencial/waiters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), phone: phoneDigits, pin: pinDigits }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao criar')
      toast({ title: 'Garçom criado', description: 'Ele já pode entrar no app com telefone e PIN.' })
      setName('')
      setPhone('')
      setPin('')
      await load()
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Erro',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const salvarEdicao = async (w: WaiterRow) => {
    const phoneDigits = normalizeDigits(editPhone)
    const pinDigits = editPin.replace(/\D/g, '')
    if (phoneDigits.length < 10) {
      toast({ title: 'Informe um telefone válido com DDD', variant: 'destructive' })
      return
    }
    try {
      const body: Record<string, unknown> = { phone: phoneDigits }
      if (pinDigits.length >= 4) body.pin = pinDigits
      const res = await fetch(`/api/presencial/waiters/${w.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro')
      toast({ title: 'Garçom atualizado' })
      setEditingId(null)
      setEditPhone('')
      setEditPin('')
      await load()
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Erro',
        variant: 'destructive',
      })
    }
  }

  const toggle = async (w: WaiterRow) => {
    try {
      const res = await fetch(`/api/presencial/waiters/${w.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !w.isActive }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro')
      await load()
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Erro',
        variant: 'destructive',
      })
    }
  }

  const remover = async (w: WaiterRow) => {
    if (!confirm(`Excluir garçom "${w.name}"?`)) return
    try {
      const res = await fetch(`/api/presencial/waiters/${w.id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro')
      toast({ title: 'Removido' })
      await load()
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Erro',
        variant: 'destructive',
      })
    }
  }

  return (
    <div className="space-y-8 max-w-2xl">
      <section className="rounded-xl border border-orange-200 dark:border-orange-900/50 bg-gradient-to-br from-orange-50 to-white dark:from-orange-950/30 dark:to-gray-800 p-4 space-y-2">
        <h2 className="font-semibold text-gray-900 dark:text-white">App nativo garçom</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {storeHint}. {loginHint}
        </p>
        {(IOS_STORE_URL || ANDROID_STORE_URL) && (
          <div className="flex flex-wrap gap-3 pt-2">
            {IOS_STORE_URL ? (
              <a
                href={IOS_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
              >
                iOS (TestFlight / App Store)
              </a>
            ) : null}
            {ANDROID_STORE_URL ? (
              <a
                href={ANDROID_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
              >
                Android (Play)
              </a>
            ) : null}
          </div>
        )}
        {!IOS_STORE_URL && !ANDROID_STORE_URL ? (
          <p className="text-xs text-gray-500">
            Links das lojas: defina{' '}
            <code className="text-orange-600">NEXT_PUBLIC_WAITER_APP_IOS_URL</code> e{' '}
            <code className="text-orange-600">NEXT_PUBLIC_WAITER_APP_ANDROID_URL</code> no .env do
            painel.
          </p>
        ) : null}
      </section>

      <section className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 space-y-4">
        <h2 className="font-semibold text-gray-900 dark:text-white flex items-center gap-2">
          <UserPlus className="h-5 w-5 text-orange-500" />
          Novo garçom
        </h2>
        <form onSubmit={criar} className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="text-sm font-medium">Nome</label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: João" className="mt-1" />
          </div>
          <div>
            <label className="text-sm font-medium">Telefone (login no app)</label>
            <Input
              value={phone}
              onChange={(e) => setPhone(formatBrazilPhoneForInput(e.target.value))}
              type="tel"
              inputMode="tel"
              className="mt-1"
              placeholder="(11) 99999-9999"
            />
          </div>
          <div className="sm:col-span-2 sm:max-w-xs">
            <label className="text-sm font-medium">PIN (4–6 dígitos)</label>
            <Input
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              type="password"
              inputMode="numeric"
              maxLength={6}
              className="mt-1"
              placeholder="****"
            />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={saving} className="bg-orange-500 hover:bg-orange-600">
              {saving ? 'Salvando…' : 'Cadastrar'}
            </Button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 space-y-3">
        <h2 className="font-semibold text-gray-900 dark:text-white">Garçons cadastrados</h2>
        {loading ? (
          <p className="text-sm text-gray-500">Carregando…</p>
        ) : waiters.length === 0 ? (
          <p className="text-sm text-gray-500">Nenhum garçom ainda.</p>
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-gray-700">
            {waiters.map((w) => (
              <li key={w.id} className="py-3 space-y-2">
                {editingId === w.id ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      value={editPhone}
                      onChange={(e) => setEditPhone(formatBrazilPhoneForInput(e.target.value))}
                      placeholder="Telefone"
                      type="tel"
                    />
                    <Input
                      value={editPin}
                      onChange={(e) => setEditPin(e.target.value)}
                      placeholder="Novo PIN (opcional)"
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                    />
                    <div className="flex gap-2 sm:col-span-2">
                      <Button type="button" size="sm" onClick={() => void salvarEdicao(w)}>
                        Salvar
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditingId(null)
                          setEditPhone('')
                          setEditPin('')
                        }}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-gray-900 dark:text-white">{w.name}</p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">{displayPhone(w.phone)}</p>
                      <p className="text-xs text-gray-500">
                        {w.isActive ? 'Ativo — pode entrar no app' : 'Inativo'}
                        {!w.phone && w.isActive ? ' · cadastre o telefone para liberar login' : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditingId(w.id)
                          setEditPhone(w.phone ? formatBrazilPhoneForInput(w.phone) : '')
                          setEditPin('')
                        }}
                      >
                        <Pencil className="h-4 w-4 mr-1" />
                        Editar
                      </Button>
                      <Button type="button" variant="outline" size="sm" onClick={() => void toggle(w)}>
                        {w.isActive ? 'Desativar' : 'Ativar'}
                      </Button>
                      <Button type="button" variant="destructive" size="sm" onClick={() => void remover(w)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {pushScope === 'mesa_assigned' ? (
        <section className="rounded-xl border border-violet-200 dark:border-violet-900/50 bg-white dark:bg-gray-800 p-4 space-y-3">
          <h2 className="font-semibold text-gray-900 dark:text-white">Mesas por garçom</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Com o modo &quot;Garçom da mesa&quot; ativo em Configurações → Salão, os avisos push vão
            para o responsável de cada mesa. Se a mesa não tiver garçom, o app usa quem lançou o
            último item ou avisa todos.
          </p>
          {mesas.length === 0 ? (
            <p className="text-sm text-gray-500">
              Nenhuma mesa cadastrada. Crie em{' '}
              <a href="/presencial/mesas" className="text-violet-600 font-semibold hover:underline">
                Salão → Mesas
              </a>
              .
            </p>
          ) : (
            <ul className="divide-y divide-gray-100 dark:divide-gray-700">
              {mesas.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                  <div>
                    <p className="font-medium text-gray-900 dark:text-white">{m.name}</p>
                    {m.zone ? (
                      <p className="text-xs text-gray-500">{m.zone}</p>
                    ) : null}
                  </div>
                  <select
                    className="min-w-[180px] rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-white"
                    value={m.assignedWaiterId ?? ''}
                    disabled={mesaAssignBusy === m.id}
                    onChange={(e) => {
                      const v = e.target.value
                      void assignMesaWaiter(m.id, v || null)
                    }}
                  >
                    <option value="">Sem garçom definido</option>
                    {waiters
                      .filter((w) => w.isActive)
                      .map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                  </select>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <p className="text-xs text-gray-500">
          Push configurado para <strong>todos os garçons</strong>. Para dividir por mesa, altere em{' '}
          <a href="/settings/salao" className="text-violet-600 font-semibold hover:underline">
            Configurações → Salão → App garçom
          </a>
          .
        </p>
      )}
    </div>
  )
}
