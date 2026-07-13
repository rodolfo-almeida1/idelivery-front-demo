'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Computer,
  Download,
  ExternalLink,
  Loader2,
  Printer,
  RefreshCw,
  Settings2,
  Smartphone,
  Plus,
  Trash2,
  Search,
  BookOpen,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  enqueuePrintAssistantJob,
  isPrintAssistantHandlingJobs,
} from '@/lib/print/print-assistant-client'
import { Label } from '@/components/ui/label'
import { useTenantSettings } from '@/hooks/useTenantSettings'
import { toast } from '@/hooks/useToast'
import {
  clampCopies,
  defaultComputerPrinter,
  defaultMobilePrinter,
  deviceTicketTarget,
  devicesForPersistence,
  isMergedPrepStationDeviceId,
  mergePrepStationPrinters,
  newPrintDeviceId,
  DEVICE_PRINT_TRIGGER_OPTIONS,
  defaultDevicePrintTrigger,
  printerTicketLabel,
  printersFromTenant,
  syncLegacyPrinterFields,
  type PrepStationOption,
  type PrepStationPrinterRow,
  type PrintChannel,
  type PrintDevice,
} from '@/lib/print/printer-devices'
import { RAWBT_PLAY_STORE_URL } from '@/lib/print/rawbt'
import { BLUETOOTH_PRINTER_PLAY_STORE_URL } from '@/lib/print/mobile-print-apps'
import {
  discoverLocalPrinters,
  type DiscoveredPrinter,
} from '@/lib/printers/discover-local-printer'
import type { TenantSettings } from '@/types/tenant-settings'
import { ReceiptPreview } from './ReceiptPreview'
import { PrinterEditDialog } from './PrinterEditDialog'
import { PrintAssistantDownloadLink } from './PrintAssistantDownloadLink'
import { PrintAssistantInstallTutorialModal } from './PrintAssistantInstallTutorialModal'

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
}) {
  return (
    <label className="flex items-center justify-between gap-4 cursor-pointer py-2">
      <span className="text-sm text-gray-800 dark:text-gray-200">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-7 w-12 shrink-0 rounded-full transition-colors ${
          checked ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'
        }`}
      >
        <span
          className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition translate-y-0.5 ${
            checked ? 'translate-x-5' : 'translate-x-0.5'
          }`}
        />
      </button>
    </label>
  )
}

export function PrintSettingsBrendi() {
  const { settings, setSettings, loading, saving, saveSettings, reloadSettings } =
    useTenantSettings()
  const [assistantStatus, setAssistantStatus] = useState<{
    online: boolean
    label: string
    loading: boolean
  }>({ online: false, label: 'Desconectado', loading: true })
  const [devices, setDevices] = useState<PrintDevice[]>([])
  const [prepStations, setPrepStations] = useState<PrepStationOption[]>([])
  const [prepStationPrinters, setPrepStationPrinters] = useState<PrepStationPrinterRow[]>([])
  const [editing, setEditing] = useState<PrintDevice | null>(null)
  const [discovering, setDiscovering] = useState(false)
  const [testingId, setTestingId] = useState<string | null>(null)
  const [installTutorialOpen, setInstallTutorialOpen] = useState(false)

  const channel: PrintChannel =
    settings?.printChannel === 'mobile' ? 'mobile' : 'computer'

  const refreshAssistantStatus = useCallback(async () => {
    setAssistantStatus((s) => ({ ...s, loading: true }))
    try {
      const res = await fetch('/api/print-assistant/status', { cache: 'no-store' })
      const data = await res.json()
      if (res.ok) {
        setAssistantStatus({
          online: Boolean(data.online),
          label: data.label || (data.online ? 'Conectado' : 'Desconectado'),
          loading: false,
        })
      } else {
        setAssistantStatus({ online: false, label: 'Desconectado', loading: false })
      }
    } catch {
      setAssistantStatus({ online: false, label: 'Desconectado', loading: false })
    }
  }, [])

  useEffect(() => {
    void fetch('/api/presencial/prep-stations', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : []))
      .then(
        (
          rows: Array<
            PrepStationOption & {
              printerEnabled?: boolean
              printerIp?: string | null
              printerPort?: number | null
            }
          >
        ) => {
          if (!Array.isArray(rows)) {
            setPrepStations([])
            setPrepStationPrinters([])
            return
          }
          setPrepStations(
            rows.map((s) => ({
              slug: s.slug,
              name: s.name,
              isActive: s.isActive !== false,
            }))
          )
          setPrepStationPrinters(
            rows.map((s) => ({
              slug: s.slug,
              name: s.name,
              printerEnabled: Boolean(s.printerEnabled),
              printerIp: s.printerIp,
              printerPort: s.printerPort,
            }))
          )
        }
      )
      .catch(() => {
        setPrepStations([])
        setPrepStationPrinters([])
      })
  }, [])

  useEffect(() => {
    if (!settings) return
    setDevices(printersFromTenant(settings))
  }, [settings])

  useEffect(() => {
    void refreshAssistantStatus()
    const t = setInterval(() => void refreshAssistantStatus(), 12_000)
    return () => clearInterval(t)
  }, [refreshAssistantStatus, settings?.printAssistantEnabled])

  const computerPrinters = useMemo(() => {
    const merged = mergePrepStationPrinters(devices, prepStationPrinters)
    return merged.filter((d) => d.role !== 'mobile')
  }, [devices, prepStationPrinters])
  const mobilePrinter = useMemo(
    () => devices.find((d) => d.role === 'mobile') ?? defaultMobilePrinter(),
    [devices]
  )

  const addComputerPrinter = () => {
    const next = [...devices, defaultComputerPrinter('merchant', 'Nova impressora')]
    setDevices(next)
    setEditing(next[next.length - 1])
  }

  const removeComputerPrinter = (id: string) => {
    setDevices(devices.filter((d) => d.id !== id))
  }

  const normalizeDeviceList = (list: PrintDevice[]) =>
    devicesForPersistence(list.map((d) => ({ ...d, copies: clampCopies(d.copies) })))

  const persist = async (patch: Partial<TenantSettings>, deviceList?: PrintDevice[]) => {
    if (!settings) return false
    const list = normalizeDeviceList(deviceList ?? devices)
    const legacy = syncLegacyPrinterFields(list)
    return saveSettings({
      ...settings,
      ...patch,
      ...legacy,
      printDevices: list,
    })
  }

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!settings) return
    const list =
      channel === 'mobile'
        ? [...devices.filter((d) => d.role !== 'mobile'), mobilePrinter]
        : devices.filter((d) => d.role !== 'mobile')
    const ok = await persist(
      {
        printChannel: channel,
        printAssistantEnabled: settings.printAssistantEnabled === true,
        printOnConfirm: settings.printOnConfirm === true,
        printOnKitchen: settings.printOnKitchen === true,
        kitchenMode: settings.kitchenMode ?? 'dashboard',
      },
      list
    )
    if (ok) {
      setDevices(list)
      void reloadSettings()
    }
  }

  const runTest = async (device: PrintDevice) => {
    setTestingId(device.id)
    try {
      if (await isPrintAssistantHandlingJobs(settings?.printAssistantEnabled)) {
        const { ok } = await enqueuePrintAssistantJob({
          jobType: 'device_test',
          deviceId: device.id,
          ticketTarget: deviceTicketTarget(device),
        })
        if (ok) {
          toast({
            title: 'Teste enviado ao Assistente',
            description: 'Deve imprimir em instantes no PC da loja.',
            variant: 'success',
          })
        } else {
          toast({
            title: 'Assistente indisponível',
            description: 'Abra o Assistente Windows e confira se está Conectado.',
            variant: 'destructive',
          })
        }
        return
      }

      const ip =
        device.connection === 'network' ? device.ip?.trim() : ''
      if (!ip) {
        toast({
          title: 'Configure o IP',
          description:
            device.connection === 'usb'
              ? 'Para USB, use o Assistente Windows conectado ou informe o nome exato da impressora.'
              : 'Informe o IP da impressora ou use Buscar na rede.',
          variant: 'destructive',
        })
        return
      }
      const variant = deviceTicketTarget(device) === 'kitchen' ? 'kitchen' : 'merchant'
      const res = await fetch('/api/print/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ printerIP: ip, variant, copies: device.copies ?? 1 }),
      })
      const data = await res.json()
      if (data.success) {
        toast({
          title: 'Teste enviado',
          description:
            'Se nada sair, o servidor não alcança a impressora na LAN — use o Assistente Windows.',
        })
      } else {
        toast({
          title: 'Falha no teste',
          description: [data.error, data.hint].filter(Boolean).join(' '),
          variant: 'destructive',
        })
      }
    } catch {
      toast({ title: 'Erro ao testar', variant: 'destructive' })
    } finally {
      setTestingId(null)
    }
  }

  const discoverNetworkOnPanel = async () => {
    setDiscovering(true)
    try {
      const list = await discoverLocalPrinters({ timeoutMs: 600 })
      const thermal = list.filter((p) => p.ports.includes(9100))
      const picks = thermal.length ? thermal : list
      if (!picks.length) {
        toast({
          title: 'Nenhuma impressora detectada aqui',
          description:
            'No Assistente Windows, use “Buscar impressoras (rede + USB)” para varredura completa na porta 9100.',
          variant: 'destructive',
        })
        return
      }

      const withoutIp = computerPrinters.filter(
        (d) => d.connection === 'network' && !String(d.ip || '').trim()
      )
      if (withoutIp.length) {
        const best = picks[0]
        setDevices(
          devices.map((d) =>
            withoutIp.some((w) => w.id === d.id)
              ? { ...d, ip: best.ip, connection: 'network' as const, port: 9100 }
              : d
          )
        )
        toast({
          title: 'IP sugerido',
          description: `${best.ip} — revise a lista e clique em Salvar configurações.`,
        })
      } else {
        toast({
          title: `${picks.length} dispositivo(s) na rede`,
          description: picks.map((p) => p.ip).join(', '),
        })
      }
    } finally {
      setDiscovering(false)
    }
  }

  const discoverForDevice = async (device: PrintDevice) => {
    setDiscovering(true)
    try {
      const list = await discoverLocalPrinters()
      if (!list.length) {
        toast({
          title: 'Nenhuma impressora na rede',
          description: 'Use o IP manual ou instale o Assistente no PC da loja.',
          variant: 'destructive',
        })
        return
      }
      const best: DiscoveredPrinter = list.find((p) => p.ports.includes(9100)) ?? list[0]
      const next = devices.map((d) =>
        d.id === device.id ? { ...d, ip: best.ip, connection: 'network' as const } : d
      )
      setDevices(next)
      toast({ title: 'IP encontrado', description: best.ip })
    } finally {
      setDiscovering(false)
    }
  }

  if (loading || !settings) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-2xl border p-8 text-center text-gray-500">
        Carregando...
      </div>
    )
  }

  const assistantActive = settings.printAssistantEnabled === true
  const showPrinterHint = channel === 'computer' && (!assistantActive || !assistantStatus.online)

  return (
    <form onSubmit={handleSaveAll} className="space-y-0">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="inline-flex rounded-full border-2 border-blue-600 p-1 bg-gray-100 dark:border-blue-500 dark:bg-gray-800">
          <button
            type="button"
            onClick={() => setSettings({ ...settings, printChannel: 'computer' })}
            className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold transition ${
              channel === 'computer'
                ? 'bg-white text-gray-900 shadow-sm border border-gray-200 dark:bg-gray-700 dark:text-gray-100 dark:border-gray-600 dark:shadow-none'
                : 'bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-700'
            }`}
          >
            <Computer className="w-4 h-4" />
            Imprimir pelo Computador
          </button>
          <button
            type="button"
            onClick={() => {
              const list = devices.some((d) => d.role === 'mobile')
                ? devices
                : [...devices, defaultMobilePrinter()]
              setDevices(list)
              setSettings({ ...settings, printChannel: 'mobile' })
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold transition ${
              channel === 'mobile'
                ? 'bg-white text-gray-900 shadow-sm border border-gray-200 dark:bg-gray-700 dark:text-gray-100 dark:border-gray-600 dark:shadow-none'
                : 'bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-700'
            }`}
          >
            <Smartphone className="w-4 h-4" />
            Imprimir pelo Celular/Tablet
          </button>
        </div>
        <Button
          type="submit"
          disabled={saving}
          className="bg-blue-600 hover:bg-blue-700 text-white font-semibold shrink-0"
        >
          {saving ? 'Salvando...' : 'Salvar configurações'}
        </Button>
      </div>

      {channel === 'computer' && (
        <>
          <section className="border-b border-gray-200 dark:border-gray-700 pb-8 mb-8">
            <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
              <div className="flex-1">
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                    Assistente iDelivery
                  </h2>
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                      assistantStatus.online
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-blue-100 text-blue-800'
                    }`}
                  >
                    {assistantStatus.loading ? '...' : assistantStatus.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => void refreshAssistantStatus()}
                    className="p-1 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700"
                    title="Atualizar status"
                  >
                    <RefreshCw className="w-4 h-4 text-gray-500" />
                  </button>
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400 max-w-xl">
                  Instale <strong>uma vez</strong> no computador da loja. Todas as impressoras (caixa,
                  cozinha, bar, churrasqueira…) são configuradas <strong>só aqui no painel</strong>.
                  O assistente verifica localmente se cada impressora responde; o badge{' '}
                  <strong>Conectado/Desconectado</strong> indica se o programa está falando com este
                  painel (heartbeat na nuvem).
                </p>
                <div className="flex flex-wrap gap-2 mt-4">
                  <PrintAssistantDownloadLink />
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 rounded-lg border-2 border-blue-600 text-blue-700 dark:text-blue-300 text-sm font-semibold px-4 py-2.5 hover:bg-blue-50 dark:hover:bg-blue-950/30"
                    onClick={() =>
                      toast({
                        title: 'Abrir assistente',
                        description:
                          'Após instalar, abra pelo menu Iniciar ou pelo ícone na bandeja do Windows (perto do relógio).',
                      })
                    }
                  >
                    <ExternalLink className="w-4 h-4" />
                    Abrir Assistente
                  </button>
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white text-gray-800 text-sm font-semibold px-4 py-2.5 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
                    onClick={() => setInstallTutorialOpen(true)}
                  >
                    <BookOpen className="w-4 h-4" />
                    Tutorial de instalação
                  </button>
                </div>
              </div>
              <div className="w-full lg:w-80 space-y-1 border border-gray-100 dark:border-gray-700 rounded-xl p-4 bg-gray-50/80 dark:bg-gray-900/40">
                <Toggle
                  label="Ativar uso do Assistente para impressão"
                  checked={settings.printAssistantEnabled === true}
                  onChange={(v) => setSettings({ ...settings, printAssistantEnabled: v })}
                />
                <Toggle
                  label="Padrão: imprimir ao receber (sem regra por impressora)"
                  checked={settings.printOnConfirm === true}
                  onChange={(v) => setSettings({ ...settings, printOnConfirm: v })}
                />
                <Toggle
                  label="Padrão: imprimir na produção (sem regra por impressora)"
                  checked={settings.printOnKitchen === true}
                  onChange={(v) => setSettings({ ...settings, printOnKitchen: v })}
                />
                <p className="text-xs text-gray-500 dark:text-gray-400 pt-1">
                  Cada impressora pode definir o próprio momento em &quot;Impressão
                  automática&quot;. Os padrões acima só valem se a lista de impressoras estiver
                  vazia.
                </p>
                <Toggle
                  label="Aceitar pedidos automaticamente"
                  checked={settings.autoConfirmOrders === true}
                  onChange={(v) => setSettings({ ...settings, autoConfirmOrders: v })}
                />
              </div>
            </div>
          </section>

          <section className="border-b border-gray-200 dark:border-gray-700 pb-8 mb-8">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-1">
              Lista de impressoras
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
              Adicione quantas impressoras precisar. Cada uma pode ter tipo de cupom e quantidade de
              vias (ex.: 2 vias no caixa — uma para a loja e outra para o cliente).
            </p>

            {showPrinterHint && (
              <div className="rounded-lg border border-sky-200 bg-sky-50 dark:border-sky-800 dark:bg-sky-950/40 px-4 py-3 text-sm text-sky-900 dark:text-sky-100 mb-4">
                Cadastre as impressoras abaixo (IP ou nome USB), ative o Assistente e instale-o no PC
                da loja. O assistente só exibe o status — toda configuração fica neste painel.
              </div>
            )}

            <div className="flex flex-wrap gap-2 mb-4">
              <Button
                type="button"
                variant="outline"
                className="gap-2"
                disabled={discovering}
                onClick={() => void discoverNetworkOnPanel()}
              >
                {discovering ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                Buscar na rede (este navegador)
              </Button>
              <p className="text-xs text-gray-500 dark:text-gray-400 self-center max-w-md">
                Varredura completa (porta 9100 + USB): use o botão no Assistente Windows instalado
                no PC da loja.
              </p>
            </div>

            <div className="space-y-3">
              {computerPrinters.length === 0 && (
                <p className="text-sm text-gray-500 dark:text-gray-400 rounded-lg border border-dashed border-gray-300 dark:border-gray-600 px-4 py-6 text-center">
                  Nenhuma impressora cadastrada. Adicione caixa, cozinha e estações (bar,
                  churrasqueira…) aqui no painel.
                </p>
              )}
              {computerPrinters.map((device) => (
                  <div
                    key={device.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 px-4 py-4"
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-gray-900 dark:text-white">{device.name}</p>
                        {!device.enabled && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-600">
                            Inativa
                          </span>
                        )}
                        <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-200">
                          {printerTicketLabel(device, prepStations)}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950 text-violet-800 dark:text-violet-200">
                          {
                            DEVICE_PRINT_TRIGGER_OPTIONS.find(
                              (o) =>
                                o.value ===
                                (device.printTrigger ?? defaultDevicePrintTrigger(device))
                            )?.label ?? 'Automático'
                          }
                        </span>
                        {(device.copies ?? 1) > 1 && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-800">
                            {device.copies} vias
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                        {device.connection === 'usb'
                          ? device.usbName
                            ? `USB · ${device.usbName}`
                            : 'USB — informe o nome exato no Windows'
                          : device.ip
                            ? `${device.ip}:${device.port ?? 9100}`
                            : 'Selecione...'}
                      </p>
                    </div>
                    <div className="flex gap-2 shrink-0 flex-wrap">
                      <Button
                        type="button"
                        variant="outline"
                        className="gap-1.5"
                        onClick={() => setEditing(device)}
                      >
                        <Settings2 className="w-4 h-4" />
                        Editar
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="gap-1.5 border-blue-300 text-blue-700"
                        disabled={testingId === device.id || discovering}
                        onClick={() => void runTest(device)}
                      >
                        {testingId === device.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Printer className="w-4 h-4" />
                        )}
                        Testar
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="gap-1.5 text-gray-600"
                        onClick={() => removeComputerPrinter(device.id)}
                        title="Remover impressora"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
              ))}
            </div>
            <Button
              type="button"
              variant="outline"
              className="mt-4 gap-2 border-dashed"
              onClick={addComputerPrinter}
            >
              <Plus className="w-4 h-4" />
              Adicionar impressora
            </Button>
          </section>
        </>
      )}

      {channel === 'mobile' && (
        <>
          <section className="border-b border-gray-200 dark:border-gray-700 pb-8 mb-8">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-1">
              Apps Android de impressão (térmica Bluetooth)
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 max-w-2xl mb-4">
              Instale um dos apps abaixo no celular/tablet Android e configure a impressora. O painel
              envia o cupom diretamente ao app ao confirmar pedidos — evitando falhas do preview do
              navegador.
            </p>
            <div className="flex flex-col sm:flex-row gap-2 flex-wrap">
              <a
                href={RAWBT_PLAY_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2.5"
              >
                <Download className="w-4 h-4" />
                Baixar RawBT na Play Store
              </a>
              <a
                href={BLUETOOTH_PRINTER_PLAY_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-900 border border-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 dark:text-gray-100 dark:border-gray-600 text-sm font-semibold px-4 py-2.5"
              >
                <Download className="w-4 h-4" />
                Baixar Bluetooth Printer na Play Store
              </a>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-3 max-w-xl">
              Após instalar, abra o app escolhido uma vez e configure a impressora. A impressão
              automática envia o cupom direto ao app — sem diálogo do navegador. Defina o momento em
              &quot;Impressão automática&quot; ao editar a impressora do celular (e também selecione o app em
              &quot;App de impressão (Android)&quot;).
            </p>
          </section>

          <section className="border-b border-gray-200 dark:border-gray-700 pb-8 mb-8">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-1">
              Lista de impressoras
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
              Impressora usada pelo navegador ou app no celular/tablet (rede local).
            </p>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 px-4 py-4">
            <div>
              <p className="font-semibold text-gray-900 dark:text-white">{mobilePrinter.name}</p>
              <p className="text-sm text-gray-500">
                {mobilePrinter.ip?.trim() ? mobilePrinter.ip : 'Selecione...'}
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="gap-1.5"
                onClick={() => setEditing(mobilePrinter)}
              >
                <Settings2 className="w-4 h-4" />
                Editar
              </Button>
              <Button
                type="button"
                variant="outline"
                className="gap-1.5 border-blue-300 text-blue-700"
                onClick={() => void runTest(mobilePrinter)}
              >
                <Printer className="w-4 h-4" />
                Testar
              </Button>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            className="mt-2 text-sm"
            disabled={discovering}
            onClick={() => void discoverForDevice(mobilePrinter)}
          >
            Buscar impressora na rede deste dispositivo
          </Button>
          </section>
        </>
      )}

      <section>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-1">
          Configuração da notinha
        </h2>
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
          Defina suas preferências para as notas impressas dos pedidos.
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <ReceiptPreview settings={settings} storeName={settings.name} />

          <div className="space-y-6">
            <Toggle
              label="Mostrar CNPJ da loja"
              checked={settings.receiptShowCnpj === true}
              onChange={(v) => setSettings({ ...settings, receiptShowCnpj: v })}
            />
            <Toggle
              label="Mostrar categoria dos produtos"
              checked={settings.receiptShowCategory === true}
              onChange={(v) => setSettings({ ...settings, receiptShowCategory: v })}
            />
            <Toggle
              label="Mostrar descrição dos produtos"
              checked={settings.receiptShowDescription === true}
              onChange={(v) => setSettings({ ...settings, receiptShowDescription: v })}
            />

            <div>
              <p className="text-sm font-medium text-gray-800 dark:text-gray-200 mb-2">
                Como você prefere mostrar os produtos do tipo pizza?
              </p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['full_name', 'Nome completo'],
                    ['fraction', 'Por fração'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setSettings({ ...settings, receiptPizzaDisplayMode: value })}
                    className={`px-4 py-2 rounded-full text-sm font-medium border-2 transition ${
                      (settings.receiptPizzaDisplayMode ?? 'full_name') === value
                        ? 'border-blue-600 text-blue-700 bg-blue-50 dark:bg-blue-950/30'
                        : 'border-gray-200 dark:border-gray-600 text-gray-600'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-sm font-medium text-gray-800 dark:text-gray-200 mb-2">
                Como você prefere mostrar a quantidade de adicionais no produto?
              </p>
              <div className="space-y-2">
                {(
                  [
                    ['group_keep', 'Agrupar produtos e manter quantidade de adicionais'],
                    ['group_multiply', 'Agrupar produtos e multiplicar adicionais'],
                    ['separate_lines', 'Exibir cada produto separadamente'],
                  ] as const
                ).map(([value, label]) => (
                  <label
                    key={value}
                    className="flex items-start gap-3 cursor-pointer text-sm text-gray-700 dark:text-gray-300"
                  >
                    <input
                      type="radio"
                      name="addonMode"
                      checked={(settings.receiptAddonQuantityMode ?? 'group_keep') === value}
                      onChange={() =>
                        setSettings({ ...settings, receiptAddonQuantityMode: value })
                      }
                      className="mt-1"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <Label className="text-sm">Largura da bobina</Label>
              <select
                className="mt-1 w-full h-10 px-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900"
                value={String(settings.thermalPaperWidth ?? 80)}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    thermalPaperWidth: Number(e.target.value) === 58 ? 58 : 80,
                  })
                }
              >
                <option value="80">80 mm</option>
                <option value="58">58 mm</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      <PrinterEditDialog
        open={Boolean(editing)}
        device={editing}
        prepStations={prepStations}
        onClose={() => setEditing(null)}
        onSave={(d) => {
          const fromSalao = isMergedPrepStationDeviceId(d.id)
          const saved = fromSalao ? { ...d, id: newPrintDeviceId() } : d
          const next = fromSalao
            ? [...devices, saved]
            : devices.some((x) => x.id === saved.id)
              ? devices.map((x) => (x.id === saved.id ? saved : x))
              : [...devices, saved]
          setDevices(next)
          if (d.role === 'mobile') {
            setSettings({ ...settings, printChannel: 'mobile' })
          }
        }}
      />

      <PrintAssistantInstallTutorialModal
        open={installTutorialOpen}
        onClose={() => setInstallTutorialOpen(false)}
      />
    </form>
  )
}
