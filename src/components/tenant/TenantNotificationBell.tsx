'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Bell, X, Megaphone, CreditCard, Shield, Check } from 'lucide-react'
import { formatDateTime } from '@/lib/utils/format'
import { Button } from '@/components/ui/button'

const ANN_ACK_KEY = 'idelivery_panel_ann_ack'

type Announcement = {
  id: string
  title: string
  message: string
  type: string
}

type SystemNotification = {
  id: string
  title: string
  message: string
  isRead: boolean
  createdAt: string
}

type SubscriptionPayload = {
  level: string
  title: string
  message: string
  renewAt: string | null
} | null

function readAnnAck(): string[] {
  try {
    const raw = localStorage.getItem(ANN_ACK_KEY)
    if (!raw) return []
    const arr = JSON.parse(raw)
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

function writeAnnAck(ids: string[]) {
  localStorage.setItem(ANN_ACK_KEY, JSON.stringify(ids))
}

type TenantNotificationBellProps = {
  announcements: Announcement[]
  /** `inline`: só o botão + painel (usa dentro de barra fixa, ex. dashboard) */
  layout?: 'fixed' | 'inline'
  buttonClassName?: string
}

export function TenantNotificationBell({
  announcements,
  layout = 'fixed',
  buttonClassName,
}: TenantNotificationBellProps) {
  const [open, setOpen] = useState(false)
  const [annAck, setAnnAck] = useState<string[]>([])
  const [system, setSystem] = useState<SystemNotification[]>([])
  const [subscription, setSubscription] = useState<SubscriptionPayload>(null)
  const [loading, setLoading] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    setAnnAck(readAnnAck())
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/tenant/notifications', { cache: 'no-store' })
      const data = await res.json()
      if (res.ok) {
        setSystem(data.systemNotifications || [])
        setSubscription(data.subscription ?? null)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (open) void load()
  }, [open, load])

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node
      if (panelRef.current?.contains(t) || btnRef.current?.contains(t)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  const unackedAnnouncements = useMemo(
    () => announcements.filter((a) => !annAck.includes(a.id)),
    [announcements, annAck]
  )

  const unreadSystem = useMemo(() => system.filter((n) => !n.isRead).length, [system])

  const badgeTotal = useMemo(() => {
    let n = unreadSystem + unackedAnnouncements.length
    if (subscription) n += 1
    return n
  }, [unreadSystem, unackedAnnouncements.length, subscription])

  const badgeLabel = badgeTotal > 9 ? '9+' : String(badgeTotal || '')

  const markAnnAck = (id: string) => {
    const next = [...new Set([...annAck, id])]
    setAnnAck(next)
    writeAnnAck(next)
  }

  const markNotifRead = async (id: string) => {
    try {
      const res = await fetch(`/api/tenant/notifications/${id}/read`, { method: 'PATCH' })
      if (res.ok) {
        setSystem((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)))
      }
    } catch {
      /* ignore */
    }
  }

  const annTypeStyles = (t: string) => {
    if (t === 'DANGER') return 'border-red-200 bg-red-50/90 dark:bg-red-950/30 dark:border-red-900'
    if (t === 'WARNING') return 'border-amber-200 bg-amber-50/90 dark:bg-amber-950/30 dark:border-amber-900'
    if (t === 'SUCCESS') return 'border-emerald-200 bg-emerald-50/90 dark:bg-emerald-950/30 dark:border-emerald-900'
    return 'border-blue-200 bg-blue-50/90 dark:bg-blue-950/30 dark:border-blue-900'
  }

  const shellClass =
    layout === 'inline'
      ? 'relative shrink-0'
      : 'fixed top-16 z-[80] right-4 lg:top-4 lg:right-5'

  return (
    <div className={shellClass}>
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={
          buttonClassName ??
          'relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-800 shadow-sm transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 dark:hover:bg-gray-800'
        }
        aria-expanded={open}
        aria-label="Notificações"
      >
        <Bell className="h-4 w-4" />
        {badgeTotal > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">
            {badgeLabel}
          </span>
        ) : null}
      </button>

      {open ? (
        <>
          {layout === 'inline' ? (
            <div
              className="fixed inset-0 z-[99] bg-black/30 max-lg:block lg:hidden"
              aria-hidden
              onClick={() => setOpen(false)}
            />
          ) : null}
          <div
            ref={panelRef}
            className={
              layout === 'inline'
                ? 'fixed inset-x-3 bottom-3 z-[100] flex max-h-[min(78vh,28rem)] w-auto flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl dark:border-gray-700 dark:bg-gray-900 max-lg:left-3 max-lg:right-3 lg:absolute lg:inset-x-auto lg:bottom-auto lg:right-0 lg:top-full lg:mt-2 lg:w-[min(100vw-1.5rem,22rem)]'
                : 'absolute right-0 z-[100] mt-2 flex w-[min(100vw-1.5rem,22rem)] max-h-[min(85vh,28rem)] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl dark:border-gray-700 dark:bg-gray-900'
            }
          >
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3 dark:border-gray-800">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-amber-600 dark:text-amber-400">iDelivery</p>
              <h2 className="text-sm font-bold text-gray-900 dark:text-white">Notificações</h2>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
              aria-label="Fechar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="overflow-y-auto flex-1 px-3 py-3 space-y-4">
            {loading ? <p className="text-center text-xs text-gray-500 py-6">A carregar…</p> : null}

            {subscription ? (
              <section>
                <h3 className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-2 flex items-center gap-1.5">
                  <CreditCard className="h-3.5 w-3.5" />
                  Assinatura
                </h3>
                <div
                  className={`rounded-xl border p-3 text-sm ${
                    subscription.level === 'restricted' || subscription.level === 'overdue'
                      ? 'border-red-200 bg-red-50/80 dark:bg-red-950/25 dark:border-red-900'
                      : 'border-amber-200 bg-amber-50/80 dark:bg-amber-950/25 dark:border-amber-900'
                  }`}
                >
                  <p className="font-semibold text-gray-900 dark:text-white">{subscription.title}</p>
                  <p className="text-xs text-gray-700 dark:text-gray-300 mt-1 leading-relaxed">{subscription.message}</p>
                </div>
              </section>
            ) : null}

            {unackedAnnouncements.length > 0 ? (
              <section>
                <h3 className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-2 flex items-center gap-1.5">
                  <Megaphone className="h-3.5 w-3.5" />
                  Avisos da plataforma
                </h3>
                <div className="space-y-2">
                  {unackedAnnouncements.map((a) => (
                    <div key={a.id} className={`rounded-xl border p-3 ${annTypeStyles(a.type)}`}>
                      <p className="font-semibold text-sm text-gray-900 dark:text-white">{a.title}</p>
                      <p className="text-xs text-gray-700 dark:text-gray-300 mt-1 leading-relaxed">{a.message}</p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-2 h-8 text-xs rounded-lg"
                        onClick={() => markAnnAck(a.id)}
                      >
                        <Check className="h-3.5 w-3.5 mr-1" />
                        Entendido
                      </Button>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            <section>
              <h3 className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-2 flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5" />
                Mensagens da equipa
              </h3>
              {system.length === 0 ? (
                <p className="text-xs text-gray-500 py-2">Sem mensagens diretas por agora.</p>
              ) : (
                <ul className="space-y-2">
                  {system.map((n) => (
                    <li
                      key={n.id}
                      className={`rounded-xl border p-3 text-sm ${
                        n.isRead
                          ? 'border-gray-100 bg-gray-50/50 dark:border-gray-800 dark:bg-gray-800/40'
                          : 'border-indigo-200 bg-indigo-50/70 dark:border-indigo-900 dark:bg-indigo-950/30'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-gray-900 dark:text-white">{n.title}</p>
                          <p className="text-xs text-gray-600 dark:text-gray-300 mt-1 whitespace-pre-wrap">{n.message}</p>
                          <p className="text-[10px] text-gray-400 mt-1">{formatDateTime(n.createdAt)}</p>
                        </div>
                        {!n.isRead ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="shrink-0 h-8 text-[10px] px-2"
                            onClick={() => markNotifRead(n.id)}
                          >
                            Marcar lida
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
        </>
      ) : null}
    </div>
  )
}
