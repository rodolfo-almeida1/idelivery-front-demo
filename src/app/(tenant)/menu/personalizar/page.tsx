'use client'

import React, { useState } from 'react'
import Image from 'next/image'
import { 
  Save, 
  Palette, 
  Layout, 
  Image as ImageIcon, 
  Type, 
  Eye, 
  Smartphone, 
  Monitor,
  Undo2,
  Check,
  Store,
  ChevronRight,
  Sparkles,
  ShoppingCart,
  ExternalLink
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { toast } from '@/hooks/useToast'
import { useTenantSettings } from '@/hooks/useTenantSettings'
import type { TenantSettings } from '@/types/tenant-settings'
import { MenuWelcomePopupSettingsEditor } from '@/components/tenant/MenuWelcomePopupSettingsEditor'
import { parseMenuWelcomePopupSettings } from '@/lib/menu/menu-welcome-popup'
import { formatPartyLeadMinutes, PARTY_LEAD_MINUTE_OPTIONS } from '@/lib/salgateria/party-schedule'
import { SALGATERIA_CONTACT_DAY_OPTIONS } from '@/lib/salgateria/contact-windows'

export default function MenuCustomizationPage() {
  const { settings, setSettings, loading, saving, saveSettings } = useTenantSettings()
  const [previewMode, setPreviewMode] = useState<'mobile' | 'desktop'>('mobile')
  const [activeTab, setActiveTab] = useState('visual')

  const handleBackgroundUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !settings) return
    
    // Validar tamanho (5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: 'Arquivo muito grande. Máximo 5MB.', variant: 'destructive' })
      return
    }

    toast({ title: 'Enviando imagem de fundo...' })
    
    const formData = new FormData()
    formData.append('file', file)
    formData.append('type', 'tenant')
    
    try {
      const res = await fetch('/api/upload', { 
        method: 'POST', 
        body: formData 
      })
      
      const data = await res.json()
      
      if (res.ok && data.url) {
        // Atualiza o estado local IMEDIATAMENTE para o preview funcionar
        setSettings((prev: TenantSettings | null) => prev ? { ...prev, menuBackgroundImage: data.url } : null)
        
        // Salva no banco de dados
        await saveSettings({ ...settings, menuBackgroundImage: data.url })
        toast({ title: 'Imagem de fundo enviada!', variant: 'success' })
      } else {
        toast({ title: data.error || 'Erro ao enviar imagem.', variant: 'destructive' })
      }
    } catch (error) {
      toast({ title: 'Erro de conexão ao enviar imagem.', variant: 'destructive' })
    } finally {
      e.target.value = ''
    }
  }

  const handleHeaderBackgroundUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !settings) return
    
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: 'Arquivo muito grande. Máximo 5MB.', variant: 'destructive' })
      return
    }

    toast({ title: 'Enviando banner do cabeçalho (computador)...' })
    
    const formData = new FormData()
    formData.append('file', file)
    formData.append('type', 'tenant')
    
    try {
      const res = await fetch('/api/upload', { method: 'POST', body: formData })
      const data = await res.json()
      
      if (res.ok && data.url) {
        setSettings((prev: TenantSettings | null) => prev ? { ...prev, menuHeaderBackgroundImage: data.url } : null)
        await saveSettings({ ...settings, menuHeaderBackgroundImage: data.url })
        toast({ title: 'Banner enviado!', variant: 'success' })
      } else {
        toast({ title: data.error || 'Erro ao enviar banner.', variant: 'destructive' })
      }
    } catch (error) {
      toast({ title: 'Erro de conexão ao enviar banner.', variant: 'destructive' })
    } finally {
      e.target.value = ''
    }
  }

  const handleHeaderBackgroundMobileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !settings) return
    
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: 'Arquivo muito grande. Máximo 5MB.', variant: 'destructive' })
      return
    }

    toast({ title: 'Enviando banner do cabeçalho (celular)...' })
    
    const formData = new FormData()
    formData.append('file', file)
    formData.append('type', 'tenant')
    
    try {
      const res = await fetch('/api/upload', { method: 'POST', body: formData })
      const data = await res.json()
      
      if (res.ok && data.url) {
        setSettings((prev: TenantSettings | null) => prev ? { ...prev, menuHeaderBackgroundImageMobile: data.url } : null)
        await saveSettings({ ...settings, menuHeaderBackgroundImageMobile: data.url })
        toast({ title: 'Banner celular enviado!', variant: 'success' })
      } else {
        toast({ title: data.error || 'Erro ao enviar banner.', variant: 'destructive' })
      }
    } catch (error) {
      toast({ title: 'Erro de conexão ao enviar banner.', variant: 'destructive' })
    } finally {
      e.target.value = ''
    }
  }

  const handleStoreLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !settings) return

    if (file.size > 5 * 1024 * 1024) {
      toast({ title: 'Arquivo muito grande. Máximo 5MB.', variant: 'destructive' })
      return
    }

    toast({ title: 'Enviando nova logo...' })

    const formData = new FormData()
    formData.append('file', file)
    formData.append('type', 'tenant')

    try {
      const res = await fetch('/api/upload', { method: 'POST', body: formData })
      const data = await res.json()

      if (res.ok && data.url) {
        setSettings((prev: TenantSettings | null) => (prev ? { ...prev, logo: data.url } : null))
        await saveSettings({ ...settings, logo: data.url })
        toast({ title: 'Logo atualizada com sucesso!', variant: 'success' })
      } else {
        toast({ title: data.error || 'Erro ao enviar logo.', variant: 'destructive' })
      }
    } catch (error) {
      toast({ title: 'Erro de conexão ao enviar logo.', variant: 'destructive' })
    } finally {
      e.target.value = ''
    }
  }

  const handleSalgateriaCardImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'salgateriaRetailImage' | 'salgateriaPartyImage'
  ) => {
    const file = e.target.files?.[0]
    if (!file || !settings) return
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: 'Arquivo muito grande. Máximo 5MB.', variant: 'destructive' })
      e.target.value = ''
      return
    }
    toast({ title: 'Enviando imagem do card...' })
    const formData = new FormData()
    formData.append('file', file)
    formData.append('type', 'tenant')
    try {
      const res = await fetch('/api/upload', { method: 'POST', body: formData })
      const data = await res.json()
      if (res.ok && data.url) {
        setSettings((prev: TenantSettings | null) => (prev ? { ...prev, [field]: data.url } : null))
        await saveSettings({ ...settings, [field]: data.url })
        toast({ title: 'Imagem do card enviada!', variant: 'success' })
      } else {
        toast({ title: data.error || 'Erro ao enviar imagem.', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erro de conexão ao enviar imagem.', variant: 'destructive' })
    } finally {
      e.target.value = ''
    }
  }

  const handleRemoveSalgateriaCardImage = async (
    field: 'salgateriaRetailImage' | 'salgateriaPartyImage'
  ) => {
    if (!settings) return
    setSettings((prev: TenantSettings | null) => (prev ? { ...prev, [field]: null } : null))
    await saveSettings({ ...settings, [field]: null })
    toast({ title: 'Imagem removida.', variant: 'success' })
  }

  const handleRemoveStoreLogo = async () => {
    if (!settings) return
    setSettings((prev: TenantSettings | null) => (prev ? { ...prev, logo: null } : null))
    const ok = await saveSettings({ ...settings, logo: null })
    if (ok) {
      toast({ title: 'Logo removida.', variant: 'success' })
    } else {
      toast({ title: 'Não foi possível remover a logo.', variant: 'destructive' })
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!settings) return
    
    console.log('[MenuCustomization] 🎨 Clicou em SALVAR com o seguinte estado:', {
      menuTheme: settings.menuTheme,
      buttonColor: settings.buttonColor,
      primaryColor: settings.primaryColor,
      secondaryColor: settings.secondaryColor,
      menuBackgroundImage: settings.menuBackgroundImage,
      menuHeaderBackgroundImage: settings.menuHeaderBackgroundImage,
      menuHeaderBackgroundImageMobile: settings.menuHeaderBackgroundImageMobile
    })
    
    const ok = await saveSettings(settings)
    if (ok) {
      toast({ title: 'Configurações do cardápio salvas!', variant: 'success' })
      // Pequeno delay para garantir que o banco atualizou antes de sugerir ver o cardápio
      setTimeout(() => {
        toast({ title: 'Dica', description: 'Clique em "Ver Cardápio" para ver as mudanças ao vivo.' })
      }, 1000)
    }
  }

  const menuUrl = settings?.slug 
    ? `https://menu.idelivery.app/${settings.slug}`
    : '#'

  const brandPresets = [
    { name: 'Delivery moderno', button: '#F97316', primary: '#FFF7ED', secondary: '#1F2937', theme: 'CUSTOM' },
    { name: 'Premium escuro', button: '#F59E0B', primary: '#0F172A', secondary: '#F8FAFC', theme: 'DARK' },
    { name: 'Natural', button: '#16A34A', primary: '#F0FDF4', secondary: '#14532D', theme: 'CUSTOM' },
    { name: 'Doce e leve', button: '#EC4899', primary: '#FDF2F8', secondary: '#831843', theme: 'CUSTOM' },
    { name: 'Azul confiança', button: '#2563EB', primary: '#EFF6FF', secondary: '#172554', theme: 'CUSTOM' },
    { name: 'Minimal clean', button: '#111827', primary: '#FFFFFF', secondary: '#111827', theme: 'LIGHT' },
  ]

  const headerStyles = [
    { id: 'DEFAULT', label: 'Clássico', desc: 'Logo e nome bem visíveis, bom para qualquer loja.', height: 'h-20', align: 'items-center justify-center' },
    { id: 'MINIMAL', label: 'Compacto', desc: 'Menos altura no topo e mais foco nos produtos.', height: 'h-12', align: 'items-center justify-start' },
    { id: 'BOLD', label: 'Banner premium', desc: 'Imagem maior, ideal para marcas com foto forte.', height: 'h-28', align: 'items-end justify-start' },
  ]

  const businessTypes = [
    { value: 'HAMBURGUERIA', label: 'Hamburgueria', hint: 'Textos e observações mais voltados para lanches.' },
    { value: 'PIZZARIA', label: 'Pizzaria', hint: 'Melhor para tamanhos, sabores e pizza meio a meio.' },
    { value: 'RESTAURANTE', label: 'Restaurante', hint: 'Boa leitura para pratos, marmitas e refeições.' },
    { value: 'LANCHONETE', label: 'Lanchonete', hint: 'Fluxo rápido para combos e bebidas.' },
    { value: 'DISTRIBUIDORA_BEBIDAS', label: 'Distribuidora de Bebidas', hint: 'Organização melhor para bebidas e combos.' },
    { value: 'MERCADO', label: 'Mercado', hint: 'Funciona bem para muitos itens e categorias.' },
    { value: 'PADARIA', label: 'Padaria', hint: 'Visual leve para vitrine e encomendas.' },
    { value: 'SALGATERIA', label: 'Salgateria', hint: 'Separa pronta entrega de encomendas para festa.' },
    { value: 'ACADEMIA_ALIMENTOS', label: 'Fitness / Saudável', hint: 'Ideal para marmitas fit e alimentação saudável.' },
    { value: 'OUTROS', label: 'Outros', hint: 'Configuração neutra para qualquer operação.' },
  ]

  const isPreviewDark = settings?.menuTheme === 'DARK'
  const previewSurface = isPreviewDark
    ? '#0f172a'
    : settings?.menuTheme === 'CUSTOM'
      ? settings.primaryColor || '#f5f5f5'
      : '#f5f5f5'
  const previewContent = isPreviewDark ? '#111827' : '#ffffff'
  const previewText = isPreviewDark
    ? '#FFFFFF'
    : settings?.menuTheme === 'CUSTOM'
      ? settings.secondaryColor || '#111827'
      : '#111827'
  const previewMuted = isPreviewDark ? '#9ca3af' : '#8b8b8b'
  const previewBorder = isPreviewDark ? '#374151' : '#ebebeb'

  const restoreDefaults = () => {
    if (!settings) return
    setSettings({
      ...settings,
      primaryColor: '#000000',
      secondaryColor: '#FFFFFF',
      buttonColor: '#F97316',
      menuTheme: 'LIGHT',
      menuHeaderStyle: 'DEFAULT',
    })
    toast({ title: 'Cores e estilos restaurados para o padrão.' })
  }

  if (loading || !settings) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  return (
    <div className="max-w-[1600px] mx-auto space-y-6">
      <div className="overflow-hidden rounded-3xl border border-blue-100 bg-gradient-to-br from-blue-50 via-white to-orange-50 p-5 shadow-sm dark:border-gray-800 dark:from-gray-900 dark:via-gray-900 dark:to-gray-800 sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-3xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white/80 px-3 py-1 text-xs font-bold uppercase tracking-wide text-blue-700 shadow-sm dark:border-blue-900/40 dark:bg-blue-950/30 dark:text-blue-300">
              <Sparkles className="h-3.5 w-3.5" />
              Central de estilo do cardápio
            </div>
            <h1 className="text-2xl font-black tracking-tight text-gray-950 dark:text-white sm:text-3xl">
              Personalize a experiência que o cliente vê
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-gray-600 dark:text-gray-300 sm:text-base">
              Ajuste cores, banners, estilo do topo, opções de checkout e detalhes de confiança sem mexer em código.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white/75 p-2 text-center shadow-sm ring-1 ring-gray-100 dark:bg-gray-950/40 dark:ring-gray-800 sm:min-w-[330px]">
            <div className="rounded-xl px-3 py-2">
              <p className="text-lg font-black text-gray-950 dark:text-white">4</p>
              <p className="text-[11px] font-semibold text-gray-500">áreas</p>
            </div>
            <div className="rounded-xl px-3 py-2">
              <p className="text-lg font-black text-gray-950 dark:text-white">6</p>
              <p className="text-[11px] font-semibold text-gray-500">presets</p>
            </div>
            <div className="rounded-xl px-3 py-2">
              <p className="text-lg font-black text-gray-950 dark:text-white">ao vivo</p>
              <p className="text-[11px] font-semibold text-gray-500">preview</p>
            </div>
          </div>
        </div>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Button 
            variant="outline" 
            onClick={() => window.open(menuUrl, '_blank')}
            disabled={!settings?.slug}
            className="gap-2 border-blue-200 bg-white/80 text-blue-700 hover:bg-blue-50"
          >
            <ExternalLink className="h-4 w-4" /> Ver Cardápio
          </Button>
          <Button variant="outline" onClick={restoreDefaults} className="gap-2">
            <Undo2 className="h-4 w-4" /> Padrão
          </Button>
          <Button onClick={handleSubmit} disabled={saving} className="gap-2 bg-blue-600 shadow-lg shadow-blue-200 hover:bg-blue-700 dark:shadow-none">
            <Save className="h-4 w-4" /> {saving ? 'Salvando...' : 'Salvar Alterações'}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
        {/* Painel de Configurações */}
        <div className="xl:col-span-5 space-y-6">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid grid-cols-2 sm:grid-cols-4 w-full mb-6 bg-gray-100/50 dark:bg-gray-800/50 p-1.5 rounded-2xl border border-gray-200/50 dark:border-gray-700/50 backdrop-blur-sm h-auto">
              <TabsTrigger 
                value="visual" 
                className="gap-2 py-3 rounded-xl data-[state=active]:bg-white dark:data-[state=active]:bg-gray-700 data-[state=active]:text-blue-600 data-[state=active]:shadow-sm transition-all duration-300"
              >
                <Palette className="h-4 w-4" /> Visual
              </TabsTrigger>
              <TabsTrigger 
                value="layout" 
                className="gap-2 py-3 rounded-xl data-[state=active]:bg-white dark:data-[state=active]:bg-gray-700 data-[state=active]:text-blue-600 data-[state=active]:shadow-sm transition-all duration-300"
              >
                <Layout className="h-4 w-4" /> Layout
              </TabsTrigger>
              <TabsTrigger 
                value="imagens" 
                className="gap-2 py-3 rounded-xl data-[state=active]:bg-white dark:data-[state=active]:bg-gray-700 data-[state=active]:text-blue-600 data-[state=active]:shadow-sm transition-all duration-300"
              >
                <ImageIcon className="h-4 w-4" /> Imagens
              </TabsTrigger>
              <TabsTrigger
                value="experiencia"
                className="gap-2 py-3 rounded-xl data-[state=active]:bg-white dark:data-[state=active]:bg-gray-700 data-[state=active]:text-blue-600 data-[state=active]:shadow-sm transition-all duration-300"
              >
                <Store className="h-4 w-4" /> Experiência
              </TabsTrigger>
            </TabsList>

            <TabsContent value="visual" className="space-y-6">
              <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm space-y-6">
                <h3 className="font-semibold text-lg flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-amber-500" /> Cores da Marca
                </h3>

                <div className="space-y-3">
                  <div>
                    <Label>Presets rápidos</Label>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      Comece por uma base pronta e ajuste os detalhes depois.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {brandPresets.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => setSettings({
                          ...settings,
                          buttonColor: preset.button,
                          primaryColor: preset.primary,
                          secondaryColor: preset.secondary,
                          menuTheme: preset.theme,
                        })}
                        className="rounded-2xl border border-gray-100 bg-gray-50 p-3 text-left transition-all hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md dark:border-gray-700 dark:bg-gray-900"
                      >
                        <div className="mb-3 flex gap-1.5">
                          <span className="h-6 w-6 rounded-full ring-2 ring-white" style={{ backgroundColor: preset.button }} />
                          <span className="h-6 w-6 rounded-full ring-2 ring-white" style={{ backgroundColor: preset.primary }} />
                          <span className="h-6 w-6 rounded-full ring-2 ring-white" style={{ backgroundColor: preset.secondary }} />
                        </div>
                        <p className="text-sm font-bold text-gray-900 dark:text-white">{preset.name}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">{preset.theme === 'DARK' ? 'Tema escuro' : preset.theme === 'CUSTOM' ? 'Tema personalizado' : 'Tema claro'}</p>
                      </button>
                    ))}
                  </div>
                </div>
                
                <div className="grid grid-cols-1 gap-6">
                  <div className="space-y-3">
                    <Label htmlFor="buttonColor">Cor Principal (Botões e Destaques)</Label>
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <Input
                          id="buttonColor"
                          type="color"
                          value={settings.buttonColor || '#F97316'}
                          onChange={(e) => setSettings({ ...settings, buttonColor: e.target.value })}
                          className="h-12 w-16 p-1 rounded-lg cursor-pointer border-2 border-gray-200 dark:border-gray-600"
                        />
                      </div>
                      <Input
                        type="text"
                        value={settings.buttonColor || '#F97316'}
                        onChange={(e) => setSettings({ ...settings, buttonColor: e.target.value })}
                        className="flex-1 font-mono"
                        placeholder="#HEX"
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    <Label htmlFor="primaryColor">Cor de Fundo Primária</Label>
                    <div className="flex items-center gap-3">
                      <Input
                        id="primaryColor"
                        type="color"
                        value={settings.primaryColor || '#000000'}
                        onChange={(e) => setSettings({ ...settings, primaryColor: e.target.value })}
                        className="h-12 w-16 p-1 rounded-lg cursor-pointer border-2 border-gray-200 dark:border-gray-600"
                      />
                      <Input
                        type="text"
                        value={settings.primaryColor || '#000000'}
                        onChange={(e) => setSettings({ ...settings, primaryColor: e.target.value })}
                        className="flex-1 font-mono"
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    <Label htmlFor="secondaryColor">Cor de Texto/Secundária</Label>
                    <div className="flex items-center gap-3">
                      <Input
                        id="secondaryColor"
                        type="color"
                        value={settings.secondaryColor || '#FFFFFF'}
                        onChange={(e) => setSettings({ ...settings, secondaryColor: e.target.value })}
                        className="h-12 w-16 p-1 rounded-lg cursor-pointer border-2 border-gray-200 dark:border-gray-600"
                      />
                      <Input
                        type="text"
                        value={settings.secondaryColor || '#FFFFFF'}
                        onChange={(e) => setSettings({ ...settings, secondaryColor: e.target.value })}
                        className="flex-1 font-mono"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm space-y-4">
                <h3 className="font-semibold text-lg flex items-center gap-2">
                  <Type className="h-5 w-5 text-blue-500" /> Tema Base
                </h3>
                <div className="grid grid-cols-3 gap-3">
                  {['LIGHT', 'DARK', 'CUSTOM'].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        console.log(`[MenuCustomization] 🎨 Usuário clicou no tema: ${t}`)
                        console.log('[MenuCustomization] Estado ANTES da mudança:', settings.menuTheme)
                        setSettings({ ...settings, menuTheme: t })
                        console.log('[MenuCustomization] Estado DEPOIS da mudança (requisitado):', t)
                      }}
                      className={`py-3 px-4 rounded-lg border-2 text-sm font-medium transition-all ${
                        settings.menuTheme === t
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-900/20 text-blue-600'
                          : 'border-gray-100 dark:border-gray-700 hover:border-gray-200 dark:hover:border-gray-600'
                      }`}
                    >
                      {t === 'LIGHT' ? 'Claro' : t === 'DARK' ? 'Escuro' : 'Personalizado'}
                    </button>
                  ))}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="layout" className="space-y-6">
              <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm space-y-6">
                <h3 className="font-semibold text-lg flex items-center gap-2">
                  <Layout className="h-5 w-5 text-purple-500" /> Estilo do Cabeçalho
                </h3>
                <div className="space-y-4">
                  {headerStyles.map((style) => (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() => setSettings({ ...settings, menuHeaderStyle: style.id })}
                      className={`w-full p-4 rounded-xl border-2 text-left transition-all flex items-center justify-between ${
                        settings.menuHeaderStyle === style.id
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-900/20 shadow-md'
                          : 'border-gray-100 dark:border-gray-700 hover:border-gray-200 dark:hover:border-gray-600'
                      }`}
                    >
                      <div>
                        <p className={`font-bold ${settings.menuHeaderStyle === style.id ? 'text-blue-600' : ''}`}>{style.label}</p>
                        <p className="text-sm text-gray-500 dark:text-gray-400">{style.desc}</p>
                      </div>
                      {settings.menuHeaderStyle === style.id && <div className="bg-blue-600 rounded-full p-1"><Check className="h-4 w-4 text-white" /></div>}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-3 rounded-2xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-900">
                  {headerStyles.map((style) => (
                    <button
                      key={`preview-${style.id}`}
                      type="button"
                      onClick={() => setSettings({ ...settings, menuHeaderStyle: style.id })}
                      className={`rounded-xl border p-2 transition-all ${
                        settings.menuHeaderStyle === style.id
                          ? 'border-blue-500 bg-white shadow-sm dark:bg-gray-800'
                          : 'border-transparent hover:border-gray-200 dark:hover:border-gray-700'
                      }`}
                    >
                      <div className={`${style.height} ${style.align} flex rounded-lg bg-gradient-to-br from-gray-200 to-gray-100 p-2 dark:from-gray-700 dark:to-gray-800`}>
                        <span className="h-6 w-6 rounded-full bg-white shadow" />
                      </div>
                      <p className="mt-2 text-[11px] font-bold text-gray-600 dark:text-gray-300">{style.label}</p>
                    </button>
                  ))}
                </div>

                <div className="pt-4 border-t border-gray-100 dark:border-gray-700 space-y-4">
                  <label className="flex items-start gap-3 cursor-pointer group">
                    <input
                      type="checkbox"
                      checked={settings.menuHeaderShowStoreName !== false}
                      onChange={(e) => setSettings({ ...settings, menuHeaderShowStoreName: e.target.checked })}
                      className="mt-1 h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>
                      <span className="font-medium block">Exibir nome da loja no cabeçalho</span>
                      <span className="text-sm text-gray-500 dark:text-gray-400">Desmarque se sua logo já contém o nome da marca</span>
                    </span>
                  </label>
                  <label className="flex items-start gap-3 cursor-pointer group">
                    <input
                      type="checkbox"
                      checked={settings.menuShowStoreAddress === true}
                      onChange={(e) => setSettings({ ...settings, menuShowStoreAddress: e.target.checked })}
                      className="mt-1 h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>
                      <span className="font-medium block">Mostrar endereço da loja no cardápio</span>
                      <span className="text-sm text-gray-500 dark:text-gray-400">Ajuda a passar confiança para retirada e atendimento local.</span>
                    </span>
                  </label>
                  <label className="flex items-start gap-3 cursor-pointer group">
                    <input
                      type="checkbox"
                      checked={settings.menuShowScheduleOption !== false}
                      onChange={(e) => setSettings({ ...settings, menuShowScheduleOption: e.target.checked })}
                      className="mt-1 h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>
                      <span className="font-medium block">Permitir agendamento no checkout</span>
                      <span className="text-sm text-gray-500 dark:text-gray-400">
                        Quando desmarcado, o cliente não vê &quot;Quando deseja receber?&quot; — o pedido segue como o mais rápido possível.
                      </span>
                    </span>
                  </label>
                </div>
              </div>

            </TabsContent>

            <TabsContent value="experiencia" className="space-y-6">
              <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm space-y-5">
                <div>
                  <h3 className="font-semibold text-lg flex items-center gap-2">
                    <Store className="h-5 w-5 text-green-500" /> Tipo de negócio
                  </h3>
                  <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    Isso ajusta textos de ajuda, observações e contexto do cardápio para vender melhor.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {businessTypes.map((type) => (
                    <button
                      key={type.value}
                      type="button"
                      onClick={() => setSettings({ ...settings, businessType: type.value })}
                      className={`rounded-2xl border p-4 text-left transition-all hover:-translate-y-0.5 ${
                        (settings.businessType || 'OUTROS') === type.value
                          ? 'border-blue-500 bg-blue-50 shadow-sm dark:bg-blue-950/30'
                          : 'border-gray-100 bg-gray-50 hover:border-gray-200 dark:border-gray-700 dark:bg-gray-900'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-bold text-gray-900 dark:text-white">{type.label}</p>
                          <p className="mt-1 text-xs leading-relaxed text-gray-500 dark:text-gray-400">{type.hint}</p>
                        </div>
                        {(settings.businessType || 'OUTROS') === type.value && (
                          <span className="rounded-full bg-blue-600 p-1 text-white">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {(settings.businessType || 'OUTROS') === 'SALGATERIA' && (
                <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm space-y-5">
                  <div>
                    <h3 className="font-semibold text-lg flex items-center gap-2">
                      <ShoppingCart className="h-5 w-5 text-blue-500" /> Modo Salgateria
                    </h3>
                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                      Separe pronta entrega de encomendas para festa no cardápio, checkout e gestor.
                    </p>
                  </div>

                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.salgateriaPartyOrderingEnabled !== false}
                      onChange={(e) =>
                        setSettings({ ...settings, salgateriaPartyOrderingEnabled: e.target.checked })
                      }
                      className="mt-1 h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>
                      <span className="font-medium block">Mostrar escolha inicial no cardápio</span>
                      <span className="text-sm text-gray-500 dark:text-gray-400">
                        Exibe os cards de comprar agora ou encomendar para festa ao abrir o link.
                      </span>
                    </span>
                  </label>

                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.salgateriaWholesaleWizardEnabled !== false}
                      onChange={(e) =>
                        setSettings({ ...settings, salgateriaWholesaleWizardEnabled: e.target.checked })
                      }
                      className="mt-1 h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>
                      <span className="font-medium block">Usar fluxo guiado de atacado por etapas</span>
                      <span className="text-sm text-gray-500 dark:text-gray-400">
                        Organiza o pedido em etapas: quantidade, sabores e revisão final.
                      </span>
                    </span>
                  </label>

                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.salgateriaPartyPartialPaymentEnabled === true}
                      onChange={(e) =>
                        setSettings({ ...settings, salgateriaPartyPartialPaymentEnabled: e.target.checked })
                      }
                      className="mt-1 h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>
                      <span className="font-medium block">Permitir pagamento parcial (50% agora)</span>
                      <span className="text-sm text-gray-500 dark:text-gray-400">
                        Para encomendas de festa, cobra metade no checkout e deixa metade para a entrega.
                      </span>
                    </span>
                  </label>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="space-y-1">
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-200">Texto do card varejo</span>
                      <input
                        value={String(settings.salgateriaRetailLabel || 'Comprar agora')}
                        onChange={(e) => setSettings({ ...settings, salgateriaRetailLabel: e.target.value })}
                        className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-200">Texto do card festa</span>
                      <input
                        value={String(settings.salgateriaPartyLabel || 'Encomendar para festa')}
                        onChange={(e) => setSettings({ ...settings, salgateriaPartyLabel: e.target.value })}
                        className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
                      />
                    </label>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="space-y-1">
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-200">Título do pop-up</span>
                      <input
                        value={String(settings.salgateriaChoiceTitle || 'Como você deseja pedir?')}
                        onChange={(e) => setSettings({ ...settings, salgateriaChoiceTitle: e.target.value })}
                        maxLength={120}
                        className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-200">Subtítulo do pop-up</span>
                      <input
                        value={String(
                          settings.salgateriaChoiceSubtitle ||
                            'Escolha uma opção para organizarmos o cardápio e o checkout.'
                        )}
                        onChange={(e) => setSettings({ ...settings, salgateriaChoiceSubtitle: e.target.value })}
                        maxLength={200}
                        className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
                      />
                    </label>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="space-y-1">
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-200">Descrição do card varejo</span>
                      <textarea
                        rows={2}
                        value={String(
                          settings.salgateriaRetailDescription ||
                            'Para coxinhas, pastéis, bebidas e pedidos de pronta entrega.'
                        )}
                        onChange={(e) => setSettings({ ...settings, salgateriaRetailDescription: e.target.value })}
                        maxLength={200}
                        className="w-full resize-none rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-200">Descrição do card festa</span>
                      <textarea
                        rows={2}
                        value={String(
                          settings.salgateriaPartyDescription ||
                            'Para mini salgados, centos, kits festa e pedidos agendados.'
                        )}
                        onChange={(e) => setSettings({ ...settings, salgateriaPartyDescription: e.target.value })}
                        maxLength={200}
                        className="w-full resize-none rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
                      />
                    </label>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <SalgateriaCardImageField
                      label="Imagem de fundo — card varejo"
                      image={settings.salgateriaRetailImage ?? null}
                      onUpload={(e) => handleSalgateriaCardImageUpload(e, 'salgateriaRetailImage')}
                      onRemove={() => handleRemoveSalgateriaCardImage('salgateriaRetailImage')}
                    />
                    <SalgateriaCardImageField
                      label="Imagem de fundo — card festa"
                      image={settings.salgateriaPartyImage ?? null}
                      onUpload={(e) => handleSalgateriaCardImageUpload(e, 'salgateriaPartyImage')}
                      onRemove={() => handleRemoveSalgateriaCardImage('salgateriaPartyImage')}
                    />
                  </div>
                  <p className="-mt-1 text-xs text-gray-500 dark:text-gray-400">
                    A imagem recebe uma camada escura automática para manter os textos legíveis. Sem
                    imagem, o card usa o estilo padrão.
                  </p>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="space-y-1">
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
                        Quantidade mínima do pedido de atacado
                      </span>
                      <input
                        type="number"
                        min={1}
                        value={Number(settings.salgateriaFestaMinQuantity ?? 30)}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            salgateriaFestaMinQuantity: Math.max(1, Number(e.target.value || 30)),
                          })
                        }
                        className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
                      />
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        Mínimo no wizard &quot;Montar pedido de festa&quot; e no atacado do cardápio.
                      </span>
                    </label>
                    <label className="space-y-1">
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
                        Incremento de quantidade no atacado
                      </span>
                      <input
                        type="number"
                        min={1}
                        value={Number(settings.salgateriaFestaQuantityStep ?? 10)}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            salgateriaFestaQuantityStep: Math.max(1, Number(e.target.value || 10)),
                          })
                        }
                        className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
                      />
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        Usado só nos botões +/− do cardápio. O cliente pode digitar qualquer
                        quantidade a partir do mínimo (ex.: 50).
                      </span>
                    </label>
                    <label className="space-y-1">
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
                        Antecedência mínima para agendar
                      </span>
                      <select
                        value={Number(settings.salgateriaPartyMinLeadMinutes ?? 30)}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            salgateriaPartyMinLeadMinutes: Number(e.target.value),
                          })
                        }
                        className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
                      >
                        {PARTY_LEAD_MINUTE_OPTIONS.map((minutes) => (
                          <option key={minutes} value={minutes}>
                            {formatPartyLeadMinutes(minutes)}
                          </option>
                        ))}
                      </select>
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        O cliente só poderá agendar retirada ou entrega a partir desse prazo após
                        fazer o pedido.
                      </span>
                    </label>
                  </div>

                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-4 space-y-4 dark:border-gray-700 dark:bg-gray-900">
                    <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                      Agendamento e contato especial
                    </p>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                      Encomendas de festa só podem ser agendadas dentro do horário de funcionamento
                      da loja. Fora desse horário, use o card de contato abaixo (ex.: sábados à tarde
                      e domingos).
                    </p>

                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.salgateriaContactCardEnabled === true}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            salgateriaContactCardEnabled: e.target.checked,
                            salgateriaContactWindows:
                              settings.salgateriaContactWindows?.length
                                ? settings.salgateriaContactWindows
                                : [
                                    { dayOfWeek: 'SATURDAY', startTime: '12:00', endTime: '23:59' },
                                    { dayOfWeek: 'SUNDAY', startTime: '00:00', endTime: '23:59' },
                                  ],
                          })
                        }
                        className="mt-1 h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>
                        <span className="font-medium block">
                          Mostrar 3º card de contato no pop-up inicial
                        </span>
                        <span className="text-sm text-gray-500 dark:text-gray-400">
                          Aparece só nos horários configurados, com link para WhatsApp ou ligação.
                        </span>
                      </span>
                    </label>

                    {settings.salgateriaContactCardEnabled === true && (
                      <div className="space-y-4 border-t border-gray-200 pt-4 dark:border-gray-700">
                        <label className="space-y-1 block">
                          <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
                            Número (WhatsApp / ligação)
                          </span>
                          <input
                            type="tel"
                            value={String(settings.salgateriaContactPhone || '')}
                            onChange={(e) =>
                              setSettings({ ...settings, salgateriaContactPhone: e.target.value })
                            }
                            placeholder="87991206557"
                            className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
                          />
                        </label>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <label className="space-y-1">
                            <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
                              Título do card
                            </span>
                            <input
                              value={String(settings.salgateriaContactLabel || 'Agendar por WhatsApp')}
                              onChange={(e) =>
                                setSettings({ ...settings, salgateriaContactLabel: e.target.value })
                              }
                              maxLength={120}
                              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
                              Ação ao tocar
                            </span>
                            <select
                              value={String(settings.salgateriaContactAction || 'WHATSAPP')}
                              onChange={(e) =>
                                setSettings({
                                  ...settings,
                                  salgateriaContactAction: e.target.value,
                                })
                              }
                              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
                            >
                              <option value="WHATSAPP">Só WhatsApp</option>
                              <option value="CALL">Só ligação</option>
                              <option value="BOTH">WhatsApp e ligação</option>
                            </select>
                          </label>
                        </div>
                        <label className="space-y-1 block">
                          <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
                            Descrição do card
                          </span>
                          <textarea
                            rows={2}
                            value={String(
                              settings.salgateriaContactDescription ||
                                'Em alguns horários, encomendas são exclusivas por este contato.'
                            )}
                            onChange={(e) =>
                              setSettings({
                                ...settings,
                                salgateriaContactDescription: e.target.value,
                              })
                            }
                            maxLength={240}
                            className="w-full resize-none rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
                          />
                        </label>
                        <div className="space-y-2">
                          <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
                            Horários em que o card aparece
                          </span>
                          {SALGATERIA_CONTACT_DAY_OPTIONS.map((day) => {
                            const windows = Array.isArray(settings.salgateriaContactWindows)
                              ? settings.salgateriaContactWindows
                              : []
                            const win = windows.find((w) => w.dayOfWeek === day.value)
                            const enabled = Boolean(win)
                            return (
                              <div
                                key={day.value}
                                className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-white p-2 dark:border-gray-700 dark:bg-gray-950"
                              >
                                <label className="flex min-w-[7rem] items-center gap-2 text-sm">
                                  <input
                                    type="checkbox"
                                    checked={enabled}
                                    onChange={(e) => {
                                      const next = windows.filter((w) => w.dayOfWeek !== day.value)
                                      if (e.target.checked) {
                                        next.push({
                                          dayOfWeek: day.value,
                                          startTime: day.value === 'SATURDAY' ? '12:00' : '00:00',
                                          endTime: '23:59',
                                        })
                                      }
                                      setSettings({ ...settings, salgateriaContactWindows: next })
                                    }}
                                    className="h-4 w-4 rounded border-gray-300 text-blue-600"
                                  />
                                  {day.label}
                                </label>
                                {enabled && win ? (
                                  <>
                                    <input
                                      type="time"
                                      value={win.startTime}
                                      onChange={(e) => {
                                        const next = windows.map((w) =>
                                          w.dayOfWeek === day.value
                                            ? { ...w, startTime: e.target.value }
                                            : w
                                        )
                                        setSettings({ ...settings, salgateriaContactWindows: next })
                                      }}
                                      className="rounded-lg border border-gray-200 px-2 py-1 text-sm dark:border-gray-700 dark:bg-gray-900"
                                    />
                                    <span className="text-xs text-gray-500">até</span>
                                    <input
                                      type="time"
                                      value={win.endTime}
                                      onChange={(e) => {
                                        const next = windows.map((w) =>
                                          w.dayOfWeek === day.value
                                            ? { ...w, endTime: e.target.value }
                                            : w
                                        )
                                        setSettings({ ...settings, salgateriaContactWindows: next })
                                      }}
                                      className="rounded-lg border border-gray-200 px-2 py-1 text-sm dark:border-gray-700 dark:bg-gray-900"
                                    />
                                  </>
                                ) : null}
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm space-y-5">
                <h3 className="font-semibold text-lg flex items-center gap-2">
                  <ShoppingCart className="h-5 w-5 text-orange-500" /> Opções para o cliente final
                </h3>
                <div className="space-y-3">
                  {([
                    {
                      key: 'menuShowScheduleOption',
                      checked: settings.menuShowScheduleOption !== false,
                      title: 'Mostrar agendamento no checkout',
                      desc: 'Permite o cliente escolher entre receber o quanto antes ou agendar.',
                    },
                    {
                      key: 'menuShowStoreAddress',
                      checked: settings.menuShowStoreAddress === true,
                      title: 'Exibir endereço da loja',
                      desc: 'Mostra o endereço físico no topo do cardápio quando cadastrado.',
                    },
                    {
                      key: 'menuHideZeroPrices',
                      checked: settings.menuHideZeroPrices !== false,
                      title: 'Ocultar preço R$ 0,00 no cardápio',
                      desc: 'Recomendado para pizzarias: o valor aparece só ao escolher o tamanho, sem confundir o cliente.',
                    },
                    {
                      key: 'menuShowProductImages',
                      checked: settings.menuShowProductImages !== false,
                      title: 'Exibir fotos dos produtos',
                      desc: 'Desligue para o cardápio em lista só texto, sem espaço vazio onde não há foto.',
                    },
                    {
                      key: 'menuHeaderShowStoreName',
                      checked: settings.menuHeaderShowStoreName !== false,
                      title: 'Exibir nome da loja no cabeçalho',
                      desc: 'Útil quando a logo não traz o nome da marca.',
                    },
                  ] as const).map((option) => (
                    <label key={option.key} className="flex cursor-pointer items-start gap-3 rounded-2xl border border-gray-100 bg-gray-50 p-4 transition hover:border-blue-200 dark:border-gray-700 dark:bg-gray-900">
                      <input
                        type="checkbox"
                        checked={option.checked}
                        onChange={(e) => setSettings({ ...settings, [option.key]: e.target.checked })}
                        className="mt-1 h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>
                        <span className="block font-bold text-gray-900 dark:text-white">{option.title}</span>
                        <span className="text-sm text-gray-500 dark:text-gray-400">{option.desc}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm">
                <MenuWelcomePopupSettingsEditor
                  value={parseMenuWelcomePopupSettings(settings.menuWelcomePopupSettings)}
                  onChange={(menuWelcomePopupSettings) =>
                    setSettings({ ...settings, menuWelcomePopupSettings })
                  }
                />
              </div>

              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                <p className="font-bold">Sugestão para planos premium</p>
                <p className="mt-1 leading-relaxed">
                  Próximos poderes interessantes: domínio próprio, layouts por segmento, selo da marca no rodapé, fontes personalizadas e ordem visual das seções do cardápio.
                </p>
              </div>
            </TabsContent>

            <TabsContent value="imagens" className="space-y-6">
              <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm space-y-6">
                <div className="space-y-4">
                  <Label className="text-lg font-semibold">Logo da Loja</Label>
                  <div className="relative group h-32 w-32 rounded-2xl overflow-hidden bg-gray-100 dark:bg-gray-700 border-2 border-dashed border-gray-300 dark:border-gray-600">
                    {settings.logo ? (
                      <>
                        <Image src={settings.logo} alt="Logo da loja" fill className="object-cover" />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 z-10">
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              void handleRemoveStoreLogo()
                            }}
                          >
                            Remover
                          </Button>
                        </div>
                      </>
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center text-gray-400 pointer-events-none p-2">
                        <ImageIcon className="h-8 w-8 mb-1" />
                        <span className="text-[10px] text-center">Logo principal da loja</span>
                      </div>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleStoreLogoUpload}
                      className="absolute inset-0 opacity-0 cursor-pointer z-20 w-full h-full"
                      title="Selecionar nova logo"
                    />
                  </div>
                  <p className="text-xs text-gray-500">
                    Esta logo aparece no cardápio público e também pode ser definida no onboarding.
                  </p>
                </div>

                <div className="space-y-4">
                  <Label className="text-lg font-semibold">Banner do Cabeçalho</Label>

                  {/* Banner para computador */}
                  <div>
                    <p className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-2 flex items-center gap-2">
                      <Monitor className="h-4 w-4" /> Computador
                    </p>
                    <div className="relative group aspect-[4/1] w-full rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-700 border-2 border-dashed border-gray-300 dark:border-gray-600">
                      {settings.menuHeaderBackgroundImage ? (
                        <>
                          <Image src={settings.menuHeaderBackgroundImage} alt="Header desktop" fill className="object-cover" />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 z-10">
                            <Button type="button" variant="destructive" size="sm" onClick={(e) => {
                              e.stopPropagation();
                              setSettings({ ...settings, menuHeaderBackgroundImage: null });
                            }}>Remover</Button>
                          </div>
                        </>
                      ) : (
                        <div className="h-full flex flex-col items-center justify-center text-gray-400 pointer-events-none">
                          <ImageIcon className="h-8 w-8 mb-2" />
                          <span className="text-xs">Tamanho recomendado: 1200×300px</span>
                          <span className="text-[10px] mt-1 text-blue-500 font-medium">Clique para selecionar</span>
                        </div>
                      )}
                      <input 
                        type="file" 
                        accept="image/*" 
                        onChange={handleHeaderBackgroundUpload} 
                        className="absolute inset-0 opacity-0 cursor-pointer z-20 w-full h-full" 
                        title="Selecionar banner computador"
                      />
                    </div>
                  </div>

                  {/* Banner para celular */}
                  <div>
                    <p className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-2 flex items-center gap-2">
                      <Smartphone className="h-4 w-4" /> Celular (opcional)
                    </p>
                    <div className="relative group aspect-[15/8] w-full max-w-xs rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-700 border-2 border-dashed border-gray-300 dark:border-gray-600">
                      {settings.menuHeaderBackgroundImageMobile ? (
                        <>
                          <Image src={settings.menuHeaderBackgroundImageMobile} alt="Header celular" fill className="object-cover" />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 z-10">
                            <Button type="button" variant="destructive" size="sm" onClick={(e) => {
                              e.stopPropagation();
                              setSettings({ ...settings, menuHeaderBackgroundImageMobile: null });
                            }}>Remover</Button>
                          </div>
                        </>
                      ) : (
                        <div className="h-full flex flex-col items-center justify-center text-gray-400 pointer-events-none p-2">
                          <ImageIcon className="h-6 w-6 mb-1" />
                          <span className="text-[10px] text-center">Tamanho recomendado: 750×400px</span>
                          <span className="text-[9px] mt-0.5 text-blue-500 font-medium">Se não enviar, usa o do computador</span>
                        </div>
                      )}
                      <input 
                        type="file" 
                        accept="image/*" 
                        onChange={handleHeaderBackgroundMobileUpload} 
                        className="absolute inset-0 opacity-0 cursor-pointer z-20 w-full h-full" 
                        title="Selecionar banner celular"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <Label className="text-lg font-semibold">Fundo do Cardápio</Label>
                  <div className="relative group aspect-video w-full rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-700 border-2 border-dashed border-gray-300 dark:border-gray-600">
                    {settings.menuBackgroundImage ? (
                      <>
                        <Image src={settings.menuBackgroundImage} alt="Background" fill className="object-cover" />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 z-10">
                          <Button type="button" variant="destructive" size="sm" onClick={(e) => {
                            e.stopPropagation();
                            setSettings({ ...settings, menuBackgroundImage: null });
                          }}>Remover</Button>
                        </div>
                      </>
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center text-gray-400 pointer-events-none">
                        <ImageIcon className="h-8 w-8 mb-2" />
                        <span className="text-xs">Imagem de fundo (opcional)</span>
                        <span className="text-[10px] mt-1 text-blue-500 font-medium">Clique para selecionar</span>
                      </div>
                    )}
                    <input 
                      type="file" 
                      accept="image/*" 
                      onChange={handleBackgroundUpload} 
                      className="absolute inset-0 opacity-0 cursor-pointer z-20 w-full h-full" 
                      title="Selecionar fundo"
                    />
                  </div>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </div>

        {/* Preview em Tempo Real */}
        <div className="xl:col-span-7">
          <div className="sticky top-24 space-y-4">
            <div className="flex items-center justify-between bg-white dark:bg-gray-800 p-2 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm">
              <div className="flex items-center gap-2 px-3">
                <Eye className="h-4 w-4 text-blue-600" />
                <span className="text-sm font-semibold">Pré-visualização</span>
              </div>
              <div className="flex bg-gray-100 dark:bg-gray-700 rounded-lg p-1">
                <button
                  onClick={() => setPreviewMode('mobile')}
                  className={`p-2 rounded-md transition-all ${previewMode === 'mobile' ? 'bg-white dark:bg-gray-600 shadow-sm text-blue-600' : 'text-gray-500'}`}
                >
                  <Smartphone className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setPreviewMode('desktop')}
                  className={`p-2 rounded-md transition-all ${previewMode === 'desktop' ? 'bg-white dark:bg-gray-600 shadow-sm text-blue-600' : 'text-gray-500'}`}
                >
                  <Monitor className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div
              className={`mx-auto transition-all duration-500 overflow-hidden rounded-[2.5rem] border-[8px] border-gray-900 shadow-2xl ${previewMode === 'mobile' ? 'max-w-[340px] h-[650px]' : 'max-w-full h-[650px]'}`}
              style={{ backgroundColor: previewSurface }}
            >
              {/* Prévia estilo Brendi (layout atual do cardápio público) */}
              <div
                className="relative flex h-full flex-col overflow-y-auto scrollbar-hide"
                style={{
                  backgroundColor: previewSurface,
                  backgroundImage: settings.menuBackgroundImage
                    ? `url(${settings.menuBackgroundImage})`
                    : 'none',
                  backgroundSize: 'cover',
                }}
              >
                {settings.menuBackgroundImage ? (
                  <div className="pointer-events-none absolute inset-0 bg-black/40" />
                ) : null}

                <div className="relative z-10 flex min-h-0 flex-1 flex-col">
                  {/* Hero */}
                  <div
                    className="relative shrink-0"
                    style={{ backgroundColor: isPreviewDark ? '#111827' : '#ffffff' }}
                  >
                    <div
                      className={`relative w-full overflow-hidden ${settings.menuHeaderStyle === 'BOLD' ? 'h-28' : settings.menuHeaderStyle === 'MINIMAL' ? 'h-16' : 'h-24'}`}
                    >
                      {(() => {
                        const headerImg =
                          previewMode === 'mobile' && settings.menuHeaderBackgroundImageMobile
                            ? settings.menuHeaderBackgroundImageMobile
                            : settings.menuHeaderBackgroundImage
                        return headerImg ? (
                          <Image src={headerImg} alt="Header" fill className="object-cover" />
                        ) : (
                          <div
                            className="h-full w-full"
                            style={{ backgroundColor: isPreviewDark ? '#1f2937' : '#e5e7eb' }}
                          />
                        )
                      })()}
                      <div className="absolute inset-0 bg-gradient-to-b from-black/35 to-black/50" />
                    </div>

                    <div className="px-3 pb-2">
                      <div
                        className="-mt-6 rounded-xl border p-3 shadow-sm"
                        style={{
                          backgroundColor: isPreviewDark ? '#1f2937' : '#ffffff',
                          borderColor: previewBorder,
                        }}
                      >
                        <div className="flex items-center gap-2">
                          <div
                            className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg"
                            style={{
                              backgroundColor: settings.buttonColor || '#F97316',
                            }}
                          >
                            {settings.logo ? (
                              <Image src={settings.logo} alt="Logo" fill className="object-cover" />
                            ) : (
                              <Store className="h-5 w-5 text-white" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[10px] font-semibold text-emerald-500">Aberto agora</p>
                            {settings.menuHeaderShowStoreName !== false ? (
                              <p className="truncate text-[12px] font-semibold" style={{ color: previewText }}>
                                {settings.name || 'Minha Loja'}
                              </p>
                            ) : null}
                          </div>
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-40" style={{ color: previewMuted }} />
                        </div>
                        <div
                          className="mt-2 grid grid-cols-2 border-t pt-2 text-center text-[9px]"
                          style={{ borderColor: previewBorder, color: previewMuted }}
                        >
                          <div className="border-r pr-1" style={{ borderColor: previewBorder }}>
                            <p>Entrega</p>
                            <p className="font-semibold" style={{ color: previewText }}>
                              30–45 min
                            </p>
                          </div>
                          <div>
                            <p>Sem pedido</p>
                            <p className="font-semibold" style={{ color: previewText }}>
                              mínimo
                            </p>
                          </div>
                        </div>
                      </div>
                      <p className="py-1.5 text-[11px] font-medium text-[#2563eb]">Fazer login &gt;</p>
                    </div>
                  </div>

                  {/* Lista (coluna central) */}
                  <div
                    className="mx-auto w-full max-w-full flex-1"
                    style={{ backgroundColor: isPreviewDark ? '#030712' : previewSurface }}
                  >
                    <div style={{ backgroundColor: previewContent }}>
                      <h4
                        className="pb-4 pt-6 text-center text-[13px] font-bold"
                        style={{ color: previewText, backgroundColor: previewContent }}
                      >
                        Pizzas
                      </h4>
                      {[
                        { title: 'Grande', lines: ['8 Pedaços', 'Escolha 1 ou 2 sabores'], price: 'R$ 50,00' },
                        { title: 'Produto exemplo', lines: ['Descrição do item'], price: 'R$ 29,90', fixed: true },
                      ].map((item) => (
                        <div
                          key={item.title}
                          className="flex items-center gap-3 border-b px-4 py-4"
                          style={{ borderColor: previewBorder, backgroundColor: previewContent }}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-[12px] font-semibold" style={{ color: previewText }}>
                              {item.title}
                            </p>
                            {item.lines.map((line) => (
                              <p key={line} className="text-[10px]" style={{ color: previewMuted }}>
                                {line}
                              </p>
                            ))}
                            <p className="pt-3 text-[11px] font-semibold" style={{ color: previewText }}>
                              {item.fixed ? (
                                item.price
                              ) : (
                                <>
                                  <span className="font-normal">A partir de </span>
                                  {item.price}
                                </>
                              )}
                            </p>
                          </div>
                          <div
                            className="h-14 w-14 shrink-0 rounded-lg"
                            style={{ backgroundColor: isPreviewDark ? '#374151' : '#f3f3f3' }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Barra inferior mobile */}
                  <div
                    className="mt-auto grid shrink-0 grid-cols-4 gap-1 border-t p-2 text-center text-[9px] font-semibold"
                    style={{
                      borderColor: previewBorder,
                      backgroundColor: isPreviewDark ? 'rgba(17,24,39,0.95)' : 'rgba(255,255,255,0.95)',
                      color: previewMuted,
                    }}
                  >
                    {['Início', 'Cardápio', 'Promos', 'Carrinho'].map((label, i) => (
                      <div
                        key={label}
                        style={{ color: i === 0 ? settings.buttonColor || '#F97316' : previewMuted }}
                      >
                        <ShoppingCart className="mx-auto mb-0.5 h-3.5 w-3.5" />
                        {label}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <p className="text-center text-xs text-gray-400 italic">
              * Esta é uma representação visual aproximada do seu cardápio.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

function SalgateriaCardImageField({
  label,
  image,
  onUpload,
  onRemove,
}: {
  label: string
  image: string | null
  onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void
  onRemove: () => void
}) {
  return (
    <div className="space-y-1">
      <span className="text-sm font-medium text-gray-700 dark:text-gray-200">{label}</span>
      {image ? (
        <div className="relative h-28 w-full overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700">
          <Image src={image} alt={label} fill className="object-cover" />
          <div className="absolute inset-0 bg-black/30" />
          <button
            type="button"
            onClick={onRemove}
            className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-1 text-xs font-medium text-white hover:bg-black/80"
          >
            Remover
          </button>
        </div>
      ) : (
        <label className="flex h-28 w-full cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 text-gray-400 transition hover:border-blue-400 hover:text-blue-500 dark:border-gray-600">
          <ImageIcon className="mb-1 h-7 w-7" />
          <span className="text-xs">Enviar imagem (máx. 5MB)</span>
          <input type="file" accept="image/*" onChange={onUpload} className="hidden" />
        </label>
      )}
    </div>
  )
}
