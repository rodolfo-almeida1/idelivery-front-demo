'use client'

import { useMemo } from 'react'
import { Download } from 'lucide-react'
import { detectWindowsInstallerArch } from '@/lib/print/detect-windows-installer-arch'
import {
  PRINT_ASSISTANT_INSTALLER_VERSION,
  PRINT_ASSISTANT_SMART_DOWNLOAD_HREF,
  printAssistantInstallerFilename,
} from '@/lib/print/print-assistant-installer'

type Props = {
  className?: string
  compact?: boolean
}

export function PrintAssistantDownloadLink({ className, compact }: Props) {
  const archLabel = useMemo(() => {
    if (typeof navigator === 'undefined') return null
    const arch = detectWindowsInstallerArch(navigator.userAgent)
    return arch === 'x86' ? '32 bits' : '64 bits'
  }, [])

  return (
    <a
      href={PRINT_ASSISTANT_SMART_DOWNLOAD_HREF}
      className={
        className ??
        'inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2.5'
      }
    >
      <Download className="w-4 h-4" />
      {compact ? 'Baixar' : `Baixar v${PRINT_ASSISTANT_INSTALLER_VERSION}`}
      {archLabel ? (
        <span className="text-[11px] font-normal opacity-90">({archLabel})</span>
      ) : null}
      <span className="sr-only">
        Arquivo {printAssistantInstallerFilename(archLabel === '32 bits' ? 'x86' : 'x64')}
      </span>
    </a>
  )
}
