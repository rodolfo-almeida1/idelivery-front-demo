'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef } from 'react'
import type { Config, DriveStep, Driver } from 'driver.js'
import { PANEL_TOUR_OPEN_SECTION, resolvePanelTourNavElement } from '@/lib/tenant/panel-tour'
import '@/styles/panel-tour-driver.css'

function openNavSection(label: string) {
  window.dispatchEvent(new CustomEvent(PANEL_TOUR_OPEN_SECTION, { detail: { label }, bubbles: true }))
}

function openMobileNavDrawer() {
  window.dispatchEvent(new CustomEvent('idelivery-panel-tour-open-mobile-drawer', { bubbles: true }))
}

function el(anchor: string): Element {
  const found = resolvePanelTourNavElement(anchor)
  if (found) return found
  return document.body
}

function refreshAfterNav(driver: Driver) {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      try {
        driver.refresh()
      } catch {
        /* ignore */
      }
    })
  })
}

function buildSteps(): DriveStep[] {
  const commonPopover = { side: 'right' as const, align: 'start' as const }

  return [
    {
      element: () => el('pdv'),
      popover: {
        title: 'PDV',
        description:
          'Registre vendas no balcão, itens avulsos e finalize com pagamento — o fluxo mais rápido no dia a dia.',
        ...commonPopover,
      },
    },
    {
      element: () => el('dashboard'),
      popover: {
        title: 'Dashboard',
        description: 'Visão geral da loja: pedidos recentes, métricas e atalhos para o que importa agora.',
        ...commonPopover,
      },
    },
    {
      element: () => el('products'),
      onHighlightStarted: (_e, _s, { driver }) => {
        openNavSection('Cardápio')
        refreshAfterNav(driver)
      },
      popover: {
        title: 'Produtos',
        description: 'Cadastre preços, fotos e disponibilidade. É aqui que o cardápio público se alimenta.',
        ...commonPopover,
      },
    },
    {
      element: () => el('categories'),
      onHighlightStarted: (_e, _s, { driver }) => {
        openNavSection('Cardápio')
        refreshAfterNav(driver)
      },
      popover: {
        title: 'Categorias',
        description: 'Organize o cardápio em seções (ex.: burgers, bebidas) para o cliente achar tudo fácil.',
        ...commonPopover,
      },
    },
    {
      element: () => el('payments'),
      onHighlightStarted: (_e, _s, { driver }) => {
        openNavSection('Financeiro')
        refreshAfterNav(driver)
      },
      popover: {
        title: 'Pagamentos',
        description: 'Acompanhe recebíveis, PIX e movimentação financeira da operação.',
        ...commonPopover,
      },
    },
    {
      element: () => el('orders'),
      onHighlightStarted: (_e, _s, { driver }) => {
        openNavSection('Relatórios')
        refreshAfterNav(driver)
      },
      popover: {
        title: 'Histórico de pedidos',
        description: 'Consulte pedidos passados com filtros por status, data e forma de pagamento.',
        ...commonPopover,
      },
    },
  ]
}

type Props = {
  enabled: boolean
  startDelayMs: number
  onRequestExpandSidebar: () => void
}

export function FirstLoginPanelTour({ enabled, startDelayMs, onRequestExpandSidebar }: Props) {
  const pathname = usePathname() || ''
  const router = useRouter()
  const driverRef = useRef<Driver | null>(null)
  const dismissedRef = useRef(false)
  const startedRef = useRef(false)
  const skipPersistOnDestroyRef = useRef(false)

  const dismissPersisted = useCallback(async () => {
    if (dismissedRef.current) return
    dismissedRef.current = true
    try {
      await fetch('/api/tenant/panel-tour/dismiss', { method: 'POST' })
      router.refresh()
    } catch {
      /* mantém dismissed local para não reabrir nesta sessão */
    }
  }, [router])

  useEffect(() => {
    if (!enabled || startedRef.current) return
    if (pathname.startsWith('/studio')) return

    let cancelled = false
    let bootTimer: ReturnType<typeof setTimeout> | null = null

    const run = async () => {
      await new Promise((r) => setTimeout(r, startDelayMs))
      if (cancelled || startedRef.current) return
      if (pathname.startsWith('/studio')) return
      if (typeof window === 'undefined') return

      if (window.innerWidth < 1024) {
        openMobileNavDrawer()
        await new Promise((r) => setTimeout(r, 350))
      } else {
        onRequestExpandSidebar()
        try {
          localStorage.setItem('sidebarCollapsed', 'false')
        } catch {
          /* ignore */
        }
        await new Promise((r) => setTimeout(r, 200))
      }

      if (cancelled || startedRef.current) return

      const { driver } = await import('driver.js')
      startedRef.current = true

      const steps = buildSteps()

      const config: Config = {
        showProgress: true,
        progressText: '{{current}} de {{total}}',
        nextBtnText: 'Próximo',
        prevBtnText: 'Voltar',
        doneBtnText: 'Concluir',
        showButtons: ['next', 'previous', 'close'],
        allowClose: true,
        overlayOpacity: 0.78,
        overlayColor: '#020617',
        smoothScroll: true,
        stageRadius: 12,
        stagePadding: 6,
        popoverClass: 'idelivery-panel-tour-popover',
        animate: true,
        allowKeyboardControl: true,
        overlayClickBehavior: 'close',
        steps,
        onCloseClick: (_el, _st, { driver: d }) => {
          d.destroy()
        },
        onDestroyed: () => {
          driverRef.current = null
          if (!skipPersistOnDestroyRef.current) {
            void dismissPersisted()
          }
          skipPersistOnDestroyRef.current = false
        },
      }

      const d = driver(config)
      driverRef.current = d
      d.drive()
    }

    bootTimer = setTimeout(() => {
      void run()
    }, 0)

    return () => {
      cancelled = true
      if (bootTimer) clearTimeout(bootTimer)
      skipPersistOnDestroyRef.current = true
      try {
        driverRef.current?.destroy()
      } catch {
        /* */
      }
      driverRef.current = null
      startedRef.current = false
    }
  }, [enabled, startDelayMs, pathname, dismissPersisted, onRequestExpandSidebar])

  return null
}
