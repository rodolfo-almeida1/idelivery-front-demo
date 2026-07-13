'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  applyPrinterTicketSelect,
  clampCopies,
  COPY_OPTIONS,
  DEVICE_PRINT_TRIGGER_OPTIONS,
  defaultDevicePrintTrigger,
  printerTicketSelectValue,
  type DevicePrintTrigger,
  type PrepStationOption,
  type PrintDevice,
  type PrinterConnection,
} from '@/lib/print/printer-devices'

type Props = {
  open: boolean
  device: PrintDevice | null
  prepStations?: PrepStationOption[]
  onClose: () => void
  onSave: (device: PrintDevice) => void
}

export function PrinterEditDialog({
  open,
  device,
  prepStations = [],
  onClose,
  onSave,
}: Props) {
  const [draft, setDraft] = useState<PrintDevice | null>(device)

  useEffect(() => {
    setDraft(device)
  }, [device, open])

  if (!open || !draft) return null

  const setConnection = (connection: PrinterConnection) =>
    setDraft((d) => (d ? { ...d, connection } : d))

  const activeStations = prepStations.filter((s) => s.isActive !== false)

  const setTicketSelection = (value: string) =>
    setDraft((d) => {
      if (!d) return d
      const patch = applyPrinterTicketSelect(value, prepStations)
      return {
        ...d,
        ...patch,
        name: patch.name && (d.name === 'Nova impressora' || !d.name.trim()) ? patch.name : d.name,
      }
    })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-6 shadow-xl max-h-[90vh] overflow-y-auto">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
          Editar impressora
        </h3>

        <div className="space-y-4">
          <div>
            <Label>Nome</Label>
            <input
              className="mt-1 w-full h-10 px-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </div>

          {draft.role !== 'mobile' && (
            <>
              <div>
                <Label>Tipo de cupom</Label>
                <select
                  className="mt-1 w-full h-10 px-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900"
                  value={printerTicketSelectValue(draft)}
                  onChange={(e) => setTicketSelection(e.target.value)}
                >
                  <option value="merchant">Caixa (pedido completo)</option>
                  <option value="kitchen">Cozinha / produção (todas as estações)</option>
                  {activeStations.map((station) => (
                    <option key={station.slug} value={`station:${station.slug}`}>
                      {station.name} (estação)
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-1">
                  Use uma estação específica (Bar, Churrasqueira…) quando cada local tiver sua
                  impressora. &quot;Cozinha / produção&quot; imprime tudo que não tiver estação
                  dedicada.
                </p>
              </div>

              <div>
                <Label>Impressão automática</Label>
                <select
                  className="mt-1 w-full h-10 px-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900"
                  value={draft.printTrigger ?? defaultDevicePrintTrigger(draft)}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      printTrigger: e.target.value as DevicePrintTrigger,
                    })
                  }
                >
                  {DEVICE_PRINT_TRIGGER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-1">
                  {
                    DEVICE_PRINT_TRIGGER_OPTIONS.find(
                      (o) =>
                        o.value === (draft.printTrigger ?? defaultDevicePrintTrigger(draft))
                    )?.hint
                  }
                </p>
              </div>

              <div>
                <Label>Vias por pedido</Label>
                <select
                  className="mt-1 w-full h-10 px-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900"
                  value={String(draft.copies)}
                  onChange={(e) =>
                    setDraft({ ...draft, copies: Number(e.target.value) || 1 })
                  }
                >
                  {COPY_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'via' : 'vias'}
                      {n === 2 ? ' (ex.: loja + cliente)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.enabled}
                  onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
                />
                Impressora ativa
              </label>

              <div>
                <Label>Conexão</Label>
                <select
                  className="mt-1 w-full h-10 px-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900"
                  value={draft.connection}
                  onChange={(e) => setConnection(e.target.value as PrinterConnection)}
                >
                  <option value="network">Rede (IP porta 9100)</option>
                  <option value="usb">USB (Windows)</option>
                </select>
              </div>
            </>
          )}

          {draft.role === 'mobile' ? (
            <div className="space-y-4">
              <div>
                <Label>App de impressão (Android)</Label>
                <select
                  className="mt-1 w-full h-10 px-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900"
                  value={draft.mobileApp ?? 'auto'}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      mobileApp: e.target.value as PrintDevice['mobileApp'],
                    })
                  }
                >
                  <option value="auto">Automático (RawBT)</option>
                  <option value="rawbt">RawBT</option>
                  <option value="bluetooth_printer">Bluetooth Printer</option>
                </select>
              </div>

              <div>
                <Label>Impressão automática</Label>
                <select
                  className="mt-1 w-full h-10 px-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900"
                  value={draft.printTrigger ?? defaultDevicePrintTrigger(draft)}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      printTrigger: e.target.value as DevicePrintTrigger,
                    })
                  }
                >
                  {DEVICE_PRINT_TRIGGER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-1">
                  No celular, a impressão segue esta regra sem abrir o diálogo do navegador.
                </p>
              </div>
            </div>
          ) : null}

          {draft.connection === 'network' || draft.role === 'mobile' ? (
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <Label>IP</Label>
                <input
                  className="mt-1 w-full h-10 px-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 font-mono text-sm"
                  value={draft.ip ?? ''}
                  onChange={(e) => setDraft({ ...draft, ip: e.target.value })}
                  placeholder="192.168.0.100"
                />
              </div>
              <div>
                <Label>Porta</Label>
                <input
                  type="number"
                  className="mt-1 w-full h-10 px-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900"
                  value={draft.port ?? 9100}
                  onChange={(e) => setDraft({ ...draft, port: Number(e.target.value) || 9100 })}
                />
              </div>
            </div>
          ) : (
            <div>
              <Label>Nome no Windows</Label>
              <input
                className="mt-1 w-full h-10 px-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900"
                value={draft.usbName ?? ''}
                onChange={(e) => setDraft({ ...draft, usbName: e.target.value })}
                placeholder="EPSON TM-T20"
              />
              <p className="text-xs text-gray-500 mt-1">
                Digite o nome exato como aparece em Configurações → Impressoras no Windows (ex.: EPSON
                TM-T20). O Assistente só verifica se essa impressora existe no PC — a configuração é
                feita aqui no painel.
              </p>
            </div>
          )}
        </div>

        <div className="flex gap-2 mt-6 justify-end">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            className="bg-blue-600 hover:bg-blue-700"
            onClick={() => {
              if (!draft.name.trim()) return
              onSave({
                ...draft,
                name: draft.name.trim(),
                copies: clampCopies(draft.copies),
              })
              onClose()
            }}
          >
            Aplicar
          </Button>
        </div>
      </div>
    </div>
  )
}
