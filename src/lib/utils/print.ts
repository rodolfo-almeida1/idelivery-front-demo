import { toast } from '@/hooks/useToast'

import type { PrintTarget } from '@/lib/print/dispatch-thermal-print'
import {
  browserPrintFontSizePx,
  normalizeThermalPaperWidth,
  type ThermalPaperWidth,
} from '@/lib/print/paper-width'
import { wrapThermalBrowserDocument } from '@/lib/print/thermal-browser-document'
import {
  enqueuePrintAssistantJob,
  isPrintAssistantHandlingJobs,
} from '@/lib/print/print-assistant-client'
import { resolveOrderPrintTargetForEvent } from '@/lib/print/order-print-target'
import { isMobileUserAgent, openRawBT, prefersRawBtClientPrint } from '@/lib/print/rawbt-client'
import { openBluetoothPrinter } from '@/lib/print/mobile-print-apps'
import {
  getProductionPrintTarget,
  type ProductionPrintTarget,
  type TenantPrintPrefsInput,
} from '@/lib/tenant-print-policy'

interface PrintOrderOptions {
  preOpenedWindow?: Window | null
  /** Quando true, não abre diálogo do navegador; prioriza app Android no mobile. */
  silentDirect?: boolean
  /** merchant = caixa; both = caixa + cozinha; kitchen = só cozinha */
  target?: PrintTarget | ProductionPrintTarget
  paperWidth?: ThermalPaperWidth
  printChannel?: 'computer' | 'mobile' | null
  /** App Android efetivo para `printChannel === 'mobile'`. */
  mobileApp?: 'rawbt' | 'bluetooth_printer' | null
  printReason?: 'on_receive' | 'on_production' | 'manual'
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function buildPrintHtml(
  orderNumber: string,
  browserSafePrintData: string,
  paperWidth: ThermalPaperWidth
): string {
  const fontSize = browserPrintFontSizePx(paperWidth)
  const bodyHtml = `<pre style="margin:0;white-space:pre-wrap;word-break:break-word;font-size:${fontSize}px;font-weight:700;line-height:1.45;">${browserSafePrintData}</pre>`
  return wrapThermalBrowserDocument({
    title: `Pedido #${orderNumber}`,
    paperWidth,
    bodyHtml,
  })
}

function sanitizePrintText(printData: string): string {
  return escapeHtml(String(printData).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, ''))
}

function openBrowserPrintWindow(
  orderNumber: string,
  printData: string,
  paperWidth: ThermalPaperWidth,
  existingWindow?: Window | null
): Window | null {
  if (typeof window === 'undefined') return null

  const isHtmlDoc = printData.trimStart().toLowerCase().startsWith('<!doctype')
  const html = isHtmlDoc ? printData : buildPrintHtml(orderNumber, sanitizePrintText(printData), paperWidth)
  const printWindow = existingWindow ?? window.open('', '_blank')

  if (!printWindow) return null

  try {
    printWindow.document.open()
    printWindow.document.write(html)
    printWindow.document.close()
  } catch {
    try {
      printWindow.close()
    } catch {
      /* ignore */
    }
    return null
  }

  const triggerPrint = () => {
    try {
      printWindow.focus()
      printWindow.print()
    } catch (error) {
      console.warn('[print] Falha ao abrir diálogo de impressão:', error)
    }
  }

  let printScheduled = false
  const schedulePrint = () => {
    if (printScheduled) return
    printScheduled = true
    const isWindows = /Windows/i.test(navigator.userAgent)
    window.setTimeout(triggerPrint, isWindows ? 650 : 300)
    if (isWindows) {
      window.setTimeout(triggerPrint, 1600)
    }
  }

  if (printWindow.document.readyState === 'complete') {
    schedulePrint()
  } else {
    printWindow.addEventListener('load', schedulePrint, { once: true })
    window.setTimeout(schedulePrint, 120)
  }

  return printWindow
}

function tryRawBtPrint(
  plainText: string,
  opts?: { silent?: boolean; printChannel?: string | null }
): boolean {
  if (!plainText.trim()) return false
  const opened = openRawBT(plainText)
  if (opened && !opts?.silent) {
    toast({ title: 'Enviado para o RawBT', variant: 'success' })
  }
  return opened
}

function resolveEffectiveMobileApp(printPrefs: TenantPrintPrefsInput): 'rawbt' | 'bluetooth_printer' {
  const devices = (printPrefs.printDevices ?? []) as unknown
  if (!Array.isArray(devices)) return 'rawbt'

  const mobile = devices.find((d) => d && typeof d === 'object' && (d as any).role === 'mobile') as
    | Record<string, unknown>
    | undefined

  const v = (mobile?.mobileApp ?? 'auto') as string
  if (v === 'bluetooth_printer') return 'bluetooth_printer'
  return 'rawbt'
}

function tryMobileAppPrint(
  plainText: string,
  app: 'rawbt' | 'bluetooth_printer',
  opts?: { silent?: boolean }
): boolean {
  if (!plainText.trim()) return false
  const opened = app === 'bluetooth_printer' ? openBluetoothPrinter(plainText) : openRawBT(plainText)
  if (opened && !opts?.silent) {
    toast({
      title: app === 'bluetooth_printer' ? 'Enviado para o Bluetooth Printer' : 'Enviado para o RawBT',
      variant: 'success',
    })
  }
  return opened
}

function shouldUseRawBtPath(
  printChannel?: string | null,
  silentDirect?: boolean
): boolean {
  if (prefersRawBtClientPrint(printChannel)) return true
  return Boolean(silentDirect && isMobileUserAgent())
}

/** Impressão automática ao enviar pedido para produção (respeita painel + IPs). */
export async function printOrderForProduction(
  orderId: string,
  orderNumber: string,
  printPrefs: TenantPrintPrefsInput,
  options?: Omit<PrintOrderOptions, 'target'>
) {
  const target =
    resolveOrderPrintTargetForEvent(printPrefs, 'on_production') ??
    getProductionPrintTarget(printPrefs)
  if (!target) return false

  if (await isPrintAssistantHandlingJobs(printPrefs.printAssistantEnabled)) {
    options?.preOpenedWindow?.close()
    return true
  }

  const paperWidth = normalizeThermalPaperWidth(printPrefs.thermalPaperWidth)
  return printOrder(orderId, orderNumber, {
    ...options,
    silentDirect: true,
    target,
    paperWidth,
    printChannel: printPrefs.printChannel ?? 'computer',
    mobileApp: resolveEffectiveMobileApp(printPrefs),
    printReason: 'on_production',
    printAssistantEnabled: printPrefs.printAssistantEnabled,
  })
}

/** Impressão automática ao receber pedido (análise / mesa). */
export async function printOrderOnReceive(
  orderId: string,
  orderNumber: string,
  printPrefs: TenantPrintPrefsInput,
  options?: Omit<PrintOrderOptions, 'target' | 'printReason'>
) {
  const target = resolveOrderPrintTargetForEvent(printPrefs, 'on_receive')
  if (!target) return false

  if (await isPrintAssistantHandlingJobs(printPrefs.printAssistantEnabled)) {
    return true
  }

  const paperWidth = normalizeThermalPaperWidth(printPrefs.thermalPaperWidth)
  return printOrder(orderId, orderNumber, {
    ...options,
    silentDirect: true,
    target,
    paperWidth,
    printChannel: printPrefs.printChannel ?? 'computer',
    mobileApp: resolveEffectiveMobileApp(printPrefs),
    printReason: 'on_receive',
    printAssistantEnabled: printPrefs.printAssistantEnabled,
  })
}

export async function printOrder(
  orderId: string,
  orderNumber: string,
  options?: PrintOrderOptions & { printAssistantEnabled?: boolean | null }
) {
  if (await isPrintAssistantHandlingJobs(options?.printAssistantEnabled)) {
    options?.preOpenedWindow?.close()
    const target = options?.target ?? 'merchant'
    const reason =
      options?.printReason === 'on_receive'
        ? 'new_order'
        : options?.printReason === 'on_production'
          ? 'production'
          : 'manual'
    const { ok } = await enqueuePrintAssistantJob({
      jobType: 'order',
      orderId,
      orderNumber,
      target: target === 'kitchen' ? 'kitchen' : target === 'both' ? 'both' : 'merchant',
      reason,
    })
    if (ok) {
      if (!options?.silentDirect) {
        toast({
          title: 'Pedido na fila do Assistente',
          description: 'Aguardando impressão no PC da loja (Assistente Windows).',
          variant: 'success',
        })
      }
      return true
    }
    if (!options?.silentDirect) {
      toast({
        title: 'Assistente indisponível',
        description: 'Verifique se o Assistente Windows está conectado.',
        variant: 'destructive',
      })
    }
    return false
  }

  const paperWidth = normalizeThermalPaperWidth(options?.paperWidth)
  const useRawBt = shouldUseRawBtPath(options?.printChannel, options?.silentDirect)
  const silent = options?.silentDirect === true

  try {
    const response = await fetch('/api/print/thermal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId,
        target: options?.target ?? 'merchant',
        paperWidth,
        clientChannel: options?.printChannel === 'mobile' ? 'mobile' : 'computer',
        printEvent:
          options?.printReason === 'on_receive'
            ? 'on_receive'
            : options?.printReason === 'on_production'
              ? 'on_production'
              : undefined,
      }),
    })

    if (!response.ok) {
      throw new Error('Erro ao gerar impressão')
    }

    const data = await response.json()
    const browserHtml =
      typeof data.browserHtml === 'string' && data.browserHtml.trim()
        ? data.browserHtml
        : null
    const plainForBluetooth =
      typeof data.printContent === 'string' &&
      !data.printContent.trimStart().toLowerCase().startsWith('<!doctype')
        ? data.printContent
        : ''
    const printData = browserHtml || data.printContent

    if (data.success) {
      options?.preOpenedWindow?.close()
      if (!silent) {
        toast({
          title: data.message || 'Pedido enviado para impressora',
          variant: 'success',
        })
      }
      return true
    }

    if (!printData && !plainForBluetooth.trim()) {
      throw new Error(data?.error || data?.message || 'Sem conteúdo para impressão')
    }

    if (options?.printChannel === 'mobile') {
      options?.preOpenedWindow?.close()
      const app = options.mobileApp ?? 'rawbt'
      if (tryMobileAppPrint(plainForBluetooth, app, { silent })) {
        return true
      }
      if (!silent) {
        toast({
          title: app === 'bluetooth_printer' ? 'Configure o Bluetooth Printer no celular' : 'Configure o RawBT no celular',
          description:
            app === 'bluetooth_printer'
              ? 'Instale o app, associe a impressora Bluetooth e mantenha o canal "Celular" em Impressão (no editor do celular também selecione o app).'
              : 'Instale o app, associe a impressora Bluetooth e mantenha o canal "Celular" em Impressão (no editor do celular também selecione o app).',
          variant: 'destructive',
        })
      }
      return false
    }

    if (useRawBt || data.rawbt === true) {
      // Legado: mantém o comportamento antigo quando RawBT é escolhido automaticamente
      options?.preOpenedWindow?.close()
      if (tryRawBtPrint(plainForBluetooth, { silent, printChannel: options?.printChannel })) {
        return true
      }
      if (!silent) {
        toast({
          title: 'Configure o RawBT no celular',
          description:
            'Instale o app, associe a impressora Bluetooth e mantenha o canal "Celular" em Impressão.',
          variant: 'destructive',
        })
      }
      return false
    }

    if (options?.silentDirect) {
      options?.preOpenedWindow?.close()
      const opened = openBrowserPrintWindow(orderNumber, printData, paperWidth)
      if (opened) {
        if (!silent) {
          toast({
            title: 'Selecione a impressora no diálogo do navegador',
            description: `Confirme papel ${paperWidth}mm na impressora (não A4).`,
          })
        }
        return true
      }
      if (!silent) {
        toast({
          title: 'Não foi possível abrir a impressão',
          description: 'Permita pop-ups ou configure o IP em Configurações → Impressão.',
          variant: 'destructive',
        })
      }
      return false
    }

    if (isMobileUserAgent()) {
      options?.preOpenedWindow?.close()
      if (tryRawBtPrint(plainForBluetooth, { printChannel: options?.printChannel })) {
        return true
      }
      toast({
        title: 'Instale o RawBT para imprimir no celular',
        variant: 'destructive',
      })
      return false
    }

    const printWindow = openBrowserPrintWindow(
      orderNumber,
      printData,
      paperWidth,
      options?.preOpenedWindow
    )
    if (!printWindow) {
      toast({ title: 'Por favor, permita pop-ups para imprimir', variant: 'destructive' })
      return false
    }

    toast({
      title: data?.message || 'Selecione a impressora no diálogo do navegador',
      description: `Use papel ${paperWidth}mm na impressora térmica (evite A4/Retrato).`,
    })
    return true
  } catch (error) {
    options?.preOpenedWindow?.close()
    console.error('Erro ao imprimir pedido:', error)
    if (!silent) {
      toast({ title: 'Erro ao gerar impressão. Tente novamente.', variant: 'destructive' })
    }
    return false
  }
}
