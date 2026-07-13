'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  UtensilsCrossed,
  QrCode,
  ConciergeBell,
  ChefHat,
  LayoutGrid,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTenantSettings } from '@/hooks/useTenantSettings'
import { StoreFormSwitch } from '@/components/tenant/store-admin/StoreFormSwitch'
import { TenantPanelSettingRow } from '@/components/tenant/tenant-panel/TenantPanelSettingRow'
import { TenantPanelSectionCard } from '@/components/tenant/tenant-panel/TenantPanelSectionCard'
import { PrepStationsManager } from './PrepStationsManager'

// ── Componentes internos ──────────────────────────────────────────────────────

function SalaoSwitchRow({
  id,
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  id: string
  label: string
  description?: string
  checked: boolean
  disabled?: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <TenantPanelSettingRow
      label={label}
      description={description}
      control={
        <StoreFormSwitch
          id={id}
          checked={checked}
          disabled={disabled}
          onChange={onChange}
          aria-label={label}
        />
      }
    />
  )
}

/** Card colapsável para cada seção */
function SectionBlock({
  icon,
  title,
  badge,
  description,
  children,
  defaultOpen = false,
}: {
  icon: React.ReactNode
  title: string
  badge?: string
  description: string
  children: React.ReactNode
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950 overflow-hidden shadow-sm">
      <button
        type="button"
        className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-gray-50 dark:hover:bg-gray-900 transition-colors"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-100 dark:bg-violet-900/30 text-violet-600">
          {icon}
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-gray-900 dark:text-white text-sm">{title}</span>
            {badge ? (
              <span className="rounded-full bg-violet-100 dark:bg-violet-900/40 px-2 py-0.5 text-xs font-semibold text-violet-600 dark:text-violet-400">
                {badge}
              </span>
            ) : null}
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate">{description}</p>
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 text-gray-400 shrink-0" />
        ) : (
          <ChevronDown className="h-4 w-4 text-gray-400 shrink-0" />
        )}
      </button>

      {open ? (
        <div className="border-t border-gray-100 dark:border-gray-800 px-5 py-5 space-y-4">
          {children}
        </div>
      ) : null}
    </div>
  )
}

// ── Componente principal ──────────────────────────────────────────────────────

export function SalaoSettingsClient() {
  const router = useRouter()
  const { settings, setSettings, loading, saving, saveSettings } = useTenantSettings()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!settings) return
    const ok = await saveSettings(settings)
    if (ok) router.refresh()
  }

  if (loading || !settings) {
    return (
      <div className="mx-auto max-w-2xl py-8 text-center text-sm text-gray-500 dark:text-gray-400">
        Carregando…
      </div>
    )
  }

  const presencialAtivo = Boolean(settings.presencialEnabled)
  const cozinhaAtiva = Boolean(settings.presencialEnviarCozinha)
  const barAtivo = Boolean(settings.presencialBarEnabled)
  const garcomAtivo = Boolean(settings.presencialGarcomEnabled)

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-10">

      {/* ── Cabeçalho ── */}
      <div>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white flex items-center gap-2">
          <UtensilsCrossed className="h-5 w-5 text-violet-600" />
          Configurações do salão
        </h2>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          Configure o módulo presencial, QR nas mesas, app garçom e as estações de preparo (cozinha, bar, churrasqueira, etc.).
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">

        {/* ── 1. Módulo presencial (sempre visível) ── */}
        <TenantPanelSectionCard
          title="Módulo presencial"
          description="Liga o modo salão: mesas, comandas, PDV Mesas, Caixa e cardápio QR."
        >
          <SalaoSwitchRow
            id="presencialEnabled"
            label="Ativar atendimento presencial (salão)"
            description="Exibe o menu Salão e a aba Mesas no Gestor de pedidos. Com isso desligado, nenhuma outra configuração abaixo tem efeito."
            checked={presencialAtivo}
            onChange={(v) =>
              setSettings({
                ...settings,
                presencialEnabled: v,
                ...(!v
                  ? {
                      presencialGarcomEnabled: false,
                      presencialQrEnviaCozinhaAutomatico: false,
                      presencialQrEnvioCozinhaPorCategoria: false,
                      presencialQrPermitePersonalizar: false,
                    }
                  : {}),
              })
            }
          />
          {presencialAtivo ? (
            <div className="mt-3 border-t border-gray-100 dark:border-gray-800 pt-3">
              <SalaoSwitchRow
                id="presencialModoBalcao"
                label="Modo balcão (sem mesas numeradas)"
                description="Foco em comandas avulsas sem vínculo de mesa. O cadastro de mesas continua disponível para uso eventual."
                checked={Boolean(settings.presencialModoBalcao)}
                onChange={(v) => setSettings({ ...settings, presencialModoBalcao: v })}
              />
            </div>
          ) : null}
        </TenantPanelSectionCard>

        {/* ── Seções colapsáveis (só aparecem com presencial ativo) ── */}
        {presencialAtivo ? (
          <>
            {/* ── 2. QR na mesa ── */}
            <SectionBlock
              icon={<QrCode className="h-5 w-5" />}
              title="QR na mesa"
              description="Cliente escaneia, monta o pedido e adiciona à comanda da mesa."
            >
              <SalaoSwitchRow
                id="presencialQrExigeMesaAberta"
                label="Exigir mesa aberta pela equipe"
                description="O cliente só pode pedir se o garçom ou PDV já tiver aberto a comanda. Caso contrário, o primeiro pedido QR abre automaticamente."
                checked={Boolean(settings.presencialQrExigeMesaAberta)}
                onChange={(v) => setSettings({ ...settings, presencialQrExigeMesaAberta: v })}
              />
              <SalaoSwitchRow
                id="presencialQrPermitePersonalizar"
                label="Permitir personalização de itens no QR (em desenvolvimento)"
                description="Cliente escolhe variantes e adicionais no QR. Pizza multi-sabor e grupos com preço continuam exclusivos do garçom/PDV."
                checked={Boolean(settings.presencialQrPermitePersonalizar)}
                onChange={(v) => setSettings({ ...settings, presencialQrPermitePersonalizar: v })}
              />
              <div className="border-t border-gray-100 dark:border-gray-800 pt-3 space-y-3">
                <p className="text-sm text-gray-600 dark:text-gray-300 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 px-3 py-2">
                  Pedidos pelo QR ficam em rascunho na comanda. O garçom ou o PDV confirma e envia à cozinha — não vão direto ao KDS.
                </p>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider line-through opacity-60">
                  Envio automático ao KDS após pedido QR (desativado)
                </p>
                <SalaoSwitchRow
                  id="presencialQrEnvioCozinhaPorCategoria"
                  label="Enviar por destino do cardápio (recomendado)"
                  description="Cada item vai à estação definida na categoria/produto: cozinha, bar, churrasqueira, etc."
                  checked={false}
                  disabled
                  onChange={(v) =>
                    setSettings({
                      ...settings,
                      presencialQrEnvioCozinhaPorCategoria: v,
                      ...(v
                        ? { presencialQrEnviaCozinhaAutomatico: false, presencialQrEnviaBarAutomatico: false }
                        : {}),
                    })
                  }
                />
                <SalaoSwitchRow
                  id="presencialQrEnviaCozinhaAutomatico"
                  label="Enviar tudo à cozinha automaticamente"
                  description="Todos os itens do pedido QR vão ao KDS da cozinha imediatamente."
                  checked={false}
                  disabled
                  onChange={(v) =>
                    setSettings({
                      ...settings,
                      presencialQrEnviaCozinhaAutomatico: v,
                      ...(v ? { presencialQrEnvioCozinhaPorCategoria: false } : {}),
                    })
                  }
                />
                <SalaoSwitchRow
                  id="presencialQrEnviaBarAutomatico"
                  label="Enviar tudo ao bar automaticamente"
                  description="Todos os itens com destino copa/bar vão ao KDS do bar imediatamente."
                  checked={false}
                  disabled
                  onChange={(v) =>
                    setSettings({
                      ...settings,
                      presencialQrEnviaBarAutomatico: v,
                      ...(v ? { presencialQrEnvioCozinhaPorCategoria: false } : {}),
                    })
                  }
                />
                {!cozinhaAtiva && !barAtivo ? (
                  <p className="text-xs text-amber-700 dark:text-amber-400">
                    Configure ao menos uma estação de preparo ativa para habilitar o envio automático do QR.
                  </p>
                ) : null}
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-3 flex items-start gap-2">
                <QrCode className="h-4 w-4 shrink-0 mt-0.5" />
                Gere e imprima os QR em{' '}
                <Link href="/presencial/mesas" className="text-violet-600 font-semibold hover:underline">
                  Salão → Mesas
                </Link>
                .
              </p>
            </SectionBlock>

            {/* ── 3. App garçom ── */}
            <SectionBlock
              icon={<ConciergeBell className="h-5 w-5" />}
              title="App garçom"
              badge={garcomAtivo ? 'Ativo' : undefined}
              description="App nativo para o garçom lançar, enviar e acompanhar comandas no salão."
            >
              <SalaoSwitchRow
                id="presencialGarcomEnabled"
                label="Ativar app / painel garçom"
                description="Habilita o app nativo do garçom (iOS/Android) e o cadastro de garçons em Salão → Garçons."
                checked={garcomAtivo}
                onChange={(v) =>
                  setSettings({
                    ...settings,
                    presencialGarcomEnabled: v,
                  })
                }
              />
              {garcomAtivo ? (
                <div className="border-t border-gray-100 dark:border-gray-800 mt-3 pt-3 space-y-3">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Permissões do garçom</p>
                  <SalaoSwitchRow
                    id="presencialGarcomEnviarCozinha"
                    label="Pode enviar à cozinha"
                    description="O botão de envio para a cozinha aparece no app."
                    checked={settings.presencialGarcomEnviarCozinha !== false}
                    disabled={!cozinhaAtiva}
                    onChange={(v) => setSettings({ ...settings, presencialGarcomEnviarCozinha: v })}
                  />
                  <SalaoSwitchRow
                    id="presencialGarcomEnviarBar"
                    label="Pode enviar ao bar / copa"
                    description="O botão de envio para o bar aparece no app."
                    checked={settings.presencialGarcomEnviarBar !== false}
                    disabled={!barAtivo}
                    onChange={(v) => setSettings({ ...settings, presencialGarcomEnviarBar: v })}
                  />
                  <SalaoSwitchRow
                    id="presencialGarcomNotificarPainel"
                    label="Pode avisar o painel"
                    description="Garçom pode criar notificações in-app para o PDV."
                    checked={settings.presencialGarcomNotificarPainel !== false}
                    onChange={(v) => setSettings({ ...settings, presencialGarcomNotificarPainel: v })}
                  />
                  <div className="rounded-lg border border-gray-100 dark:border-gray-800 px-3 py-3 space-y-2">
                    <p className="text-sm font-medium text-gray-900 dark:text-white">
                      Notificações push no app
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Define quem recebe avisos de itens prontos e pedidos QR no celular do garçom.
                    </p>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <label className="flex flex-1 cursor-pointer items-start gap-2 rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-2.5 has-[:checked]:border-violet-500 has-[:checked]:bg-violet-50/50 dark:has-[:checked]:bg-violet-950/20">
                        <input
                          type="radio"
                          name="presencialGarcomPushScope"
                          className="mt-0.5"
                          checked={(settings.presencialGarcomPushScope ?? 'all') === 'all'}
                          onChange={() =>
                            setSettings({ ...settings, presencialGarcomPushScope: 'all' })
                          }
                        />
                        <span>
                          <span className="block text-sm font-medium text-gray-900 dark:text-white">
                            Todos os garçons
                          </span>
                          <span className="block text-xs text-gray-500 dark:text-gray-400">
                            Ideal para salões pequenos ou equipe única.
                          </span>
                        </span>
                      </label>
                      <label className="flex flex-1 cursor-pointer items-start gap-2 rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-2.5 has-[:checked]:border-violet-500 has-[:checked]:bg-violet-50/50 dark:has-[:checked]:bg-violet-950/20">
                        <input
                          type="radio"
                          name="presencialGarcomPushScope"
                          className="mt-0.5"
                          checked={settings.presencialGarcomPushScope === 'mesa_assigned'}
                          onChange={() =>
                            setSettings({ ...settings, presencialGarcomPushScope: 'mesa_assigned' })
                          }
                        />
                        <span>
                          <span className="block text-sm font-medium text-gray-900 dark:text-white">
                            Garçom da mesa
                          </span>
                          <span className="block text-xs text-gray-500 dark:text-gray-400">
                            Cada mesa tem um responsável — configure em Salão → Garçons.
                          </span>
                        </span>
                      </label>
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 flex items-center gap-2 pt-1">
                    <ConciergeBell className="h-3.5 w-3.5 shrink-0" />
                    <Link href="/presencial/garcom" className="text-violet-600 font-semibold hover:underline">
                      Cadastrar garçons e PIN →
                    </Link>
                  </p>
                </div>
              ) : null}
            </SectionBlock>

            {/* ── 4. Estações de preparo ── */}
            <SectionBlock
              icon={<ChefHat className="h-5 w-5" />}
              title="Estações de preparo"
              description="Cozinha, bar, churrasqueira e outros locais. Cada um com KDS próprio e/ou impressora."
              defaultOpen
            >
              <div className="space-y-4">
                {/* Flags globais de produção */}
                <div className="grid grid-cols-1 gap-3">
                  <SalaoSwitchRow
                    id="presencialEnviarCozinha"
                    label="Cozinha habilitada"
                    description="Itens com destino Cozinha (no cardápio) vão ao KDS da cozinha. Use as estações abaixo para configurar o painel e impressora."
                    checked={cozinhaAtiva}
                    onChange={(v) =>
                      setSettings({
                        ...settings,
                        presencialEnviarCozinha: v,
                        kitchenEnabled: v || barAtivo || settings.kitchenEnabled !== false,
                        ...(!v
                          ? {
                              presencialQrEnviaCozinhaAutomatico: false,
                              presencialQrEnvioCozinhaPorCategoria: false,
                            }
                          : {}),
                      })
                    }
                  />
                  <SalaoSwitchRow
                    id="presencialBarEnabled"
                    label="Bar / copa habilitado"
                    description="Itens com destino Bar (no cardápio) vão ao KDS do bar."
                    checked={barAtivo}
                    onChange={(v) =>
                      setSettings({
                        ...settings,
                        presencialBarEnabled: v,
                        kitchenEnabled: cozinhaAtiva || v || settings.kitchenEnabled !== false,
                        ...(!v ? { presencialQrEnviaBarAutomatico: false } : {}),
                      })
                    }
                  />
                  <SalaoSwitchRow
                    id="presencialImprimirComanda"
                    label="Impressão de comanda / conta"
                    description="Exibe botão de imprimir na comanda do garçom e PDV."
                    checked={Boolean(settings.presencialImprimirComanda)}
                    onChange={(v) => setSettings({ ...settings, presencialImprimirComanda: v })}
                  />
                </div>

                <div className="border-t border-gray-100 dark:border-gray-800 pt-4">
                  <p className="text-xs font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wider mb-3">
                    Gerenciar estações
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
                    Cada estação tem painel KDS próprio e pode ter impressora térmica dedicada.
                    No editor de cardápio, defina qual estação recebe cada categoria/produto.
                  </p>
                  <PrepStationsManager />
                </div>
              </div>
            </SectionBlock>

            {/* ── 5. Painel KDS ── */}
            <SectionBlock
              icon={<LayoutGrid className="h-5 w-5" />}
              title="Painel KDS"
              description="Acompanhe pedidos em preparo por estação. Abra em tela cheia em cada local."
            >
              <div className="space-y-2">
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Abra o painel correspondente em cada local e deixe em tela cheia (F11).
                </p>
                <div className="flex flex-wrap gap-2 mt-3">
                  <a
                    href="/kitchen"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-950/30 px-3 py-2 text-sm font-semibold text-violet-600 hover:bg-violet-100 transition-colors"
                  >
                    📺 Painéis de preparo
                  </a>
                  {cozinhaAtiva ? (
                    <a
                      href="/prep/kitchen"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/30 px-3 py-2 text-sm font-semibold text-sky-600 hover:bg-sky-100 transition-colors"
                    >
                      🍳 Cozinha
                    </a>
                  ) : null}
                  {barAtivo ? (
                    <a
                      href="/prep/bar"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/30 px-3 py-2 text-sm font-semibold text-purple-600 hover:bg-purple-100 transition-colors"
                    >
                      🍹 Bar / Copa
                    </a>
                  ) : null}
                </div>
                <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">
                  Cada estação cadastrada acima tem painel próprio em{' '}
                  <span className="font-mono">/prep/slug</span> — ideal para tablet em cada local.
                </p>
              </div>
            </SectionBlock>
          </>
        ) : (
          <p className="text-sm text-gray-500 dark:text-gray-400 rounded-xl border border-dashed border-gray-300 dark:border-gray-600 p-5">
            Com o presencial desligado, o menu Salão some, o QR da mesa deixa de aceitar pedidos e o app garçom não funciona.
          </p>
        )}

        {/* ── Botão salvar ── */}
        <div className="flex justify-end pt-2">
          <Button type="submit" disabled={saving} className="bg-violet-600 hover:bg-violet-700 text-white px-6">
            {saving ? 'Salvando…' : 'Salvar configurações'}
          </Button>
        </div>
      </form>
    </div>
  )
}
