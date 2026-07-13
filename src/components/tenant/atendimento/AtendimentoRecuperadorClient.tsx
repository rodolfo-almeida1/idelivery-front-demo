'use client'

import { useCallback, useEffect, useState } from 'react'
import { DollarSign, Info, Loader2, Percent, Tag, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PanelSwitch } from '@/components/tenant/marketing/PanelSwitch'
import { toast } from '@/hooks/useToast'
import { formatCurrency } from '@/lib/utils/format'
import { cn } from '@/lib/utils'
import {
  DEFAULT_WHATSAPP_RECOVERY_IDLE_MINUTES,
  MIN_WHATSAPP_RECOVERY_IDLE_MINUTES,
} from '@/lib/whatsapp/conversation-recovery'

type RecoveryStats = {
  recoveredCount: number
  recoveredValue: number
  enabled: boolean
  idleMinutes: number
  coupon: {
    id: string
    code: string
    type: 'PERCENTAGE' | 'FIXED'
    value: number
    minOrderValue: number | null
    usageLimit: number | null
    usageCount: number
    validUntil: string | null
  } | null
}

type CouponTypeOption = 'FIXED' | 'PERCENTAGE'

function ThermometerGauge({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  const angle = -90 + (pct / 100) * 180
  return (
    <div className="relative mx-auto flex h-36 w-full max-w-[220px] items-end justify-center">
      <svg viewBox="0 0 200 110" className="h-full w-full overflow-visible" aria-hidden>
        <path
          d="M 20 100 A 80 80 0 0 1 180 100"
          fill="none"
          stroke="currentColor"
          strokeWidth="14"
          strokeLinecap="round"
          className="text-gray-200 dark:text-white/10"
        />
        <path
          d="M 20 100 A 80 80 0 0 1 180 100"
          fill="none"
          stroke="currentColor"
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={`${(pct / 100) * 251} 251`}
          className="text-blue-500 dark:text-blue-400"
        />
        <circle
          cx="100"
          cy="100"
          r="6"
          fill="currentColor"
          className="text-blue-500 dark:text-blue-400"
          transform={`rotate(${angle} 100 100) translate(0 -80)`}
        />
      </svg>
      <p className="absolute bottom-0 text-3xl font-extrabold tabular-nums text-gray-900 dark:text-white">
        {value}
      </p>
    </div>
  )
}

function RecoveryCouponModal({
  open,
  onClose,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const [code, setCode] = useState('')
  const [type, setType] = useState<CouponTypeOption>('FIXED')
  const [value, setValue] = useState('')
  const [minOrder, setMinOrder] = useState('')
  const [weeklyLimit, setWeeklyLimit] = useState('50')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setCode('')
    setType('FIXED')
    setValue('')
    setMinOrder('')
    setWeeklyLimit('50')
  }, [open])

  if (!open) return null

  const handleSave = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/tenant/whatsapp-recovery/coupon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          type,
          value: type === 'PERCENTAGE' ? parseFloat(value.replace(',', '.')) : parseFloat(value.replace(',', '.')),
          minOrderValue: minOrder ? parseFloat(minOrder.replace(',', '.')) : null,
          weeklyUsageLimit: parseInt(weeklyLimit, 10) || 0,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast({ title: data.error || 'Erro ao salvar cupom', variant: 'destructive' })
        return
      }
      toast({ title: 'Cupom de incentivo ativado!', variant: 'success' })
      onSaved()
      onClose()
    } catch {
      toast({ title: 'Erro de rede', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-labelledby="recovery-coupon-title"
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-xl dark:border-white/10 dark:bg-[#1c1a17]"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3 id="recovery-coupon-title" className="text-lg font-bold text-gray-900 dark:text-white">
              Cadastre um cupom de incentivo
            </h3>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Cada cliente poderá usar este cupom uma vez por mês (validade até o fim do mês corrente).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-gray-500 hover:bg-gray-100 dark:hover:bg-white/10"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <Label htmlFor="recovery-code">Código do cupom</Label>
            <Input
              id="recovery-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Ex: VOLTA10"
              className="mt-1.5 dark:border-white/10 dark:bg-white/5"
            />
          </div>

          <div>
            <Label>Tipo do cupom</Label>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setType('FIXED')}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-xs font-semibold transition',
                  type === 'FIXED'
                    ? 'border-blue-500 bg-blue-600 text-white'
                    : 'border-gray-200 bg-white dark:border-white/10 dark:bg-white/5 dark:text-gray-200'
                )}
              >
                <Tag className="h-4 w-4" />
                Desconto fixo
              </button>
              <button
                type="button"
                onClick={() => setType('PERCENTAGE')}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-xs font-semibold transition',
                  type === 'PERCENTAGE'
                    ? 'border-blue-500 bg-blue-600 text-white'
                    : 'border-gray-200 bg-white dark:border-white/10 dark:bg-white/5 dark:text-gray-200'
                )}
              >
                <Percent className="h-4 w-4" />
                % Desconto
              </button>
              <button
                type="button"
                disabled
                className="relative col-span-2 flex items-center justify-center gap-2 rounded-xl border border-dashed border-gray-200 px-3 py-2.5 text-xs font-medium text-gray-400 opacity-70 dark:border-white/10"
              >
                Frete grátis e Brinde — Em breve
              </button>
            </div>
          </div>

          <div>
            <Label htmlFor="recovery-value">
              {type === 'PERCENTAGE' ? 'Percentual de desconto' : 'Valor do desconto (R$)'}
            </Label>
            <Input
              id="recovery-value"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={type === 'PERCENTAGE' ? '10' : '15,00'}
              className="mt-1.5 dark:border-white/10 dark:bg-white/5"
            />
          </div>

          <div>
            <Label htmlFor="recovery-min">Valor mínimo da compra (sem frete)</Label>
            <Input
              id="recovery-min"
              value={minOrder}
              onChange={(e) => setMinOrder(e.target.value)}
              placeholder="0,00"
              className="mt-1.5 dark:border-white/10 dark:bg-white/5"
            />
          </div>

          <div>
            <Label htmlFor="recovery-weekly">Limite de usos por semana (total na loja)</Label>
            <Input
              id="recovery-weekly"
              type="number"
              min={0}
              value={weeklyLimit}
              onChange={(e) => setWeeklyLimit(e.target.value)}
              className="mt-1.5 dark:border-white/10 dark:bg-white/5"
            />
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} className="dark:border-white/10">
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || !code.trim() || !value.trim()}
            className="bg-blue-600 hover:bg-blue-700"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar cupom'}
          </Button>
        </div>
      </div>
    </div>
  )
}

const IDLE_OPTIONS = [10, 15, 30, 45, 60] as const

export function AtendimentoRecuperadorClient() {
  const [stats, setStats] = useState<RecoveryStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [savingSettings, setSavingSettings] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/tenant/whatsapp-recovery', { cache: 'no-store' })
      if (res.ok) {
        setStats(await res.json())
      }
    } catch {
      toast({ title: 'Erro ao carregar recuperador', variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const saveSettings = async (patch: {
    enabled?: boolean
    idleMinutes?: number
  }) => {
    setSavingSettings(true)
    try {
      const res = await fetch('/api/tenant/whatsapp-recovery', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar')
      setStats(data)
      toast({ title: 'Configuração salva', variant: 'success' })
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao salvar',
        variant: 'destructive',
      })
    } finally {
      setSavingSettings(false)
    }
  }

  const gaugeMax = Math.max(10, stats?.recoveredCount ?? 0, 20)

  if (loading && !stats) {
    return (
      <div className="flex justify-center py-16 text-sm text-gray-500 dark:text-gray-400">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Carregando…
      </div>
    )
  }

  const enabled = stats?.enabled ?? false
  const idleMinutes = stats?.idleMinutes ?? DEFAULT_WHATSAPP_RECOVERY_IDLE_MINUTES

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-4 border-b border-gray-200 pb-6 dark:border-white/10 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-2xl">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">Recuperador de vendas</h2>
          <p className="mt-2 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
            Quando alguém fala com o agente no WhatsApp e não finaliza a compra, após o tempo sem resposta
            configurado o agente envia uma mensagem com cupom de desconto (se você cadastrou um incentivo).
          </p>
          <p className="mt-2 text-xs text-gray-500 dark:text-gray-500">
            Verificação automática a cada poucos minutos. Não envia se o cliente já comprou, se a conversa
            ainda está ativa ou se já recebeu recuperação nos últimos 30 dias.
          </p>
        </div>
        <PanelSwitch
          id="whatsapp-recovery-enabled"
          checked={enabled}
          disabled={savingSettings}
          onChange={(v) => void saveSettings({ enabled: v })}
          label={enabled ? 'Ativado' : 'Desativado'}
        />
      </div>

      <div className="rounded-2xl border border-gray-200/90 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#1c1a17]">
        <Label htmlFor="recovery-idle-minutes" className="text-sm font-semibold text-gray-900 dark:text-white">
          Tempo sem resposta antes do envio
        </Label>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
          Contado a partir da última mensagem do agente, com o cliente sem comprar no período.
        </p>
        <select
          id="recovery-idle-minutes"
          value={idleMinutes}
          disabled={savingSettings || !enabled}
          onChange={(e) => void saveSettings({ idleMinutes: Number(e.target.value) })}
          className="mt-3 w-full max-w-xs rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-white/5 disabled:opacity-50"
        >
          {IDLE_OPTIONS.map((min) => (
            <option key={min} value={min}>
              {min} minutos{min === MIN_WHATSAPP_RECOVERY_IDLE_MINUTES ? ' (recomendado)' : ''}
            </option>
          ))}
        </select>
        {enabled && !stats?.coupon && (
          <p className="mt-3 text-sm text-amber-700 dark:text-amber-400">
            Cadastre um cupom abaixo para o recuperador poder enviar o desconto.
          </p>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <div className="rounded-2xl border border-gray-200/90 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#1c1a17]">
          <div className="mb-3 flex items-center gap-2">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">
              Termômetro de vendas recuperadas
            </h3>
            <Info className="h-3.5 w-3.5 text-gray-400" aria-hidden />
          </div>
          <ThermometerGauge value={stats?.recoveredCount ?? 0} max={gaugeMax} />
          <p className="mt-2 text-center text-[11px] text-gray-500 dark:text-gray-400">
            Pedidos finalizados com o cupom de incentivo
          </p>
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex flex-1 flex-col justify-center rounded-2xl border border-gray-200/90 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#1c1a17]">
            <div className="mb-2 flex items-center gap-2 text-gray-500 dark:text-gray-400">
              <DollarSign className="h-4 w-4" />
              <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">Valor recuperado</span>
            </div>
            <p className="text-3xl font-extrabold tabular-nums text-gray-900 dark:text-white">
              {formatCurrency(stats?.recoveredValue ?? 0)}
            </p>
          </div>

          <div className="rounded-2xl border border-gray-200/90 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#1c1a17]">
            <div className="mb-2 flex items-center gap-2">
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">Cupom ativo</h3>
              <Info className="h-3.5 w-3.5 text-gray-400" aria-hidden />
            </div>
            {stats?.coupon ? (
              <div className="space-y-2 text-sm">
                <p className="font-mono text-lg font-bold text-blue-600 dark:text-blue-400">
                  {stats.coupon.code}
                </p>
                <p className="text-gray-600 dark:text-gray-300">
                  {stats.coupon.type === 'PERCENTAGE'
                    ? `${stats.coupon.value}% de desconto`
                    : formatCurrency(stats.coupon.value)}
                  {stats.coupon.minOrderValue
                    ? ` · mín. ${formatCurrency(stats.coupon.minOrderValue)}`
                    : ''}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Usos: {stats.coupon.usageCount}
                  {stats.coupon.usageLimit != null ? ` / ${stats.coupon.usageLimit}` : ''} (limite semanal)
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-2 w-full dark:border-white/10"
                  onClick={() => setModalOpen(true)}
                >
                  Trocar incentivo
                </Button>
              </div>
            ) : (
              <>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Adicione um cupom de desconto para aumentar a chance de recuperação de venda! 🚀
                </p>
                <Button
                  type="button"
                  className="mt-4 w-full bg-blue-600 hover:bg-blue-700"
                  onClick={() => setModalOpen(true)}
                >
                  Adicionar incentivo
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      <RecoveryCouponModal open={modalOpen} onClose={() => setModalOpen(false)} onSaved={() => void load()} />
    </div>
  )
}
