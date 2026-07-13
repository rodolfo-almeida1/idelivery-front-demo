'use client'

import { useState } from 'react'
import { LayoutGrid, QrCode } from 'lucide-react'
import { useTenantUrl } from '@/hooks/useTenantUrl'
import { TenantMenuQrLinksModal } from '@/components/tenant/TenantMenuQrLinksModal'
import { cn } from '@/lib/utils'

type Props = {
  collapsed?: boolean
}

export function TenantSidebarMenuActions({ collapsed = false }: Props) {
  const menuUrl = useTenantUrl()
  const [qrModalOpen, setQrModalOpen] = useState(false)

  const openMenu = () => {
    if (!menuUrl) return
    window.open(menuUrl, '_blank', 'noopener,noreferrer')
  }

  if (collapsed) {
    return (
      <>
        <div className="space-y-1 border-b border-gray-200 px-2 py-2 dark:border-gray-800">
          <div className="relative group">
            <button
              type="button"
              onClick={openMenu}
              disabled={!menuUrl}
              title="Acessar cardápio"
              className="flex w-full items-center justify-center rounded-lg border border-gray-200 p-2 text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <div className="pointer-events-none absolute left-full top-1/2 z-50 ml-2 hidden -translate-y-1/2 whitespace-nowrap rounded bg-gray-900 px-2 py-1 text-xs text-white group-hover:block dark:bg-gray-800">
              Acessar cardápio
            </div>
          </div>
          <div className="relative group">
            <button
              type="button"
              onClick={() => setQrModalOpen(true)}
              title="QR Code & Links"
              className="flex w-full items-center justify-center rounded-lg border border-gray-200 p-2 text-gray-700 transition-colors hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
            >
              <QrCode className="h-4 w-4" />
            </button>
            <div className="pointer-events-none absolute left-full top-1/2 z-50 ml-2 hidden -translate-y-1/2 whitespace-nowrap rounded bg-gray-900 px-2 py-1 text-xs text-white group-hover:block dark:bg-gray-800">
              QR Code & Links
            </div>
          </div>
        </div>
        <TenantMenuQrLinksModal open={qrModalOpen} onClose={() => setQrModalOpen(false)} />
      </>
    )
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-2 border-b border-gray-200 px-3 pb-3 dark:border-gray-800">
        <button
          type="button"
          onClick={openMenu}
          disabled={!menuUrl}
          className={cn(
            'flex flex-col items-center justify-center gap-1 rounded-xl border border-gray-200/90 px-1 py-2.5 text-center text-[11px] font-medium leading-tight text-gray-700 shadow-sm transition-all duration-200',
            'hover:border-blue-200 hover:bg-blue-50/60 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50',
            'dark:border-gray-700 dark:text-gray-300 dark:hover:border-blue-800 dark:hover:bg-blue-950/30'
          )}
        >
          <LayoutGrid className="h-4 w-4 shrink-0" />
          <span>Acessar cardápio</span>
        </button>
        <button
          type="button"
          onClick={() => setQrModalOpen(true)}
          className={cn(
            'flex flex-col items-center justify-center gap-1 rounded-xl border border-gray-200/90 px-1 py-2.5 text-center text-[11px] font-medium leading-tight text-gray-700 shadow-sm transition-all duration-200',
            'hover:border-blue-200 hover:bg-blue-50/60 hover:shadow-md dark:border-gray-700 dark:text-gray-300 dark:hover:border-blue-800 dark:hover:bg-blue-950/30'
          )}
        >
          <QrCode className="h-4 w-4 shrink-0" />
          <span>QR Code &amp; Links</span>
        </button>
      </div>
      <TenantMenuQrLinksModal open={qrModalOpen} onClose={() => setQrModalOpen(false)} />
    </>
  )
}
