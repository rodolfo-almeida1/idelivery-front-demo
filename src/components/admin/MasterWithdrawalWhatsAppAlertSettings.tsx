'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Bell, Loader2, MessageCircle } from 'lucide-react'
import { PanelSwitch } from '@/components/tenant/marketing/PanelSwitch'
import { toast } from '@/hooks/useToast'
import { formatBrazilPhoneForInput } from '@/lib/utils/brazil-phone'

type Settings = {
  withdrawalWhatsAppEnabled: boolean
  withdrawalWhatsAppPhone: string
  salesWhatsAppEnabled: boolean
  salesWhatsAppConnected: boolean
}

export function MasterWithdrawalWhatsAppAlertSettings() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [phoneInput, setPhoneInput] = useState('')

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/admin/master-alerts/withdrawal-whatsapp', { cache: 'no-store' })
        const data = await res.json()
        if (res.ok) {
          setSettings(data)
          setPhoneInput(formatBrazilPhoneForInput(data.withdrawalWhatsAppPhone || ''))
        }
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const save = async (patch: Partial<Pick<Settings, 'withdrawalWhatsAppEnabled'>> & { phone?: string }) => {
    if (!settings) return
    setSaving(true)
    try {
      const body: Record<string, unknown> = {}
      if (typeof patch.withdrawalWhatsAppEnabled === 'boolean') {
        body.withdrawalWhatsAppEnabled = patch.withdrawalWhatsAppEnabled
      }
      if (patch.phone !== undefined) {
        body.withdrawalWhatsAppPhone = patch.phone.replace(/\D/g, '')
      }
      const res = await fetch('/api/admin/master-alerts/withdrawal-whatsapp', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar')
      setSettings((s) =>
        s
          ? {
              ...s,
              withdrawalWhatsAppEnabled: data.withdrawalWhatsAppEnabled,
              withdrawalWhatsAppPhone: data.withdrawalWhatsAppPhone,
            }
          : s
      )
      toast({ title: 'Configuração salva', variant: 'success' })
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao salvar',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Carregando alertas de saque...
        </p>
      </div>
    )
  }

  if (!settings) return null

  const channelReady = settings.salesWhatsAppEnabled && settings.salesWhatsAppConnected

  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5 shadow-sm dark:border-emerald-900/50 dark:bg-emerald-950/20">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Alerta de saque no seu WhatsApp
            </h2>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Quando uma loja solicitar saque, você recebe um mini relatório no WhatsApp com nome da loja, valor e
            chave PIX — para agilizar o pagamento manual.
          </p>
          {!channelReady && (
            <p className="mt-2 text-sm text-amber-700 dark:text-amber-400">
              Conecte o WhatsApp comercial em{' '}
              <Link href="/admin/marketing" className="font-medium underline">
                Marketing → Comercial
              </Link>{' '}
              para os alertas serem enviados.
            </p>
          )}
        </div>
        <PanelSwitch
          id="master-withdrawal-wa-alert"
          checked={settings.withdrawalWhatsAppEnabled}
          disabled={saving}
          onChange={(v) => void save({ withdrawalWhatsAppEnabled: v })}
          label={settings.withdrawalWhatsAppEnabled ? 'Ativado' : 'Desativado'}
        />
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label
            htmlFor="master-withdrawal-wa-phone"
            className="mb-1 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            Seu WhatsApp (DDD + número)
          </label>
          <input
            id="master-withdrawal-wa-phone"
            type="tel"
            value={phoneInput}
            onChange={(e) => setPhoneInput(formatBrazilPhoneForInput(e.target.value))}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            placeholder="(87) 99120-6557"
          />
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void save({ phone: phoneInput })}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          Salvar número
        </button>
      </div>

      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
        Exemplo de mensagem: loja, valor solicitado, chave PIX e link direto para esta página de saques.
      </p>
    </div>
  )
}
