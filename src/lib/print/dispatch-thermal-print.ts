import {
  formatKitchenThermalPrint,
  formatKitchenThermalPreview,
  formatThermalPrint,
  formatThermalPreview,
  sendToThermalPrinter,
  type OrderPrintData,
  type ThermalPrintOptions,
} from '@/lib/printers/thermal-printer'

export type PrintTarget = 'merchant' | 'kitchen' | 'both'

export type ThermalPrinterConfig = {
  enabled: boolean
  ip: string | null | undefined
  paperWidth?: 58 | 80
}

export type DispatchThermalPrintResult = {
  success: boolean
  merchant?: { success: boolean; error?: string }
  kitchen?: { success: boolean; error?: string }
  printContent?: string
  message?: string
  error?: string
}

const defaultOpts = (ip: string, paperWidth: 58 | 80 = 58): ThermalPrintOptions => ({
  printerIP: ip,
  printerPort: 9100,
  paperWidth,
})

async function printToConfiguredPrinter(
  printData: OrderPrintData,
  config: ThermalPrinterConfig,
  variant: 'merchant' | 'kitchen'
): Promise<{ success: boolean; preview: string; error?: string }> {
  const ip = String(config.ip ?? '').trim()
  const paperWidth = config.paperWidth ?? 58
  const opts = defaultOpts(ip, paperWidth)

  const preview =
    variant === 'kitchen'
      ? formatKitchenThermalPreview(printData, opts)
      : formatThermalPreview(printData, opts)

  if (!config.enabled || !ip) {
    return { success: false, preview, error: 'Impressora não configurada' }
  }

  const escPos =
    variant === 'kitchen'
      ? formatKitchenThermalPrint(printData, opts)
      : formatThermalPrint(printData, opts)

  const result = await sendToThermalPrinter(escPos, opts)
  return { success: result.success, preview, error: result.error }
}

export async function dispatchThermalPrint(
  printData: OrderPrintData,
  target: PrintTarget,
  merchant: ThermalPrinterConfig,
  kitchen: ThermalPrinterConfig
): Promise<DispatchThermalPrintResult> {
  const merchantPreview = formatThermalPreview(printData, defaultOpts(merchant.ip || '0.0.0.0'))

  if (target === 'merchant') {
    const m = await printToConfiguredPrinter(printData, merchant, 'merchant')
    if (m.success) {
      return { success: true, merchant: { success: true }, message: 'Pedido enviado para impressão (caixa).' }
    }
    return {
      success: false,
      merchant: { success: false, error: m.error },
      printContent: m.preview || merchantPreview,
      message: m.error || 'Não foi possível imprimir no caixa.',
    }
  }

  if (target === 'kitchen') {
    const k = await printToConfiguredPrinter(printData, kitchen, 'kitchen')
    if (k.success) {
      return { success: true, kitchen: { success: true }, message: 'Pedido enviado para impressão (cozinha).' }
    }
    return {
      success: false,
      kitchen: { success: false, error: k.error },
      printContent: k.preview,
      message: k.error || 'Não foi possível imprimir na cozinha.',
    }
  }

  const [m, k] = await Promise.all([
    printToConfiguredPrinter(printData, merchant, 'merchant'),
    printToConfiguredPrinter(printData, kitchen, 'kitchen'),
  ])

  const anySuccess = m.success || k.success
  const bothSuccess = m.success && k.success

  if (bothSuccess) {
    return {
      success: true,
      merchant: { success: true },
      kitchen: { success: true },
      message: 'Impresso no caixa e na cozinha.',
    }
  }

  if (anySuccess) {
    return {
      success: true,
      merchant: { success: m.success, error: m.error },
      kitchen: { success: k.success, error: k.error },
      message: m.success
        ? 'Caixa OK. Cozinha não respondeu — verifique o IP da impressora da cozinha.'
        : 'Cozinha OK. Caixa não respondeu — verifique o IP da impressora do caixa.',
    }
  }

  return {
    success: false,
    merchant: { success: false, error: m.error },
    kitchen: { success: false, error: k.error },
    printContent: m.preview || merchantPreview,
    message: 'Não foi possível conectar nas impressoras. Use impressão manual.',
  }
}
