'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Bot, Clock3, CreditCard, FileText, PauseCircle, Plus } from 'lucide-react'
import { useSession } from 'next-auth/react'
import { Button } from '@/components/ui/button'
import { DayClosingModal } from '@/components/tenant/DayClosingModal'
import { CreateOrderModal } from '@/components/tenant/CreateOrderModal'
import { OrderAlertSound } from '@/components/tenant/OrderAlertSound'
import { TenantNotificationBell } from '@/components/tenant/TenantNotificationBell'

type Announcement = {
  id: string
  title: string
  message: string
  type: string
}

type TenantUtilityBarProps = {
  tenantId: string
  announcements: Announcement[]
  trialInfo?: {
    isTrialActive: boolean
    daysRemaining: number
    trialEndsAt: string
  } | null
  tenantLogo?: string | null
  hidden?: boolean
}

export function TenantUtilityBar({
  tenantId,
  announcements,
  trialInfo = null,
  tenantLogo = null,
  hidden = false,
}: TenantUtilityBarProps) {
  const { data: session } = useSession()
  const [pendingSoundCount, setPendingSoundCount] = useState(0)
  const [dayClosingOpen, setDayClosingOpen] = useState(false)
  const [showCreateOrderModal, setShowCreateOrderModal] = useState(false)
  const [botActive, setBotActive] = useState(true)
  const [botToggleBusy, setBotToggleBusy] = useState(false)
  /** null = ainda não checou; só mostramos o ícone do agente quando true (sessão READY no bot) */
  const [whatsappSessionLinked, setWhatsappSessionLinked] = useState<boolean | null>(null)

  useEffect(() => {
    if (!tenantId || hidden) return
    const load = async () => {
      try {
        const res = await fetch(
          `/api/orders?tenantId=${tenantId}&statuses=PENDING,CONFIRMED&page=1&limit=100`,
          { cache: 'no-store' }
        )
        if (!res.ok) return
        const data = await res.json()
        setPendingSoundCount(Array.isArray(data.orders) ? data.orders.length : 0)
      } catch {
        // best effort
      }
    }
    void load()
  }, [tenantId, hidden])

  const refreshWhatsAppAgentUi = useCallback(async () => {
    if (!tenantId || hidden) return
    try {
      const res = await fetch('/api/tenant/settings', { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()
      setBotActive(data?.whatsappBotActive !== false)

      const eligible =
        data?.whatsappEnabled === true &&
        Boolean(String(data?.whatsappClientId || '').trim()) &&
        Boolean(String(data?.whatsappBotToken || '').trim())

      if (!eligible) {
        setWhatsappSessionLinked(false)
        return
      }

      const rs = await fetch(`/api/whatsapp/session?checkStatus=true&_=${Date.now()}`, { cache: 'no-store' })
      if (!rs.ok) {
        setWhatsappSessionLinked(false)
        return
      }
      const j = await rs.json()
      const st = String(j?.data?.status ?? '')
      const linked =
        j?.success === true && (st === 'READY' || st === 'AUTHENTICATED')
      setWhatsappSessionLinked(linked)
    } catch {
      setWhatsappSessionLinked(false)
    }
  }, [tenantId, hidden])

  useEffect(() => {
    void refreshWhatsAppAgentUi()
  }, [refreshWhatsAppAgentUi])

  useEffect(() => {
    if (hidden) return
    const onSession = () => void refreshWhatsAppAgentUi()
    window.addEventListener('idelivery:whatsapp-session-linked', onSession)
    window.addEventListener('idelivery:whatsapp-session-unlinked', onSession)
    return () => {
      window.removeEventListener('idelivery:whatsapp-session-linked', onSession)
      window.removeEventListener('idelivery:whatsapp-session-unlinked', onSession)
    }
  }, [hidden, refreshWhatsAppAgentUi])

  useEffect(() => {
    if (hidden) return
    let t: ReturnType<typeof setTimeout> | undefined
    const onFocus = () => {
      clearTimeout(t)
      t = setTimeout(() => void refreshWhatsAppAgentUi(), 400)
    }
    window.addEventListener('focus', onFocus)
    return () => {
      window.removeEventListener('focus', onFocus)
      clearTimeout(t)
    }
  }, [hidden, refreshWhatsAppAgentUi])

  const trialLabel = useMemo(() => {
    if (!trialInfo) return null
    const endDateLabel = new Date(trialInfo.trialEndsAt).toLocaleDateString('pt-BR')
    if (!trialInfo.isTrialActive) {
      return `Assinatura pendente desde ${endDateLabel}`
    }
    return `Teste ativo · ${trialInfo.daysRemaining} dia(s) · até ${endDateLabel}`
  }, [trialInfo])

  if (hidden) return null

  const toggleBotActive = async () => {
    if (botToggleBusy) return
    const next = !botActive
    setBotToggleBusy(true)
    try {
      const res = await fetch('/api/tenant/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ whatsappBotActive: next }),
      })
      if (!res.ok) return
      setBotActive(next)
      void refreshWhatsAppAgentUi()
    } catch {
      // best effort
    } finally {
      setBotToggleBusy(false)
    }
  }

  return (
    <div className="border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 sm:px-3 py-1">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-1.5 text-xs pr-1">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
            {trialInfo?.isTrialActive ? <Clock3 className="h-3.5 w-3.5" /> : <CreditCard className="h-3.5 w-3.5" />}
          </span>
          <p className="truncate text-[10px] sm:text-[11px] text-gray-700 dark:text-gray-200">
            {trialLabel || 'Central operacional da loja'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pl-14 sm:pl-0 sm:justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowCreateOrderModal(true)}
            className="h-9 shrink-0 gap-1 rounded-lg border-2 border-blue-300 bg-blue-50 px-2.5 text-[11px] font-medium text-blue-800 hover:bg-blue-100 dark:border-blue-600 dark:bg-blue-900/20 dark:text-blue-200 dark:hover:bg-blue-900/30 sm:px-3 sm:text-xs"
          >
            <Plus className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
            <span className="whitespace-nowrap">Novo Pedido</span>
          </Button>
          <CreateOrderModal
            tenantId={tenantId}
            isOpen={showCreateOrderModal}
            onClose={() => setShowCreateOrderModal(false)}
          />
          <button
            type="button"
            onClick={() => setDayClosingOpen(true)}
            className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-800 shadow-sm transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 dark:hover:bg-gray-800"
            aria-label="Fechamento do dia e relatório detalhado"
            title="Fechamento do dia"
          >
            <FileText className="h-4 w-4" />
          </button>
          <DayClosingModal open={dayClosingOpen} onClose={() => setDayClosingOpen(false)} />
          <OrderAlertSound variant="icon" count={pendingSoundCount} tenantId={tenantId} />
          {whatsappSessionLinked === true && (
            <button
              type="button"
              onClick={toggleBotActive}
              disabled={botToggleBusy}
              className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border shadow-sm transition ${
                botActive
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-900/25 dark:text-emerald-300 dark:hover:bg-emerald-900/35'
                  : 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-700 dark:bg-red-900/25 dark:text-red-300 dark:hover:bg-red-900/35'
              } ${botToggleBusy ? 'opacity-60' : ''}`}
              aria-label={botActive ? 'Desativar agente automático do WhatsApp' : 'Ativar agente automático do WhatsApp'}
              title={botActive ? 'Agente WhatsApp: ativo' : 'Agente WhatsApp: pausado'}
            >
              {botActive ? <Bot className="h-4 w-4" /> : <PauseCircle className="h-4 w-4" />}
            </button>
          )}
          <TenantNotificationBell announcements={announcements} layout="inline" />
          <Link
            href="/perfil"
            className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-800 shadow-sm transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 dark:hover:bg-gray-800"
            aria-label="Abrir perfil"
            title="Perfil"
          >
            {tenantLogo ? (
              <Image
                src={tenantLogo}
                alt="Logo da loja"
                width={26}
                height={26}
                className="h-[26px] w-[26px] rounded-full object-cover"
              />
            ) : (
              <span className="text-xs font-bold">
                {(session?.user?.name || session?.user?.email || 'P').charAt(0).toUpperCase()}
              </span>
            )}
          </Link>
        </div>
      </div>
    </div>
  )
}

