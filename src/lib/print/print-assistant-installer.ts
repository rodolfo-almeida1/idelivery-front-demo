import type { PrintAssistantInstallerArch } from '@/lib/print/detect-windows-installer-arch'

/** Versão e URLs dos instaladores Windows (manter em sync com apps/print-assistant/package.json). */
export const PRINT_ASSISTANT_INSTALLER_VERSION = '1.3.2'

export function printAssistantInstallerFilename(
  arch: PrintAssistantInstallerArch = 'x64'
): string {
  const suffix = arch === 'x86' ? 'x86' : 'x64'
  return `iDelivery-Assistente-Setup-${PRINT_ASSISTANT_INSTALLER_VERSION}-${suffix}.exe`
}

export function printAssistantInstallerHref(arch: PrintAssistantInstallerArch = 'x64'): string {
  return `/downloads/${printAssistantInstallerFilename(arch)}`
}

/** Redireciona para x64 ou x86 conforme o sistema do visitante. */
export const PRINT_ASSISTANT_SMART_DOWNLOAD_HREF = '/api/downloads/print-assistant'

/** Compatibilidade: link direto x64 (instalador antigo sem sufixo). */
export const PRINT_ASSISTANT_INSTALLER_HREF = printAssistantInstallerHref('x64')

export const PRINT_ASSISTANT_INSTALLER_FILENAME = printAssistantInstallerFilename('x64')
