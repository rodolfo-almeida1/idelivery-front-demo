/** Helpers para acionar apps Android de impressão térmica no mobile. */

export type MobilePrintApp = 'auto' | 'rawbt' | 'bluetooth_printer'

const BLUETOOTH_PRINTER_PACKAGE = 'com.iyaltamizh.bluetoothprint'
const BLUETOOTH_PRINTER_ACTIVITY = `${BLUETOOTH_PRINTER_PACKAGE}.Print`

export const BLUETOOTH_PRINTER_PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.iyaltamizh.bluetoothprint&hl=pt_BR'

function openIntentUrl(intentUrl: string): boolean {
  if (typeof window === 'undefined') return false
  try {
    window.location.href = intentUrl
    return true
  } catch {
    return false
  }
}

/** Simple Bluetooth Printer (com.iyaltamizh.bluetoothprint) - dispara a tela de impressão com o conteúdo. */
export function openBluetoothPrinter(content: string): boolean {
  const text = String(content || '').trim()
  if (!text) return false

  // Intent URL com extra string: S.content=<texto>
  // Exemplo (formato Android):
  // intent://print#Intent;component=pkg/Activity;S.content=<...>;end
  const encoded = encodeURIComponent(text)
  const intentUrl = `intent://print#Intent;component=${BLUETOOTH_PRINTER_PACKAGE}/${BLUETOOTH_PRINTER_ACTIVITY};S.content=${encoded};end;`
  return openIntentUrl(intentUrl)
}

