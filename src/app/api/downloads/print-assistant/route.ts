import { NextResponse } from 'next/server'
import { detectWindowsInstallerArch } from '@/lib/print/detect-windows-installer-arch'
import { printAssistantInstallerHref } from '@/lib/print/print-assistant-installer'

export const dynamic = 'force-dynamic'

/**
 * Baixar assistente — escolhe x64 ou x86 (32 bits) pelo User-Agent.
 * Redirect relativo (Location sem host) para não vazar `localhost:3003` atrás do Nginx.
 */
export async function GET(request: Request) {
  const ua = request.headers.get('user-agent') ?? ''
  const arch = detectWindowsInstallerArch(ua)
  return new NextResponse(null, {
    status: 302,
    headers: {
      Location: printAssistantInstallerHref(arch),
      'Cache-Control': 'no-store',
    },
  })
}
