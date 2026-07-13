'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  MESA_QR_PLAY_SOUND_EVENT,
  PANEL_ATTENTION_MESA_EVENT,
  SALAO_CHANGED_EVENT,
  type PanelAttentionMesaEventDetail,
} from '@/lib/tenant/panel-attention-events'
import { SalaoQrOrderBanner } from '@/components/salao/SalaoQrOrderBanner'
import type { MesaQrAttentionPayload } from '@/lib/presencial/mesa-qr-attention'
import { humanMesaQrAttentionMessage } from '@/lib/presencial/mesa-qr-attention'
import Link from 'next/link'
import { Plus, Settings2 } from 'lucide-react'
import { SalaoMesaMap } from '@/components/salao/SalaoMesaMap'
import { SalaoMesaLayoutView } from '@/components/salao/SalaoMesaLayoutView'
import { SalaoAlertsBar } from '@/components/salao/SalaoAlertsBar'
import { NovoBalcaoDialog } from '@/components/salao/NovoBalcaoDialog'
import {
  SalaoComandaModal,
  type SalaoComandaModalTarget,
  type SalaoComandaModalVariant,
} from '@/components/salao/SalaoComandaModal'
import { useSalaoMesas } from '@/hooks/useSalaoMesas'
import type { SalaoBalcaoComanda, SalaoSnapshot } from '@/lib/presencial/types'
import { balcaoComandaDisplayLabel, suggestNextBalcaoLabel } from '@/lib/presencial/balcao-display'
import {
  computeSalaoAlerts,
  filterBalcaoForSearch,
  filterMesasForSearch,
  type SalaoAlert,
} from '@/lib/presencial/salao-alerts'
import { useSalaoComanda } from '@/hooks/useSalaoComanda'
import { toast } from '@/hooks/useToast'
import { Button } from '@/components/ui/button'
import { buildMesaHotkeyMap } from '@/lib/presencial/salao-mesa-hotkeys'

type Props = {
  initialSnapshot: SalaoSnapshot
  tenantSlug?: string
  presencialEnviarCozinha?: boolean
  presencialBarEnabled?: boolean
  presencialImprimirComanda?: boolean
  initialOpenNewBalcao?: boolean
  searchQuery?: string
  /** Gestor PDV na aba Mesas: teclas 1–9 abrem modal Pedidos. */
  mesaHotkeysEnabled?: boolean
}

function isKeyboardTypingTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false
  const tag = target.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  return target.isContentEditable
}

export function PdvSalaoSection({
  initialSnapshot,
  tenantSlug = '',
  presencialEnviarCozinha = false,
  presencialBarEnabled = false,
  presencialImprimirComanda = false,
  initialOpenNewBalcao = false,
  searchQuery = '',
  mesaHotkeysEnabled = false,
}: Props) {
  const { snapshot, reload, setSnapshot } = useSalaoMesas({
    pollMs: 0,
    enabled: true,
    initial: initialSnapshot,
    realtime: true,
  })
  const data = snapshot ?? initialSnapshot
  const { openComandaForMesa } = useSalaoComanda()

  const [viewMode, setViewMode] = useState<'mapa' | 'lista' | 'plano'>('mapa')
  const hasLayoutPlan = data.mesas.some((m) => m.layoutX != null && m.layoutY != null)
  const [modalOpen, setModalOpen] = useState(false)
  const [modalTarget, setModalTarget] = useState<SalaoComandaModalTarget | null>(null)
  const [modalVariant, setModalVariant] = useState<SalaoComandaModalVariant>('pedidos')
  const [mapBusy, setMapBusy] = useState(false)
  const [balcaoDialogOpen, setBalcaoDialogOpen] = useState(false)
  const [zoneFilter, setZoneFilter] = useState<string | null>(null)
  const initialBalcaoTriggered = useRef(false)
  const [qrAttention, setQrAttention] = useState<MesaQrAttentionPayload | null>(null)
  const prevDraftTotalRef = useRef<number | null>(null)
  const lastMesaQrSoundAtRef = useRef(0)

  const suggestedBalcaoLabel = useMemo(
    () => suggestNextBalcaoLabel(data.balcaoComandas.length),
    [data.balcaoComandas.length]
  )

  const alerts = useMemo(() => computeSalaoAlerts(data), [data])

  const draftItemsTotal = useMemo(() => {
    let n = 0
    for (const m of data.mesas) {
      n += m.openComanda?.draftItemsCount ?? 0
    }
    for (const c of data.balcaoComandas) {
      n += c.draftItemsCount ?? 0
    }
    return n
  }, [data])

  useEffect(() => {
    if (prevDraftTotalRef.current !== null && draftItemsTotal > prevDraftTotalRef.current) {
      const recentlyFromPanel = Date.now() - lastMesaQrSoundAtRef.current < 5000
      if (!recentlyFromPanel) {
        window.dispatchEvent(
          new CustomEvent(MESA_QR_PLAY_SOUND_EVENT, {
            detail: { dedupeKey: `mesa-draft-${data.version}-${draftItemsTotal}` },
          })
        )
      }
    }
    prevDraftTotalRef.current = draftItemsTotal
  }, [draftItemsTotal, data.version])

  const displaySnapshot = useMemo((): SalaoSnapshot => {
    const q = searchQuery.trim()
    if (!q) return data
    return {
      ...data,
      mesas: filterMesasForSearch(data.mesas, data, searchQuery),
      balcaoComandas: filterBalcaoForSearch(data.balcaoComandas, data, searchQuery),
    }
  }, [data, searchQuery])

  const mesaHotkeyMap = useMemo(() => buildMesaHotkeyMap(data.mesas), [data.mesas])

  const openMesaScreen = useCallback((
    mesa: (typeof data.mesas)[number],
    screen: 'pedidos' | 'conta'
  ) => {
    if (screen === 'conta' && !mesa.openComanda) {
      toast({
        title: 'Sem comanda aberta',
        description: 'Use Pedido para abrir a mesa e lançar itens.',
        variant: 'destructive',
      })
      return
    }
    setModalVariant(screen)
    setModalTarget({ kind: 'mesa', mesa })
    setModalOpen(true)
  }, [])

  useEffect(() => {
    if (!mesaHotkeysEnabled || modalOpen || balcaoDialogOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (isKeyboardTypingTarget(e.target)) return
      if (e.key < '1' || e.key > '9') return
      const n = parseInt(e.key, 10)
      const mesa = mesaHotkeyMap.get(n)
      if (!mesa) return
      e.preventDefault()
      openMesaScreen(mesa, 'pedidos')
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mesaHotkeysEnabled, modalOpen, balcaoDialogOpen, mesaHotkeyMap, openMesaScreen])

  const openBalcaoScreen = (comanda: SalaoBalcaoComanda, screen: 'pedidos' | 'conta') => {
    setModalVariant(screen)
    setModalTarget({
      kind: 'balcao',
      comandaId: comanda.id,
      label: balcaoComandaDisplayLabel(comanda),
    })
    setModalOpen(true)
  }

  const openMesa = (mesa: (typeof data.mesas)[number]) => openMesaScreen(mesa, 'pedidos')

  const openFromAlert = (alert: SalaoAlert) => {
    if (alert.kind === 'reservation_soon' && alert.mesaId) {
      const mesa = data.mesas.find((m) => m.id === alert.mesaId)
      if (mesa) {
        openMesa(mesa)
        return
      }
    }
    if (alert.mesaId) {
      const mesa = data.mesas.find((m) => m.id === alert.mesaId)
      if (mesa) {
        openMesa(mesa)
        return
      }
    }
    const balcao = data.balcaoComandas.find((c) => c.id === alert.comandaId)
    if (balcao) openBalcaoScreen(balcao, 'pedidos')
  }

  const confirmNewBalcao = async (label: string) => {
    setMapBusy(true)
    try {
      const id = await openComandaForMesa(null, label)
      await reload()
      setBalcaoDialogOpen(false)
      setModalVariant('pedidos')
      setModalTarget({ kind: 'balcao', comandaId: id, label: label.trim() || suggestedBalcaoLabel })
      setModalOpen(true)
      toast({ title: 'Comanda de balcão aberta' })
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao abrir balcão',
        variant: 'destructive',
      })
    } finally {
      setMapBusy(false)
    }
  }

  const handleChanged = useCallback(async () => {
    const next = await fetch('/api/presencial/salao/snapshot', { cache: 'no-store' })
    if (next.ok) {
      const json = (await next.json()) as SalaoSnapshot
      setSnapshot(json)
    }
  }, [setSnapshot])

  const handleMesaQrAttention = useCallback(
    (payload: MesaQrAttentionPayload) => {
      setQrAttention(payload)
      void handleChanged()
      toast({
        title: `QR — ${payload.mesaName}`,
        description: humanMesaQrAttentionMessage(payload),
      })
      lastMesaQrSoundAtRef.current = Date.now()
      window.dispatchEvent(
        new CustomEvent(MESA_QR_PLAY_SOUND_EVENT, {
          detail: { dedupeKey: `mesa-banner-${payload.comandaId}-${payload.itemsText}` },
        })
      )
    },
    [handleChanged]
  )

  useEffect(() => {
    const onSalao = (e: Event) => {
      void handleChanged()
      const detail = (e as CustomEvent<PanelAttentionMesaEventDetail>).detail
      if (detail?.mesaQr) handleMesaQrAttention(detail.mesaQr)
    }
    window.addEventListener(PANEL_ATTENTION_MESA_EVENT, onSalao)
    window.addEventListener(SALAO_CHANGED_EVENT, onSalao)
    return () => {
      window.removeEventListener(PANEL_ATTENTION_MESA_EVENT, onSalao)
      window.removeEventListener(SALAO_CHANGED_EVENT, onSalao)
    }
  }, [handleChanged, handleMesaQrAttention])

  useEffect(() => {
    if (!initialOpenNewBalcao || initialBalcaoTriggered.current) return
    initialBalcaoTriggered.current = true
    setBalcaoDialogOpen(true)
  }, [initialOpenNewBalcao])

  const searchActive = searchQuery.trim().length > 0
  const searchEmpty =
    searchActive &&
    displaySnapshot.mesas.length === 0 &&
    displaySnapshot.balcaoComandas.length === 0

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Atualização em tempo real — mesas, balcão e alertas de operação.
          {mesaHotkeysEnabled && mesaHotkeyMap.size > 0 ? (
            <span className="block text-xs text-blue-600 dark:text-blue-400 mt-0.5">
              Atalho: teclas 1–9 abrem o pedido da mesa (número no nome ou ordem do cadastro).
            </span>
          ) : null}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            className="bg-sky-600 hover:bg-sky-700"
            disabled={mapBusy}
            onClick={() => setBalcaoDialogOpen(true)}
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Nova venda balcão
          </Button>
          <Link
            href="/presencial/mesas"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 px-2 py-1.5"
          >
            <Settings2 className="h-3.5 w-3.5" />
            Mesas
          </Link>
        </div>
      </div>

      {qrAttention ? (
        <SalaoQrOrderBanner
          payload={qrAttention}
          onViewMesa={() => {
            const mesa = data.mesas.find((m) => m.id === qrAttention.mesaId)
            if (mesa) openMesa(mesa)
            setQrAttention(null)
          }}
          onDismiss={() => setQrAttention(null)}
        />
      ) : null}

      <SalaoAlertsBar alerts={alerts} onSelect={openFromAlert} />

      {hasLayoutPlan ? (
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant={viewMode !== 'plano' ? 'default' : 'outline'}
            className={viewMode !== 'plano' ? 'bg-blue-600 hover:bg-blue-700' : ''}
            onClick={() => setViewMode('mapa')}
          >
            Grade
          </Button>
          <Button
            type="button"
            size="sm"
            variant={viewMode === 'plano' ? 'default' : 'outline'}
            className={viewMode === 'plano' ? 'bg-blue-600 hover:bg-blue-700' : ''}
            onClick={() => setViewMode('plano')}
          >
            Plano do salão
          </Button>
        </div>
      ) : null}

      {searchEmpty ? (
        <div className="rounded-2xl border border-dashed border-gray-300 dark:border-gray-600 p-8 text-center text-sm text-gray-500">
          Nenhuma mesa ou comanda encontrada para &quot;{searchQuery.trim()}&quot;.
        </div>
      ) : viewMode === 'plano' && hasLayoutPlan ? (
        <SalaoMesaLayoutView
          snapshot={displaySnapshot}
          mesaHotkeyMap={mesaHotkeyMap}
          selectedMesaId={modalTarget?.kind === 'mesa' ? modalTarget.mesa.id : null}
          onOpenMesaPedidos={(mesa) => openMesaScreen(mesa, 'pedidos')}
          onOpenMesaConta={(mesa) => openMesaScreen(mesa, 'conta')}
          loading={mapBusy}
        />
      ) : (
        <SalaoMesaMap
          snapshot={displaySnapshot}
          mesaHotkeyMap={mesaHotkeyMap}
          viewMode={viewMode === 'plano' ? 'mapa' : viewMode}
          onViewModeChange={(m) => setViewMode(m)}
          onOpenMesaPedidos={(mesa) => openMesaScreen(mesa, 'pedidos')}
          onOpenMesaConta={(mesa) => openMesaScreen(mesa, 'conta')}
          onOpenBalcaoPedidos={(c) => openBalcaoScreen(c, 'pedidos')}
          onOpenBalcaoConta={(c) => openBalcaoScreen(c, 'conta')}
          onOpenNewBalcao={() => setBalcaoDialogOpen(true)}
          showBalcao
          loading={mapBusy}
          zoneFilter={zoneFilter}
          onZoneFilterChange={setZoneFilter}
          extraViewModes={hasLayoutPlan ? [{ id: 'plano', label: 'Plano' }] : undefined}
          activeExtraView={viewMode === 'plano' ? 'plano' : undefined}
          onExtraViewChange={() => setViewMode('plano')}
        />
      )}

      <NovoBalcaoDialog
        open={balcaoDialogOpen}
        onClose={() => setBalcaoDialogOpen(false)}
        defaultLabel={suggestedBalcaoLabel}
        onConfirm={confirmNewBalcao}
        loading={mapBusy}
      />

      <SalaoComandaModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false)
          setModalTarget(null)
        }}
        target={modalTarget}
        variant={modalVariant}
        onSwitchScreen={(screen) => setModalVariant(screen)}
        tenantSlug={tenantSlug}
        salaoSnapshot={data}
        presencialEnviarCozinha={presencialEnviarCozinha}
        presencialBarEnabled={presencialBarEnabled}
        presencialImprimirComanda={presencialImprimirComanda}
        onChanged={() => void handleChanged()}
        onNavigateMesa={(mesaId) => {
          const mesa = data.mesas.find((m) => m.id === mesaId)
          if (mesa) {
            setModalTarget({ kind: 'mesa', mesa })
          }
        }}
      />
    </div>
  )
}
