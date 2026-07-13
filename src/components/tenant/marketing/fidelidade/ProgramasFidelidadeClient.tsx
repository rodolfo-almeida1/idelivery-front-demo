'use client'

import { useCallback, useEffect, useState } from 'react'
import { DollarSign, Loader2, Save, Star } from 'lucide-react'
import { formatCurrency } from '@/lib/utils/format'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PanelSwitch } from '@/components/tenant/marketing/PanelSwitch'
import { toast } from '@/hooks/useToast'
import { cn } from '@/lib/utils'
import { tenantPanelAccent, tenantPanelTabLinkClass } from '@/lib/tenant/tenant-panel-styles'

type Program = 'cashback' | 'points'
type LoyaltyRewardType = 'MONEY' | 'PRODUCT'

type CashbackSubTab = 'settings' | 'customers' | 'disparos'

export function ProgramasFidelidadeClient() {
  const [program, setProgram] = useState<Program>('cashback')
  const [subTab, setSubTab] = useState<CashbackSubTab>('settings')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [cashback, setCashback] = useState({
    enabled: false,
    percent: 2,
    minOrder: 0,
    expiresDays: null as number | null,
  })
  const [loyalty, setLoyalty] = useState({
    enabled: false,
    requiredOrders: 10,
    rewardType: 'MONEY' as LoyaltyRewardType,
    rewardAmount: 0,
    rewardProductId: '',
    minOrder: 0,
  })
  const [menuProducts, setMenuProducts] = useState<Array<{ id: string; name: string }>>([])
  const [expiryReminder, setExpiryReminder] = useState(false)
  const [customerSearch, setCustomerSearch] = useState('')
  const [customers, setCustomers] = useState<
    Array<{ phone: string; name: string; balance: number; unit: string }>
  >([])
  const [loadingCustomers, setLoadingCustomers] = useState(false)

  const loadCustomers = useCallback(async () => {
    setLoadingCustomers(true)
    try {
      const qs = new URLSearchParams({
        program,
        ...(customerSearch && { search: customerSearch }),
      })
      const res = await fetch(`/api/marketing/fidelidade/customers?${qs}`)
      const data = await res.json()
      if (res.ok) setCustomers(data.customers || [])
    } finally {
      setLoadingCustomers(false)
    }
  }, [program, customerSearch])

  useEffect(() => {
    void (async () => {
      setLoading(true)
      try {
        const [cbRes, lyRes] = await Promise.all([
          fetch('/api/tenant/cashback/settings', { cache: 'no-store' }),
          fetch('/api/tenant/loyalty-card/settings', { cache: 'no-store' }),
        ])
        const cb = await cbRes.json()
        const ly = await lyRes.json()
        if (cbRes.ok) {
          setCashback({
            enabled: Boolean(cb.cashbackEnabled),
            percent: Number(cb.cashbackPercent || 2),
            minOrder: Number(cb.cashbackMinOrderValue || 0),
            expiresDays: cb.cashbackExpiresInDays ?? null,
          })
          setExpiryReminder(Boolean(cb.cashbackExpiryReminderEnabled))
        }
        if (lyRes.ok) {
          const rewardType =
            ly.loyaltyCardRewardType === 'PRODUCT'
              ? 'PRODUCT'
              : ly.loyaltyCardRewardType === 'MONEY'
                ? 'MONEY'
                : 'MONEY'
          setLoyalty({
            enabled: Boolean(ly.loyaltyCardEnabled),
            requiredOrders: Number(ly.loyaltyCardRequiredOrders || 10),
            rewardType,
            rewardAmount: Number(ly.loyaltyCardRewardAmount || 0),
            rewardProductId: String(ly.loyaltyCardRewardProductId || ''),
            minOrder: Number(ly.loyaltyCardMinOrderValue || 0),
          })
        }
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  useEffect(() => {
    if (subTab === 'customers') void loadCustomers()
  }, [subTab, loadCustomers])

  useEffect(() => {
    if (program !== 'points') return
    void fetch('/api/products', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('erro'))))
      .then((data: { products?: Array<{ id: string; name: string }> }) => {
        const list = Array.isArray(data.products) ? data.products : []
        setMenuProducts(
          list
            .map((p) => ({ id: p.id, name: p.name }))
            .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
        )
      })
      .catch(() => setMenuProducts([]))
  }, [program])

  const loyaltyPatchBody = (state: typeof loyalty) => ({
    loyaltyCardEnabled: state.enabled,
    loyaltyCardRequiredOrders: state.requiredOrders,
    loyaltyCardMinOrderValue: state.minOrder,
    loyaltyCardRewardType: state.rewardType,
    loyaltyCardRewardAmount: state.rewardType === 'MONEY' ? state.rewardAmount : null,
    loyaltyCardRewardProductId: state.rewardType === 'PRODUCT' ? state.rewardProductId : null,
  })

  const saveCashback = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/tenant/cashback/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cashbackEnabled: cashback.enabled,
          cashbackPercent: cashback.percent,
          cashbackMinOrderValue: cashback.minOrder,
          cashbackExpiresInDays: cashback.expiresDays,
          cashbackExpiryReminderEnabled: expiryReminder,
        }),
      })
      if (!res.ok) throw new Error((await res.json()).error)
      toast({ title: 'Cashback salvo', variant: 'success' })
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao salvar',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const saveLoyalty = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/tenant/loyalty-card/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loyaltyPatchBody(loyalty)),
      })
      if (!res.ok) throw new Error((await res.json()).error)
      toast({ title: 'Programa salvo', variant: 'success' })
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao salvar',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const systemTitle = program === 'cashback' ? 'Sistema de Cashback' : 'Cartão Fidelidade'
  const systemDesc =
    program === 'cashback'
      ? 'Permite que seus clientes recebam parte do valor gasto como crédito para próximas compras.'
      : 'A cada pedido entregue o cliente ganha um carimbo. Ao completar a meta, a recompensa fica disponível.'

  const enabled = program === 'cashback' ? cashback.enabled : loyalty.enabled

  const cashbackSubTabs: { id: CashbackSubTab; label: string }[] = [
    { id: 'settings', label: 'Configurações Gerais' },
    {
      id: 'customers',
      label: program === 'cashback' ? 'Clientes com Cashback' : 'Clientes com cartão',
    },
    { id: 'disparos', label: program === 'cashback' ? 'Disparos de Cashback' : 'Como funciona' },
  ]

  if (loading) {
    return (
      <p className="flex items-center gap-2 py-16 text-sm text-gray-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Carregando...
      </p>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-wrap gap-2 rounded-full border border-gray-200 p-1 dark:border-gray-700">
          <button
            type="button"
            onClick={() => {
              setProgram('cashback')
              setSubTab('settings')
            }}
            className={cn(
              'flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition-colors',
              program === 'cashback'
                ? tenantPanelAccent.btnPrimary
                : 'text-gray-600 hover:bg-gray-50 dark:text-gray-400 dark:hover:bg-gray-800'
            )}
          >
            <DollarSign className="h-4 w-4" />
            Cashback
          </button>
          <button
            type="button"
            onClick={() => {
              setProgram('points')
              setSubTab('settings')
            }}
            className={cn(
              'flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition-colors',
              program === 'points'
                ? tenantPanelAccent.pillSelected
                : 'border-transparent text-gray-600 dark:text-gray-400'
            )}
          >
            <Star className="h-4 w-4" />
            Cartão
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-4 border-b border-gray-100 pb-4 dark:border-gray-800 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">{systemTitle}</h2>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{systemDesc}</p>
        </div>
        <PanelSwitch
          id="program-enabled"
          checked={enabled}
          onChange={(v) => {
            if (program === 'cashback') {
              setCashback((s) => ({ ...s, enabled: v }))
              void fetch('/api/tenant/cashback/settings', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  cashbackEnabled: v,
                  cashbackPercent: cashback.percent,
                  cashbackMinOrderValue: cashback.minOrder,
                  cashbackExpiresInDays: cashback.expiresDays,
                  cashbackExpiryReminderEnabled: expiryReminder,
                }),
              }).then((r) => {
                if (r.ok) toast({ title: v ? 'Cashback ativado' : 'Cashback desativado', variant: 'success' })
              })
            } else {
              setLoyalty((s) => ({ ...s, enabled: v }))
              void fetch('/api/tenant/loyalty-card/settings', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(loyaltyPatchBody({ ...loyalty, enabled: v })),
              }).then((r) => {
                if (r.ok) toast({ title: v ? 'Cartão ativado' : 'Cartão desativado', variant: 'success' })
              })
            }
          }}
          label={enabled ? 'Ativado' : 'Desativado'}
        />
      </div>

      <div className="flex gap-6 overflow-x-auto border-b border-gray-200 dark:border-gray-800">
        {cashbackSubTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={tenantPanelTabLinkClass(subTab === t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'customers' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Input
              placeholder="Buscar por nome ou telefone"
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void loadCustomers()}
              className="max-w-xs dark:bg-gray-800"
            />
            <Button variant="outline" onClick={() => void loadCustomers()}>
              Buscar
            </Button>
          </div>
          {loadingCustomers ? (
            <p className="py-8 text-center text-sm text-gray-500">
              <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
              Carregando...
            </p>
          ) : customers.length === 0 ? (
            <p className="py-16 text-center text-sm text-gray-500">
              Nenhum usuário com {program === 'cashback' ? 'cashback' : 'pontos'} encontrado
            </p>
          ) : (
            <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 dark:divide-gray-800 dark:border-gray-700">
              {customers.map((c) => (
                <li
                  key={c.phone}
                  className="flex items-center justify-between px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-gray-900 dark:text-white">{c.name}</p>
                    <p className="text-xs text-gray-500">{c.phone}</p>
                  </div>
                  <span className="font-semibold text-blue-600 dark:text-blue-400">
                    {program === 'cashback'
                      ? formatCurrency(c.balance)
                      : `${c.balance} carimbo${c.balance === 1 ? '' : 's'}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {subTab === 'settings' && program === 'cashback' && (
        <div className="space-y-6 border-t border-gray-100 pt-6 dark:border-gray-800">
          <div className="flex flex-col gap-4 border-b border-gray-100 pb-6 dark:border-gray-800 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl">
              <p className="font-medium text-gray-900 dark:text-white">Configuração de Cashback</p>
              <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
                Defina a porcentagem que seus clientes recebem de volta em cada compra.
              </p>
            </div>
            <div className="flex items-end gap-2">
              <div>
                <Label className="text-xs text-gray-500">Percentual</Label>
                <div className="mt-1 flex overflow-hidden rounded-lg border border-gray-200 dark:border-gray-600">
                  <Input
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    value={cashback.percent}
                    onChange={(e) =>
                      setCashback((s) => ({ ...s, percent: Number(e.target.value) }))
                    }
                    className="w-20 border-0 dark:bg-gray-800"
                  />
                  <span className="flex items-center bg-gray-50 px-3 text-sm dark:bg-gray-700">%</span>
                </div>
              </div>
              <Button className={tenantPanelAccent.btnPrimary} disabled={saving} onClick={() => void saveCashback()}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="mr-1 h-4 w-4" />}
                Salvar
              </Button>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label className="text-xs text-gray-500">Pedido mínimo para ganhar cashback (R$)</Label>
              <Input
                type="number"
                min={0}
                step={0.01}
                value={cashback.minOrder}
                onChange={(e) =>
                  setCashback((s) => ({ ...s, minOrder: Number(e.target.value) }))
                }
                className="mt-1 max-w-[160px] dark:bg-gray-800"
              />
            </div>
            <div>
              <Label className="text-xs text-gray-500">Validade do saldo (dias)</Label>
              <Input
                type="number"
                min={0}
                placeholder="Sem vencimento"
                value={cashback.expiresDays ?? ''}
                onChange={(e) => {
                  const raw = e.target.value
                  setCashback((s) => ({
                    ...s,
                    expiresDays: raw === '' ? null : Number(raw),
                  }))
                }}
                className="mt-1 max-w-[160px] dark:bg-gray-800"
              />
            </div>
          </div>
        </div>
      )}

      {subTab === 'settings' && program === 'points' && (
        <div className="space-y-6 border-t border-gray-100 pt-6 dark:border-gray-800">
          <div className="flex flex-col gap-4 border-b border-gray-100 pb-6 dark:border-gray-800 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl">
              <p className="font-medium text-gray-900 dark:text-white">Configuração do cartão</p>
              <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
                Defina quantos pedidos entregues o cliente precisa para ganhar a recompensa.
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <Label className="text-xs text-gray-500">Pedidos para recompensa</Label>
                <Input
                  type="number"
                  min={2}
                  value={loyalty.requiredOrders}
                  onChange={(e) =>
                    setLoyalty((s) => ({ ...s, requiredOrders: Number(e.target.value) }))
                  }
                  className="mt-1 w-24 dark:bg-gray-800"
                />
              </div>
              <Button className={tenantPanelAccent.btnPrimary} disabled={saving} onClick={() => void saveLoyalty()}>
                Salvar
              </Button>
            </div>
          </div>
          <div className="space-y-4">
            <div>
              <Label className="text-xs text-gray-500">Tipo de recompensa</Label>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setLoyalty((s) => ({ ...s, rewardType: 'MONEY' }))}
                  className={cn(
                    'rounded-full border px-4 py-2 text-sm font-semibold transition-colors',
                    loyalty.rewardType === 'MONEY'
                      ? tenantPanelAccent.pillSelected
                      : 'border-gray-200 text-gray-600 dark:border-gray-700 dark:text-gray-400'
                  )}
                >
                  Valor em dinheiro
                </button>
                <button
                  type="button"
                  onClick={() => setLoyalty((s) => ({ ...s, rewardType: 'PRODUCT' }))}
                  className={cn(
                    'rounded-full border px-4 py-2 text-sm font-semibold transition-colors',
                    loyalty.rewardType === 'PRODUCT'
                      ? tenantPanelAccent.pillSelected
                      : 'border-gray-200 text-gray-600 dark:border-gray-700 dark:text-gray-400'
                  )}
                >
                  Produto do cardápio
                </button>
              </div>
            </div>
            {loyalty.rewardType === 'MONEY' ? (
              <div>
                <Label className="text-xs text-gray-500">Valor de desconto na loja (R$)</Label>
                <Input
                  type="number"
                  min={0}
                  step={0.01}
                  value={loyalty.rewardAmount || ''}
                  onChange={(e) =>
                    setLoyalty((s) => ({ ...s, rewardAmount: Number(e.target.value) }))
                  }
                  placeholder="Ex: 15,00"
                  className="mt-1 max-w-[200px] dark:bg-gray-800"
                />
                <p className="mt-1 text-xs text-gray-500">
                  O cliente usa esse valor como desconto no pedido ao resgatar a recompensa.
                </p>
              </div>
            ) : (
              <div>
                <Label className="text-xs text-gray-500">Produto grátis</Label>
                <select
                  value={loyalty.rewardProductId}
                  onChange={(e) => setLoyalty((s) => ({ ...s, rewardProductId: e.target.value }))}
                  className="mt-1 w-full max-w-md rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-800"
                >
                  <option value="">Selecione um produto</option>
                  {menuProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-gray-500">
                  O cliente precisa incluir este produto no carrinho para resgatar. O desconto cobre 1 unidade.
                </p>
              </div>
            )}
          </div>
          <div>
            <Label className="text-xs text-gray-500">Pedido mínimo para carimbo (R$)</Label>
            <Input
              type="number"
              min={0}
              step={0.01}
              value={loyalty.minOrder}
              onChange={(e) => setLoyalty((s) => ({ ...s, minOrder: Number(e.target.value) }))}
              className="mt-1 max-w-[160px] dark:bg-gray-800"
            />
          </div>
        </div>
      )}

      {subTab === 'disparos' && program === 'cashback' && (
        <div className="flex flex-col gap-4 border-t border-gray-100 pt-6 sm:flex-row sm:items-center sm:justify-between dark:border-gray-800">
          <div>
            <p className="font-medium text-gray-900 dark:text-white">Lembrete de vencimento</p>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
              Envia mensagem automática no WhatsApp para clientes com saldo prestes a expirar.
            </p>
            <p className="mt-2 text-xs text-gray-500">Ative o cashback para habilitar os lembretes</p>
          </div>
          <PanelSwitch
            id="expiry-reminder"
            checked={expiryReminder}
            disabled={!cashback.enabled}
            onChange={(v) => {
              setExpiryReminder(v)
              void fetch('/api/tenant/cashback/settings', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  cashbackEnabled: cashback.enabled,
                  cashbackPercent: cashback.percent,
                  cashbackMinOrderValue: cashback.minOrder,
                  cashbackExpiresInDays: cashback.expiresDays,
                  cashbackExpiryReminderEnabled: v,
                }),
              }).then((r) => {
                if (r.ok) toast({ title: 'Lembrete atualizado', variant: 'success' })
              })
            }}
            label={expiryReminder ? 'Ativado' : 'Desativado'}
          />
        </div>
      )}

      {subTab === 'disparos' && program === 'points' && (
        <div className="space-y-4 border-t border-gray-100 pt-6 dark:border-gray-800">
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Quando o cliente completa os carimbos, a recompensa aparece na aba Promos do cardápio e no
            checkout. O desconto é aplicado automaticamente ao resgatar.
          </p>
          <p className="text-sm text-gray-500">
            Em <strong>Configurações Gerais</strong>, escolha valor em dinheiro ou um produto
            específico do cardápio. Acompanhe os clientes em{' '}
            <strong>Clientes com cartão</strong>.
          </p>
        </div>
      )}
    </div>
  )
}
