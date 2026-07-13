'use client'

import { useEffect, useState } from 'react'
import { Settings, Save, Info, Bike, Clock, Shield, DollarSign, Phone } from 'lucide-react'

type PlatformSettings = {
  offerExpiresInSeconds: number
  poolAutoApprove: boolean
  maxActiveOffersPerPilot: number
  platformFeePercent: number
  minDeliveryFee: number
  supportPhone: string
}

function SettingGroup({ icon, title, description, children }: {
  icon: React.ReactNode
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
      <div className="flex items-start gap-3 mb-5 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="w-8 h-8 rounded-lg bg-orange-50 dark:bg-orange-950 flex items-center justify-center text-orange-500 shrink-0 mt-0.5">
          {icon}
        </div>
        <div>
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</p>
          <p className="text-xs text-slate-400 mt-0.5">{description}</p>
        </div>
      </div>
      <div className="space-y-4">{children}</div>
    </div>
  )
}

function FieldRow({ label, description, children }: { label: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
      <div className="sm:flex-1">
        <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{label}</p>
        {description && <p className="text-xs text-slate-400 mt-0.5">{description}</p>}
      </div>
      <div className="sm:w-48">{children}</div>
    </div>
  )
}

export function SettingsSection() {
  const [settings, setSettings] = useState<PlatformSettings>({
    offerExpiresInSeconds: 90,
    poolAutoApprove: false,
    maxActiveOffersPerPilot: 3,
    platformFeePercent: 0,
    minDeliveryFee: 0,
    supportPhone: '',
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    fetch('/api/admin/driver-platform/settings')
      .then((r) => r.json())
      .then((d) => { setSettings(d); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  const save = async () => {
    setSaving(true)
    const res = await fetch('/api/admin/driver-platform/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    })
    setSaving(false)
    if (res.ok) {
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    }
  }

  const field = <K extends keyof PlatformSettings>(key: K) => ({
    value: settings[key] as string | number,
    onChange: (v: string) => {
      setSettings((prev) => ({
        ...prev,
        [key]: typeof prev[key] === 'number' ? Number(v) : v,
      }))
    },
  })

  if (loading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="rounded-2xl h-36 animate-pulse bg-slate-100 dark:bg-slate-800" />
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100">Configurações</h1>
          <p className="text-sm text-slate-500 mt-0.5">Parâmetros globais da plataforma de entregadores</p>
        </div>
        <button
          onClick={() => void save()}
          disabled={saving}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-medium transition-all disabled:opacity-60 active:scale-95"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Salvando…' : saved ? '✓ Salvo' : 'Salvar alterações'}
        </button>
      </div>

      {/* Info banner */}
      <div className="flex items-start gap-3 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-2xl p-4">
        <Info className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" />
        <div className="text-xs text-blue-700 dark:text-blue-300">
          <strong>Nota:</strong> Para persistência permanente em produção, configure as variáveis de ambiente no servidor
          (<code>DRIVER_OFFER_EXPIRES_SECONDS</code>, <code>DRIVER_POOL_AUTO_APPROVE</code>, etc.).
          As alterações aqui são reconhecidas na próxima implantação.
        </div>
      </div>

      <SettingGroup
        icon={<Clock className="h-4 w-4" />}
        title="Ofertas"
        description="Controle de tempo e distribuição de corridas"
      >
        <FieldRow
          label="Tempo para expirar oferta (segundos)"
          description="Quanto tempo o piloto tem para aceitar antes de a oferta expirar"
        >
          <input
            type="number"
            min={30}
            max={600}
            value={settings.offerExpiresInSeconds}
            onChange={(e) => field('offerExpiresInSeconds').onChange(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-400"
          />
        </FieldRow>
        <FieldRow
          label="Máximo de ofertas simultâneas por piloto"
          description="Limite de corridas que um piloto pode ter em aberto ao mesmo tempo"
        >
          <input
            type="number"
            min={1}
            max={20}
            value={settings.maxActiveOffersPerPilot}
            onChange={(e) => field('maxActiveOffersPerPilot').onChange(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-400"
          />
        </FieldRow>
      </SettingGroup>

      <SettingGroup
        icon={<Shield className="h-4 w-4" />}
        title="Aprovação de pilotos"
        description="Controle de quem pode entrar na rede"
      >
        <FieldRow
          label="Aprovação automática"
          description="Novos pilotos entram na rede sem revisão manual"
        >
          <button
            onClick={() => setSettings((p) => ({ ...p, poolAutoApprove: !p.poolAutoApprove }))}
            className={`relative w-12 h-6 rounded-full transition-colors ${
              settings.poolAutoApprove ? 'bg-orange-500' : 'bg-slate-300 dark:bg-slate-600'
            }`}
          >
            <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
              settings.poolAutoApprove ? 'translate-x-6' : 'translate-x-0'
            }`} />
          </button>
        </FieldRow>
      </SettingGroup>

      <SettingGroup
        icon={<DollarSign className="h-4 w-4" />}
        title="Financeiro"
        description="Taxas e valores mínimos da plataforma"
      >
        <FieldRow
          label="Taxa da plataforma (%)"
          description="Percentual retido sobre a taxa de entrega (0 = sem taxa)"
        >
          <input
            type="number"
            min={0}
            max={50}
            step={0.5}
            value={settings.platformFeePercent}
            onChange={(e) => field('platformFeePercent').onChange(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-400"
          />
        </FieldRow>
        <FieldRow
          label="Taxa mínima de entrega (R$)"
          description="Valor mínimo para a loja publicar pedido na rede"
        >
          <input
            type="number"
            min={0}
            step={0.50}
            value={settings.minDeliveryFee}
            onChange={(e) => field('minDeliveryFee').onChange(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-400"
          />
        </FieldRow>
      </SettingGroup>

      <SettingGroup
        icon={<Phone className="h-4 w-4" />}
        title="Suporte"
        description="Canais de atendimento para pilotos"
      >
        <FieldRow
          label="WhatsApp de suporte"
          description="Número exibido no app do piloto para contato de emergência"
        >
          <input
            type="tel"
            placeholder="5511999999999"
            value={settings.supportPhone}
            onChange={(e) => setSettings((p) => ({ ...p, supportPhone: e.target.value }))}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-400"
          />
        </FieldRow>
      </SettingGroup>

      {/* Envs Reference */}
      <div className="bg-slate-900 dark:bg-slate-950 rounded-2xl p-5 border border-slate-700">
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
          <Settings className="h-3.5 w-3.5" /> Variáveis de ambiente (.env)
        </p>
        <pre className="text-xs text-emerald-400 leading-relaxed overflow-x-auto">
{`DRIVER_OFFER_EXPIRES_SECONDS=${settings.offerExpiresInSeconds}
DRIVER_POOL_AUTO_APPROVE=${settings.poolAutoApprove}
DRIVER_MAX_CONCURRENT_OFFERS=${settings.maxActiveOffersPerPilot}
DRIVER_PLATFORM_FEE_PERCENT=${settings.platformFeePercent}
DRIVER_MIN_DELIVERY_FEE=${settings.minDeliveryFee}
DRIVER_PLATFORM_SUPPORT_PHONE=${settings.supportPhone}`}
        </pre>
      </div>
    </div>
  )
}
