'use client'

import { PanelAutoPrintClient } from '@/components/tenant/PanelAutoPrintClient'
import { PanelDocumentTitle } from '@/components/tenant/PanelDocumentTitle'
import { TenantSidebar } from '@/components/tenant/TenantSidebar'
import { useState, useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { useRouter } from 'next/navigation'
import { ImpersonationBanner } from '@/components/admin/ImpersonationBanner'
import { GlobalAnnouncementBanner } from '@/components/tenant/GlobalAnnouncementBanner'
import { FreeTrialStartedWelcomeBanner } from '@/components/tenant/FreeTrialStartedWelcomeBanner'
import { MenuCopyOnboardingPrompt } from '@/components/tenant/MenuCopyOnboardingPrompt'
import { PanelAttentionStreamClient } from '@/components/tenant/PanelAttentionStreamClient'
import { OrderAlertSoundBridge } from '@/components/tenant/OrderAlertSoundBridge'
import { WhatsAppHandoffAttentionBanner } from '@/components/tenant/WhatsAppHandoffAttentionBanner'
import {
  FLOATING_WHATSAPP_INBOX_ENABLED,
  FloatingWhatsAppButton,
} from '@/components/tenant/FloatingWhatsAppButton'
import { TenantPrintPrefsProvider, type TenantPrintPrefsValue } from '@/contexts/TenantPrintPrefsContext'
import { TenantPanelProvider, type TenantPanelAnnouncement } from '@/contexts/TenantPanelContext'
import {
  TenantPlanCapabilitiesProvider,
  type TenantPlanCapabilitiesValue,
} from '@/contexts/TenantPlanCapabilitiesContext'
import { DEFAULT_CLIENT_PLAN_CAPABILITIES } from '@/lib/subscriptions/plan-capabilities'
import { ErrorBoundary } from '@/components/shared/ErrorBoundary'
import {
  canAccessPath,
  defaultLandingPath,
  type TenantScope,
} from '@/lib/auth/tenant-permissions'

// Hook para detectar se é mobile
function useIsMobile() {
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 1024)
    }
    checkMobile()
    window.addEventListener('resize', checkMobile)
    return () => window.removeEventListener('resize', checkMobile)
  }, [])

  return isMobile
}

interface TenantLayoutClientProps {
  children: React.ReactNode
  needsOnboarding: boolean
  announcements?: TenantPanelAnnouncement[]
  tenantSlug?: string | null
  tenantId?: string | null
  tenantLogo?: string | null
  presencialEnabled?: boolean
  presencialGarcomEnabled?: boolean
  kitchenEnabled?: boolean
  tenantScopes?: TenantScope[] | 'all'
  isImpersonating?: boolean
  accessBlocked?: boolean
  accessBlockedReason?: string | null
  tenantName?: string | null
  showFreeTrialStartedWelcome?: boolean
  showMenuCopyPrompt?: boolean
  trialInfo?: {
    isTrialActive: boolean
    daysRemaining: number
    trialEndsAt: string
  } | null
  printPrefs?: TenantPrintPrefsValue
  planCapabilities?: TenantPlanCapabilitiesValue
}

export function TenantLayoutClient({
  children,
  needsOnboarding,
  announcements = [],
  tenantSlug = null,
  tenantId = null,
  tenantLogo = null,
  presencialEnabled = false,
  presencialGarcomEnabled = false,
  kitchenEnabled = false,
  tenantScopes = 'all',
  isImpersonating = false,
  accessBlocked = false,
  accessBlockedReason = null,
  tenantName,
  showFreeTrialStartedWelcome = false,
  showMenuCopyPrompt = false,
  trialInfo = null,
  printPrefs = {
    businessType: null,
    kitchenEnabled: true,
    kitchenMode: 'dashboard',
    printOnKitchen: false,
    printOnConfirm: false,
    printChannel: 'computer',
    printDevices: [],
    printAssistantEnabled: false,
    thermalPrinterEnabled: false,
    thermalPrinterIP: null,
    thermalPaperWidth: 80,
    kitchenThermalPrinterEnabled: false,
    kitchenThermalPrinterIP: null,
  },
  planCapabilities,
}: TenantLayoutClientProps) {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const isMobile = useIsMobile()
  const pathname = usePathname() || ''
  const router = useRouter()
  const isBillingRoute = pathname === '/meu-plano'

  useEffect(() => {
    if (isImpersonating || tenantScopes === 'all') return
    if (!pathname || canAccessPath(pathname, tenantScopes)) return
    router.replace(defaultLandingPath(tenantScopes))
  }, [pathname, tenantScopes, isImpersonating, router])

  useEffect(() => {
    // Carrega estado do localStorage
    const savedState = localStorage.getItem('sidebarCollapsed')
    if (savedState === 'true') {
      setIsSidebarCollapsed(true)
    }
  }, [])

  const handleToggleCollapse = () => {
    const newState = !isSidebarCollapsed
    setIsSidebarCollapsed(newState)
    localStorage.setItem('sidebarCollapsed', String(newState))
  }

  const isStudioImmersive =
    !needsOnboarding && !accessBlocked && pathname.startsWith('/studio')

  if (isStudioImmersive) {
    const studioInner = (
      <TenantPrintPrefsProvider value={printPrefs}>
        <TenantPanelProvider announcements={announcements}>
          <PanelDocumentTitle />
          <PanelAutoPrintClient />
          <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#050506]">
            <ImpersonationBanner isImpersonating={isImpersonating} tenantName={tenantName} />
            {!needsOnboarding && !accessBlocked && tenantId ? (
              <>
                <PanelAttentionStreamClient />
                <OrderAlertSoundBridge />
                <WhatsAppHandoffAttentionBanner />
                {FLOATING_WHATSAPP_INBOX_ENABLED ? <FloatingWhatsAppButton /> : null}
              </>
            ) : null}
            {!needsOnboarding && !accessBlocked && showFreeTrialStartedWelcome ? (
              <div className="shrink-0 border-b border-emerald-800/40 bg-[#0a0a0b] px-4 pt-3">
                <FreeTrialStartedWelcomeBanner show={showFreeTrialStartedWelcome} />
              </div>
            ) : null}
            <div className="min-h-0 min-w-0 flex-1 overflow-auto">{children}</div>
            {!needsOnboarding && !accessBlocked && showMenuCopyPrompt && !isImpersonating ? (
              <MenuCopyOnboardingPrompt enabled={showMenuCopyPrompt} />
            ) : null}
          </div>
        </TenantPanelProvider>
      </TenantPrintPrefsProvider>
    )
    return (
      <TenantPlanCapabilitiesProvider
        value={planCapabilities ?? DEFAULT_CLIENT_PLAN_CAPABILITIES}
      >
        {studioInner}
      </TenantPlanCapabilitiesProvider>
    )
  }

  const mainInner = (
    <TenantPrintPrefsProvider value={printPrefs}>
    <TenantPanelProvider announcements={announcements}>
    <PanelDocumentTitle />
    <PanelAutoPrintClient />
    <div className="relative min-h-screen bg-gradient-to-br from-slate-50 via-gray-50 to-blue-50/30 dark:from-gray-950 dark:via-gray-950 dark:to-gray-900">
      <ImpersonationBanner isImpersonating={isImpersonating} tenantName={tenantName} />
      {!needsOnboarding && !accessBlocked && (
        <ErrorBoundary
          fallback={
            <div className="fixed left-0 top-16 z-40 w-60 border-r border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
              Erro ao carregar o menu. Recarregue a página.
            </div>
          }
        >
          <TenantSidebar
            isCollapsed={isSidebarCollapsed}
            onToggleCollapse={handleToggleCollapse}
            tenantSlug={tenantSlug}
            presencialEnabled={presencialEnabled}
            presencialGarcomEnabled={presencialGarcomEnabled}
            kitchenEnabled={kitchenEnabled}
            tenantScopes={tenantScopes}
          />
        </ErrorBoundary>
      )}
      {!needsOnboarding && !accessBlocked && showMenuCopyPrompt && !isImpersonating ? (
        <MenuCopyOnboardingPrompt enabled={showMenuCopyPrompt} />
      ) : null}
      <main 
        className={`transition-all duration-300 ${
          needsOnboarding ? '' : 'pt-16 lg:pt-0'
        } ${
          !needsOnboarding ? (isSidebarCollapsed ? 'lg:ml-16' : 'lg:ml-60') : ''
        }`}
        style={isMobile ? {
          padding: '0',
          paddingLeft: '0',
          paddingRight: '0',
          margin: '0',
          width: '100vw',
          maxWidth: '100vw',
        } : {
          padding: needsOnboarding ? '1rem' : '0.5rem',
          paddingLeft: needsOnboarding ? '1rem' : '0.5rem',
          paddingRight: needsOnboarding ? '1rem' : '0.5rem',
        }}
      >
        {!needsOnboarding && !accessBlocked && showFreeTrialStartedWelcome && tenantId ? (
          <div className={`${isMobile ? 'px-2 pt-2' : '-mx-2 px-4 sm:px-6 pt-2'}`}>
            <FreeTrialStartedWelcomeBanner show={showFreeTrialStartedWelcome} />
          </div>
        ) : null}
        <div className="w-full min-h-[50vh] px-4 sm:px-6 pt-2">
          {!needsOnboarding && <GlobalAnnouncementBanner announcements={announcements} />}
          <ErrorBoundary>{children}</ErrorBoundary>
        </div>
      </main>
      {accessBlocked && !isBillingRoute ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/85 p-6 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-blue-900/60 bg-slate-900 p-6 text-center shadow-2xl">
            <h2 className="text-lg font-bold text-slate-100">Período de teste encerrado</h2>
            <p className="mt-2 text-sm text-slate-300">
              Para continuar usando o sistema, escolha um plano e finalize o pagamento.
            </p>
            {accessBlockedReason ? (
              <p className="mt-2 text-xs text-slate-400">{accessBlockedReason}</p>
            ) : null}
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => router.push('/meu-plano')}
                className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Escolher plano e pagar
              </button>
              <button
                type="button"
                onClick={() => router.push('/meu-plano')}
                className="rounded-lg border border-slate-600 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-100 hover:bg-slate-700"
              >
                Ver detalhes do plano
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {!needsOnboarding && !accessBlocked && tenantId ? (
        <>
          <PanelAttentionStreamClient />
          <OrderAlertSoundBridge />
          <WhatsAppHandoffAttentionBanner />
          {FLOATING_WHATSAPP_INBOX_ENABLED ? <FloatingWhatsAppButton /> : null}
        </>
      ) : null}
    </div>
    </TenantPanelProvider>
    </TenantPrintPrefsProvider>
  )

  return (
    <TenantPlanCapabilitiesProvider value={planCapabilities ?? DEFAULT_CLIENT_PLAN_CAPABILITIES}>
      {mainInner}
    </TenantPlanCapabilitiesProvider>
  )
}

