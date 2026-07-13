'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { useSession } from 'next-auth/react'
import { Building2, Link2, MapPin, Save, Shield, Store, Upload, User } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { useTenantSettings } from '@/hooks/useTenantSettings'
import { toast } from '@/hooks/useToast'
import {
  brandVisitPhrase,
  normalizeBrandArticlePreposition,
  type BrandArticlePreposition,
} from '@/lib/menu/brand-article'
import { cn } from '@/lib/utils'
import { StoreFormSwitch } from '@/components/tenant/store-admin/StoreFormSwitch'
import { TenantPanelSectionCard } from '@/components/tenant/tenant-panel/TenantPanelSectionCard'
import { TenantPanelSettingRow } from '@/components/tenant/tenant-panel/TenantPanelSettingRow'
import { storeAdminInputClass, storeAdminInputDisabledClass } from '@/lib/tenant/store-admin-form-styles'
import {
  tenantPanelAccent,
  tenantPanelPillClass,
  tenantPanelTabLinkClass,
} from '@/lib/tenant/tenant-panel-styles'

type PerfilTab = 'loja' | 'endereco' | 'conta' | 'seguranca'

export default function PerfilPage() {
  const { data: session } = useSession()
  const { settings, setSettings, loading, saving, saveSettings } = useTenantSettings()
  const [activeTab, setActiveTab] = useState<PerfilTab>('loja')
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })
  const [savingPassword, setSavingPassword] = useState(false)
  const [minOrderText, setMinOrderText] = useState('')
  const [pickupMinText, setPickupMinText] = useState('')
  const [pickupMaxText, setPickupMaxText] = useState('')

  useEffect(() => {
    if (!settings) return
    setMinOrderText(settings.minOrderValue != null ? String(settings.minOrderValue) : '')
    const baseMin =
      settings.defaultEstimatedPickupMinutes ?? settings.defaultEstimatedDeliveryMinutes ?? 20
    setPickupMinText(String(baseMin))
    setPickupMaxText(String(baseMin + 10))
  }, [
    settings?.id,
    settings?.minOrderValue,
    settings?.defaultEstimatedPickupMinutes,
    settings?.defaultEstimatedDeliveryMinutes,
  ])

  const tabs = useMemo(
    () => [
      { id: 'loja' as const, label: 'Dados da Loja', icon: Building2 },
      { id: 'endereco' as const, label: 'Endereço', icon: MapPin },
      { id: 'conta' as const, label: 'Conta', icon: User },
      { id: 'seguranca' as const, label: 'Segurança', icon: Shield },
    ],
    []
  )

  const uploadTenantImage = async (
    file: File,
    onUrl: (url: string) => void,
    successTitle: string
  ) => {
    if (!settings) return
    const formData = new FormData()
    formData.append('file', file)
    formData.append('type', 'tenant')
    formData.append('id', settings.id)
    const res = await fetch('/api/upload', { method: 'POST', body: formData })
    if (!res.ok) {
      toast({ title: 'Erro ao enviar imagem.', variant: 'destructive' })
      return
    }
    const data = await res.json()
    onUrl(data.url)
    toast({ title: successTitle, variant: 'success' })
  }

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !settings) return
    try {
      await uploadTenantImage(file, (url) => setSettings({ ...settings, logo: url }), 'Logo enviada com sucesso.')
    } catch {
      toast({ title: 'Erro ao enviar logo.', variant: 'destructive' })
    }
  }

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !settings) return
    try {
      await uploadTenantImage(
        file,
        (url) => setSettings({ ...settings, menuHeaderBackgroundImage: url }),
        'Capa do cardápio enviada.'
      )
    } catch {
      toast({ title: 'Erro ao enviar capa.', variant: 'destructive' })
    }
  }

  const brandPrep = normalizeBrandArticlePreposition(settings?.brandArticlePreposition)
  const setBrandPrep = (prep: BrandArticlePreposition) => {
    if (!settings) return
    setSettings({ ...settings, brandArticlePreposition: prep })
  }

  const handleSaveStore = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!settings) return
    const minParsed =
      minOrderText.trim() === '' ? 0 : parseFloat(minOrderText.replace(',', '.'))
    const pickupMinParsed =
      pickupMinText.trim() === '' ? null : parseInt(pickupMinText, 10)
    await saveSettings({
      ...settings,
      minOrderValue: Number.isFinite(minParsed) ? minParsed : 0,
      defaultEstimatedPickupMinutes:
        pickupMinParsed != null && !Number.isNaN(pickupMinParsed) ? pickupMinParsed : null,
    })
  }

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (savingPassword) return
    if (!passwordForm.currentPassword || !passwordForm.newPassword || !passwordForm.confirmPassword) {
      toast({ title: 'Preencha todos os campos de senha', variant: 'destructive' })
      return
    }
    if (passwordForm.newPassword.length < 6) {
      toast({ title: 'A nova senha deve ter no mínimo 6 caracteres', variant: 'destructive' })
      return
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast({ title: 'A confirmação da nova senha não confere', variant: 'destructive' })
      return
    }
    setSavingPassword(true)
    try {
      const res = await fetch('/api/tenant/profile/password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast({ title: data.error || 'Erro ao atualizar senha', variant: 'destructive' })
        return
      }
      toast({ title: 'Senha atualizada com sucesso', variant: 'success' })
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
    } catch {
      toast({ title: 'Erro de rede ao atualizar senha', variant: 'destructive' })
    } finally {
      setSavingPassword(false)
    }
  }

  if (loading || !settings) {
    return (
      <div className="rounded-2xl border border-gray-200/80 bg-white p-10 text-center shadow-sm dark:border-gray-700 dark:bg-gray-900">
        <p className="text-gray-500 dark:text-gray-400">Carregando perfil...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-lg shadow-gray-200/40 ring-1 ring-black/[0.02] dark:border-gray-800 dark:bg-gray-900 dark:shadow-none dark:ring-white/5">
      <nav
        className="flex gap-1 overflow-x-auto border-b border-gray-200/80 bg-gray-50/50 px-2 pt-1 scrollbar-hide dark:border-gray-700 dark:bg-gray-900/50"
        aria-label="Seções do perfil"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={tenantPanelTabLinkClass(active)}
            >
              {tab.label}
            </button>
          )
        })}
      </nav>
      <div className="p-5 sm:p-7">

      {activeTab === 'loja' ? (
        <form onSubmit={handleSaveStore} className="space-y-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-white">Informações da Loja</h2>
              <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">Preencha os detalhes da sua loja</p>
            </div>
            <Button type="submit" disabled={saving} className={cn('shrink-0', tenantPanelAccent.btnPrimary)}>
              <Save className="mr-2 h-4 w-4" />
              {saving ? 'Salvando...' : 'Salvar configurações'}
            </Button>
          </div>

          <TenantPanelSectionCard title="Imagens" description="Logo e capa exibidas no cardápio digital.">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(140px,200px)_1fr]">
            <label className="flex aspect-square max-h-[200px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-gray-300/90 bg-white p-4 text-center shadow-sm transition-colors hover:border-blue-300 hover:bg-blue-50/30 dark:border-gray-600 dark:bg-gray-900/50 dark:hover:border-blue-700 dark:hover:bg-blue-950/20">
              {settings.logo ? (
                <Image src={settings.logo} alt="Logo" width={80} height={80} className="mb-2 h-20 w-20 rounded-lg object-cover" />
              ) : (
                <Upload className="mb-2 h-8 w-8 text-gray-400" />
              )}
              <span className="text-xs leading-snug text-gray-600 dark:text-gray-400">
                Selecione uma imagem. Arraste e solte ou clique para selecionar.
              </span>
              <input type="file" accept="image/*" className="sr-only" onChange={handleLogoUpload} />
            </label>
            <label className="flex min-h-[140px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-gray-300/90 bg-white p-4 text-center shadow-sm transition-colors hover:border-blue-300 hover:bg-blue-50/30 dark:border-gray-600 dark:bg-gray-900/50 dark:hover:border-blue-700 dark:hover:bg-blue-950/20">
              {settings.menuHeaderBackgroundImage ? (
                <Image
                  src={settings.menuHeaderBackgroundImage}
                  alt="Capa"
                  width={400}
                  height={100}
                  className="mb-2 h-24 w-full max-w-md rounded-lg object-cover"
                />
              ) : (
                <Upload className="mb-2 h-8 w-8 text-gray-400" />
              )}
              <span className="text-xs leading-snug text-gray-600 dark:text-gray-400">
                Selecione uma imagem. Arraste e solte ou clique para selecionar.
              </span>
              <input type="file" accept="image/*" className="sr-only" onChange={handleBannerUpload} />
            </label>
          </div>
          </TenantPanelSectionCard>

          <TenantPanelSectionCard title="Identidade" description="Nome, tom da marca e dados de contato.">
          <div className="space-y-6">
            <div>
              <Label htmlFor="name">Nome da marca *</Label>
              <div className="relative mt-2">
                <Store className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input
                  id="name"
                  value={settings.name}
                  onChange={(e) => setSettings({ ...settings, name: e.target.value })}
                  required
                  className={cn(storeAdminInputClass, 'mt-0 pl-9')}
                />
              </div>
            </div>

            <div>
              <p className="text-sm font-medium text-gray-900 dark:text-white">
                Como seus clientes falam da marca?
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {(['na', 'no'] as const).map((prep) => {
                  const selected = brandPrep === prep
                  return (
                    <button
                      key={prep}
                      type="button"
                      onClick={() => setBrandPrep(prep)}
                      className={tenantPanelPillClass(selected)}
                    >
                      {brandVisitPhrase(settings.name, prep)}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <Label htmlFor="unitName">Nome da unidade</Label>
              <div className="relative mt-2">
                <Store className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input
                  id="unitName"
                  value={settings.unitName ?? ''}
                  onChange={(e) => setSettings({ ...settings, unitName: e.target.value || null })}
                  className={cn(storeAdminInputClass, 'mt-0 pl-9')}
                  placeholder="Matriz"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="slug">Link personalizado do seu cardápio</Label>
              <div className="relative mt-2">
                <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input
                  id="slug"
                  value={settings.slug}
                  disabled
                  className={cn(storeAdminInputDisabledClass, 'mt-0 pl-9')}
                />
              </div>
              <p className="mt-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2.5 text-sm text-sky-900 dark:border-sky-800/60 dark:bg-sky-950/30 dark:text-sky-100">
                Este será o link do seu cardápio:{' '}
                <strong>menu.idelivery.app/{settings.slug}</strong>
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div>
                <Label htmlFor="email">Email da loja *</Label>
                <Input
                  id="email"
                  type="email"
                  value={settings.email}
                  onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                  required
                  className={storeAdminInputClass}
                />
              </div>
              <div>
                <Label htmlFor="phone">Telefone</Label>
                <Input
                  id="phone"
                  type="tel"
                  value={settings.phone || ''}
                  onChange={(e) => setSettings({ ...settings, phone: e.target.value || null })}
                  className={storeAdminInputClass}
                  placeholder="(00) 00000-0000"
                />
              </div>
              <div className="md:col-span-2">
                <Label htmlFor="document">CNPJ/CPF</Label>
                <Input
                  id="document"
                  value={settings.document || ''}
                  onChange={(e) => setSettings({ ...settings, document: e.target.value || null })}
                  className={storeAdminInputClass}
                  placeholder="00.000.000/0000-00"
                />
              </div>
            </div>
          </div>
          </TenantPanelSectionCard>

          <TenantPanelSectionCard
            title="Modos de pedidos"
            description="Escolha os modos de pedidos disponíveis para a sua loja."
          >
            <div className="space-y-3">
              <TenantPanelSettingRow
                label="Aceitar pedidos para delivery"
                control={
                  <StoreFormSwitch
                    id="delivery-enabled"
                    checked={settings.deliveryEnabled}
                    onChange={(next) => setSettings({ ...settings, deliveryEnabled: next })}
                    aria-label="Aceitar pedidos para delivery"
                  />
                }
              />
              <div className="rounded-xl border border-gray-200/60 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-900/40">
                <Label htmlFor="minOrderValue">Pedido mínimo para entrega (R$)</Label>
                <Input
                  id="minOrderValue"
                  type="text"
                  inputMode="decimal"
                  value={minOrderText}
                  onChange={(e) => setMinOrderText(e.target.value)}
                  className={cn(storeAdminInputClass, 'mt-2 max-w-xs')}
                  placeholder="0,00"
                />
              </div>
              <TenantPanelSettingRow
                label="Aceitar pedidos para retirada"
                control={
                  <StoreFormSwitch
                    id="pickup-enabled"
                    checked={settings.pickupEnabled}
                    onChange={(next) => setSettings({ ...settings, pickupEnabled: next })}
                    aria-label="Aceitar pedidos para retirada"
                  />
                }
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:max-w-lg">
                <div className="rounded-xl border border-gray-200/60 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-900/40">
                  <Label htmlFor="pickupMin">Tempo mínimo (min)</Label>
                  <Input
                    id="pickupMin"
                    type="text"
                    inputMode="numeric"
                    value={pickupMinText}
                    onChange={(e) => setPickupMinText(e.target.value.replace(/\D/g, ''))}
                    className={cn(storeAdminInputClass, 'mt-2')}
                    placeholder="20"
                  />
                </div>
                <div className="rounded-xl border border-gray-200/60 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-900/40">
                  <Label htmlFor="pickupMax">Tempo máximo (min)</Label>
                  <Input
                    id="pickupMax"
                    type="text"
                    inputMode="numeric"
                    value={pickupMaxText}
                    onChange={(e) => setPickupMaxText(e.target.value.replace(/\D/g, ''))}
                    className={cn(storeAdminInputClass, 'mt-2')}
                    placeholder="30"
                  />
                </div>
              </div>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Mesas, comandas, QR na mesa e app garçom são configurados em{' '}
                <Link href="/settings/salao" className="text-violet-600 font-semibold hover:underline">
                  Administrar loja → Config. do salão
                </Link>
                .
              </p>
            </div>
          </TenantPanelSectionCard>

          <TenantPanelSectionCard
            title="Agendamento"
            description="Permita que clientes escolham horário para receber o pedido."
          >
            <TenantPanelSettingRow
              label="Receber pedidos agendados"
              control={
                <StoreFormSwitch
                  id="schedule-enabled"
                  checked={settings.menuShowScheduleOption !== false}
                  onChange={(next) => setSettings({ ...settings, menuShowScheduleOption: next })}
                  aria-label="Receber pedidos agendados"
                />
              }
            />
          </TenantPanelSectionCard>

          <div className="flex justify-end pt-2">
            <Button type="submit" disabled={saving} className={tenantPanelAccent.btnPrimary}>
              <Save className="mr-2 h-4 w-4" />
              {saving ? 'Salvando...' : 'Salvar configurações'}
            </Button>
          </div>
        </form>
      ) : null}

      {activeTab === 'endereco' ? (
        <TenantPanelSectionCard>
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">Endereço da loja</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
            Cadastre o endereço físico da loja. Ele só aparece no cardápio público se você ativar a opção abaixo — não usamos mais bairros de zona de entrega como endereço da loja.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (!settings) return
              await saveSettings(settings)
            }}
            className="space-y-6"
          >
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-gray-200 bg-gray-50 p-4 dark:border-gray-600 dark:bg-gray-900/40">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                checked={settings.menuShowStoreAddress === true}
                onChange={(e) => setSettings({ ...settings, menuShowStoreAddress: e.target.checked })}
              />
              <span>
                <span className="font-medium text-gray-900 dark:text-white">Mostrar endereço no cardápio público</span>
                <span className="mt-1 block text-sm text-gray-600 dark:text-gray-400">
                  Quando desligado, o cliente não vê linha de endereço no topo do cardápio (recomendado se a loja não atende no local).
                </span>
              </span>
            </label>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="md:col-span-2">
                <Label htmlFor="storeStreet">Rua / logradouro</Label>
                <Input
                  id="storeStreet"
                  value={settings.storeStreet ?? ''}
                  onChange={(e) => setSettings({ ...settings, storeStreet: e.target.value || null })}
                  className={storeAdminInputClass}
                  placeholder="Ex.: Av. Principal"
                />
              </div>
              <div>
                <Label htmlFor="storeNumber">Número</Label>
                <Input
                  id="storeNumber"
                  value={settings.storeNumber ?? ''}
                  onChange={(e) => setSettings({ ...settings, storeNumber: e.target.value || null })}
                  className={storeAdminInputClass}
                  placeholder="123"
                />
              </div>
              <div>
                <Label htmlFor="storeComplement">Complemento</Label>
                <Input
                  id="storeComplement"
                  value={settings.storeComplement ?? ''}
                  onChange={(e) => setSettings({ ...settings, storeComplement: e.target.value || null })}
                  className={storeAdminInputClass}
                  placeholder="Sala, bloco..."
                />
              </div>
              <div>
                <Label htmlFor="storeNeighborhood">Bairro</Label>
                <Input
                  id="storeNeighborhood"
                  value={settings.storeNeighborhood ?? ''}
                  onChange={(e) => setSettings({ ...settings, storeNeighborhood: e.target.value || null })}
                  className={storeAdminInputClass}
                />
              </div>
              <div>
                <Label htmlFor="storeCity">Cidade</Label>
                <Input
                  id="storeCity"
                  value={settings.storeCity ?? ''}
                  onChange={(e) => setSettings({ ...settings, storeCity: e.target.value || null })}
                  className={storeAdminInputClass}
                />
              </div>
              <div>
                <Label htmlFor="storeState">UF</Label>
                <Input
                  id="storeState"
                  value={settings.storeState ?? ''}
                  onChange={(e) => setSettings({ ...settings, storeState: e.target.value.slice(0, 2).toUpperCase() || null })}
                  className={storeAdminInputClass}
                  maxLength={2}
                  placeholder="PE"
                />
              </div>
              <div>
                <Label htmlFor="storeZipCode">CEP</Label>
                <Input
                  id="storeZipCode"
                  value={settings.storeZipCode ?? ''}
                  onChange={(e) => setSettings({ ...settings, storeZipCode: e.target.value || null })}
                  className={storeAdminInputClass}
                  placeholder="00000-000"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button type="submit" disabled={saving} className="bg-blue-600 hover:bg-blue-700">
                <Save className="h-4 w-4 mr-2" />
                {saving ? 'Salvando...' : 'Salvar endereço'}
              </Button>
            </div>
          </form>
        </TenantPanelSectionCard>
      ) : null}

      {activeTab === 'conta' ? (
        <TenantPanelSectionCard>
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-6">Conta</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <Label>Nome do usuário</Label>
              <Input value={session?.user?.name || 'Não informado'} disabled className={storeAdminInputDisabledClass} />
            </div>
            <div>
              <Label>Email de acesso</Label>
              <Input value={session?.user?.email || 'Não informado'} disabled className={storeAdminInputDisabledClass} />
            </div>
            <div>
              <Label>Perfil de acesso</Label>
              <Input value={session?.user?.role || 'LOJISTA'} disabled className={storeAdminInputDisabledClass} />
            </div>
            <div>
              <Label>Loja vinculada</Label>
              <Input value={settings.name} disabled className={storeAdminInputDisabledClass} />
            </div>
          </div>
          <p className="mt-4 text-xs text-gray-500 dark:text-gray-400">
            Para alterar dados da loja, use a aba <strong>Dados da Loja</strong>.
          </p>
        </TenantPanelSectionCard>
      ) : null}

      {activeTab === 'seguranca' ? (
        <TenantPanelSectionCard>
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-6">Segurança</h2>
          <form onSubmit={handleSavePassword} className="space-y-5 max-w-xl">
            <div>
              <Label htmlFor="currentPassword">Senha atual</Label>
              <Input
                id="currentPassword"
                type="password"
                value={passwordForm.currentPassword}
                onChange={(e) => setPasswordForm((prev) => ({ ...prev, currentPassword: e.target.value }))}
                className={storeAdminInputClass}
              />
            </div>
            <div>
              <Label htmlFor="newPassword">Nova senha</Label>
              <Input
                id="newPassword"
                type="password"
                value={passwordForm.newPassword}
                onChange={(e) => setPasswordForm((prev) => ({ ...prev, newPassword: e.target.value }))}
                className={storeAdminInputClass}
              />
            </div>
            <div>
              <Label htmlFor="confirmPassword">Confirmar nova senha</Label>
              <Input
                id="confirmPassword"
                type="password"
                value={passwordForm.confirmPassword}
                onChange={(e) => setPasswordForm((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                className={storeAdminInputClass}
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" disabled={savingPassword} className="bg-blue-600 hover:bg-blue-700">
                {savingPassword ? 'Atualizando...' : 'Atualizar senha'}
              </Button>
            </div>
          </form>
        </TenantPanelSectionCard>
      ) : null}
      </div>
      </div>
    </div>
  )
}

