export type PrintAssistantInstallerArch = 'x64' | 'x86'

/** Detecta Windows 32 vs 64 bits a partir do User-Agent (navegador ou cabeçalho HTTP). */
export function detectWindowsInstallerArch(userAgent: string): PrintAssistantInstallerArch {
  const ua = userAgent.trim()
  if (!/Windows/i.test(ua)) return 'x64'
  if (/Win64|WOW64|x64|AMD64/i.test(ua)) return 'x64'
  return 'x86'
}
