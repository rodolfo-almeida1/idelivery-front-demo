'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Loader2,
  Receipt,
  Send,
  UtensilsCrossed,
  BellRing,
  XCircle,
} from 'lucide-react'
import { PAYMENT_TILES } from '@/components/cash-register/cash-register-ui'
import { SalaoComandaPartialPaymentPanel } from '@/components/salao/SalaoComandaPartialPaymentPanel'
import { SalaoModal } from '@/components/salao/SalaoModal'
import { useSalaoComanda } from '@/hooks/useSalaoComanda'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { balcaoComandaDisplayLabel } from '@/lib/presencial/balcao-display'
import { formatComandaDisplayRef } from '@/lib/presencial/comanda-display-number'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import { toast } from '@/hooks/useToast'
import { ComandaCloseModal, type ComandaCloseTarget } from '@/components/presencial/ComandaCloseModal'
import {
  getComandaItemsForPrint,
  printComanda,
} from '@/lib/presencial/print-comanda-window'
import { isPrintAssistantHandlingJobs } from '@/lib/print/print-assistant-client'
import { useTenantPrintPrefs } from '@/contexts/TenantPrintPrefsContext'
import type { SalaoMesaWithComanda, SalaoSnapshot } from '@/lib/presencial/types'
import { SalaoComandaOpsPanel } from '@/components/salao/SalaoComandaOpsPanel'
import { SalaoComandaItemsList } from '@/components/salao/SalaoComandaItemsList'
import { SalaoComandaQrPanel } from '@/components/salao/SalaoComandaQrPanel'
import { SalaoCatalogLaunchPanel } from '@/components/salao/SalaoCatalogLaunchPanel'
import {
  SalaoCatalogConfirmBar,
  type SalaoStagedCatalogItem,
} from '@/components/salao/SalaoCatalogConfirmBar'
import {
  SalaoCatalogDraftTray,
  type SalaoDraftLine,
} from '@/components/salao/SalaoCatalogDraftTray'
import { cn } from '@/lib/utils'
import { isComandaEmptyForCancel } from '@/lib/presencial/cancel-empty-comanda'
import { isWaiterNativeSurface, useSalaoSurface } from '@/contexts/SalaoSurfaceContext'

export type SalaoComandaModalTarget =
  | { kind: 'mesa'; mesa: SalaoMesaWithComanda }
  | { kind: 'balcao'; comandaId: string; label: string }

export type SalaoComandaModalVariant = 'full' | 'pedidos' | 'conta'

type Props = {
  open: boolean
  onClose: () => void
  target: SalaoComandaModalTarget | null
  /** `page`: tela cheia no app garçom (sem overlay de modal). */
  presentation?: 'modal' | 'page'
  /** PDV: telas separadas. Garçom/waiter: `full` (padrão). */
  variant?: SalaoComandaModalVariant
  onSwitchScreen?: (screen: 'pedidos' | 'conta') => void
  /** Aba inicial no app garçom (Pedidos vs Conta). */
  initialNativeTab?: 'pedidos' | 'conta'
  presencialEnviarCozinha?: boolean
  presencialBarEnabled?: boolean
  presencialImprimirComanda?: boolean
  tenantSlug?: string
  salaoSnapshot?: SalaoSnapshot | null
  onChanged?: () => void
  onNavigateMesa?: (mesaId: string) => void
}

function paymentMethodLabel(method: string): string {
  return PAYMENT_TILES.find((t) => t.value === method)?.label ?? method
}

export function SalaoComandaModal({
  open,
  onClose,
  target,
  presentation = 'modal',
  variant = 'full',
  onSwitchScreen,
  initialNativeTab = 'pedidos',
  presencialEnviarCozinha = false,
  presencialBarEnabled = false,
  presencialImprimirComanda = false,
  tenantSlug = '',
  salaoSnapshot = null,
  onChanged,
  onNavigateMesa,
}: Props) {
  const surface = useSalaoSurface()
  const native = isWaiterNativeSurface(surface)
  const isPage = presentation === 'page'
  const [nativeTab, setNativeTab] = useState<'pedidos' | 'conta'>('pedidos')
  const uiVariant: SalaoComandaModalVariant =
    isPage
      ? variant === 'full'
        ? 'pedidos'
        : variant
      : native && variant === 'full'
        ? nativeTab
        : variant
  const isPedidos = uiVariant === 'pedidos'
  const isConta = uiVariant === 'conta'
  const isSplit = variant === 'pedidos' || variant === 'conta'
  const printPrefs = useTenantPrintPrefs()
  const {
    comanda,
    loading,
    catalog,
    catalogLoading,
    loadComanda,
    loadCatalog,
    openComandaForMesa,
    addItem,
    updateItemQuantity,
    removeItem,
    sendToKitchen,
    sendToBar,
    sendToPrep,
    requestBill,
    updateBalcaoLabel,
    updateServiceFeePct,
    cancelEmptyComanda,
    clear,
  } = useSalaoComanda()

  const [closeOpen, setCloseOpen] = useState(false)
  const [closeTarget, setCloseTarget] = useState<ComandaCloseTarget | null>(null)
  const [itemBusy, setItemBusy] = useState(false)
  const [kitchenSending, setKitchenSending] = useState(false)
  const [balcaoLabelDraft, setBalcaoLabelDraft] = useState('')
  const [labelSaving, setLabelSaving] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [staged, setStaged] = useState<SalaoStagedCatalogItem | null>(null)
  const [draftLines, setDraftLines] = useState<SalaoDraftLine[]>([])
  const [draftExpanded, setDraftExpanded] = useState(false)
  const [maisOpen, setMaisOpen] = useState(false)

  useEffect(() => {
    if (open) setNativeTab(initialNativeTab)
  }, [open, target, initialNativeTab])

  const title =
    target?.kind === 'mesa'
      ? target.mesa.name
      : target?.kind === 'balcao'
        ? comanda
          ? balcaoComandaDisplayLabel(comanda)
          : target.label
        : 'Comanda'

  const ackQrPending = useCallback(async (comandaId: string) => {
    try {
      await fetch(`/api/presencial/comandas/${comandaId}/ack-qr-pending`, { method: 'POST' })
    } catch {
      /* não bloqueia abertura da comanda */
    }
  }, [])

  const initFromTarget = useCallback(async () => {
    if (!target) return
    if (target.kind === 'balcao') {
      void ackQrPending(target.comandaId)
      await loadComanda(target.comandaId)
      return
    }
    const mesa = target.mesa
    if (mesa.openComanda) {
      void ackQrPending(mesa.openComanda.id)
      await loadComanda(mesa.openComanda.id)
    } else {
      clear()
    }
  }, [target, loadComanda, clear, ackQrPending])

  useEffect(() => {
    if (!open || !target) {
      clear()
      setStaged(null)
      setDraftLines([])
      setDraftExpanded(false)
      setMaisOpen(false)
      return
    }
    void initFromTarget()
    void loadCatalog()
  }, [open, target, initFromTarget, clear, loadCatalog])

  useEffect(() => {
    if (!open) {
      setStaged(null)
      setDraftLines([])
      setDraftExpanded(false)
    }
  }, [open])

  const addToDraft = useCallback((item: SalaoStagedCatalogItem) => {
    setDraftLines((prev) => [
      ...prev,
      {
        ...item,
        lineId: `dl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      },
    ])
    setDraftExpanded(false)
  }, [])

  const confirmDraft = useCallback(async () => {
    if (!comanda || draftLines.length === 0) return
    setItemBusy(true)
    try {
      for (const line of draftLines) {
        await addItem(
          comanda.id,
          line.productId,
          line.quantity,
          line.notes.trim() || null,
          {
            variantIds: line.variantIds,
            extraIds: line.extraIds,
          }
        )
      }
      const count = draftLines.reduce((s, l) => s + l.quantity, 0)
      toast({
        title: count > 1 ? `${count} itens lançados na comanda` : 'Item lançado na comanda',
      })
      setDraftLines([])
      setDraftExpanded(false)
      onChanged?.()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao lançar itens',
        variant: 'destructive',
      })
    } finally {
      setItemBusy(false)
    }
  }, [comanda, draftLines, addItem, onChanged])

  useEffect(() => {
    if (target?.kind === 'balcao' && comanda) {
      setBalcaoLabelDraft(comanda.label?.trim() || target.label)
    }
  }, [target, comanda])

  const saveBalcaoLabel = async () => {
    if (!comanda || target?.kind !== 'balcao') return
    const next = balcaoLabelDraft.trim()
    if (!next || next === (comanda.label?.trim() || target.label)) return
    setLabelSaving(true)
    try {
      await updateBalcaoLabel(comanda.id, next)
      toast({ title: 'Nome da comanda atualizado' })
      onChanged?.()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao renomear',
        variant: 'destructive',
      })
    } finally {
      setLabelSaving(false)
    }
  }

  const handleOpenComanda = async () => {
    if (target?.kind !== 'mesa') return
    try {
      await openComandaForMesa(target.mesa.id)
      toast({ title: 'Comanda aberta!' })
      onChanged?.()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao abrir comanda',
        variant: 'destructive',
      })
    }
  }

  const confirmStaged = useCallback(async () => {
    if (!staged || !comanda) return
    setItemBusy(true)
    try {
      await addItem(
        comanda.id,
        staged.productId,
        staged.quantity,
        staged.notes.trim() || null,
        {
          variantIds: staged.variantIds,
          extraIds: staged.extraIds,
        }
      )
      toast({
        title:
          staged.quantity > 1 ? `${staged.quantity} itens adicionados` : 'Item adicionado',
      })
      onChanged?.()
      setStaged(null)
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao adicionar',
        variant: 'destructive',
      })
    } finally {
      setItemBusy(false)
    }
  }, [staged, comanda, addItem, onChanged])

  useEffect(() => {
    if (!open || native || !staged) return
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      const inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
      if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
        if (inField && (e.target as HTMLElement) !== document.activeElement) return
        if (inField && tag === 'TEXTAREA') return
        e.preventDefault()
        void confirmStaged()
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        setStaged(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, native, staged, confirmStaged])

  const handleAddProduct = async (payload: {
    productId: string
    quantity: number
    notes?: string | null
    variantIds?: string[]
    extraIds?: string[]
  }) => {
    if (!comanda) return
    setItemBusy(true)
    try {
      await addItem(
        comanda.id,
        payload.productId,
        payload.quantity,
        payload.notes,
        {
          variantIds: payload.variantIds,
          extraIds: payload.extraIds,
        }
      )
      toast({
        title:
          payload.quantity > 1
            ? `${payload.quantity} itens adicionados`
            : 'Item adicionado',
      })
      onChanged?.()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao adicionar',
        variant: 'destructive',
      })
    } finally {
      setItemBusy(false)
    }
  }

  const draftKitchenCount =
    comanda?.items.filter(
      (i) =>
        (!i.kitchenStatus || i.kitchenStatus === 'DRAFT') && i.prepDestination === 'KITCHEN'
    ).length ?? 0
  const draftBarCount =
    comanda?.items.filter(
      (i) => (!i.kitchenStatus || i.kitchenStatus === 'DRAFT') && i.prepDestination === 'BAR'
    ).length ?? 0
  const draftPrepCount = draftKitchenCount + draftBarCount
  const canSendPrep =
    draftPrepCount > 0 &&
    ((presencialEnviarCozinha && draftKitchenCount > 0) ||
      (presencialBarEnabled && draftBarCount > 0))

  const handleSendPrep = async () => {
    if (!comanda) return
    setKitchenSending(true)
    try {
      const useSplit =
        presencialEnviarCozinha &&
        presencialBarEnabled &&
        draftKitchenCount > 0 &&
        draftBarCount > 0
      if (useSplit) {
        const data = await sendToPrep(comanda.id)
        const parts = (data.batches ?? []).map((b) =>
          b.station === 'bar'
            ? `Copa #${b.orderNumber} (${b.itemsSent})`
            : `Cozinha #${b.orderNumber} (${b.itemsSent})`
        )
        toast({
          title: 'Enviado à produção',
          description: parts.join(' · ') || `${data.batches?.length ?? 0} rodada(s)`,
        })
      } else if (presencialBarEnabled && draftBarCount > 0 && draftKitchenCount === 0) {
        const data = await sendToBar(comanda.id)
        toast({
          title: `Enviado à copa (#${data.orderNumber})`,
          description: `${data.itemsSent} item(ns) na fila`,
        })
      } else {
        const data = await sendToKitchen(comanda.id)
        toast({
          title: `Enviado à cozinha (#${data.orderNumber})`,
          description: `${data.itemsSent} item(ns) na fila do KDS`,
        })
      }
      if (presencialImprimirComanda) {
        const assistantOn = await isPrintAssistantHandlingJobs(printPrefs.printAssistantEnabled)
        if (!assistantOn) handlePrint('cozinha')
      }
      onChanged?.()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao enviar',
        variant: 'destructive',
      })
    } finally {
      setKitchenSending(false)
    }
  }

  const handleRequestBill = async () => {
    if (!comanda) return
    try {
      await requestBill(comanda.id)
      toast({ title: 'Conta solicitada' })
      onChanged?.()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro',
        variant: 'destructive',
      })
    }
  }

  const handlePrint = async (type: 'conta' | 'cozinha') => {
    if (!comanda || comanda.items.length === 0) {
      toast({ title: 'Nenhum item para imprimir', variant: 'destructive' })
      return
    }
    const printable = getComandaItemsForPrint(comanda.items, type)
    if (printable.length === 0) {
      toast({
        title: type === 'cozinha' ? 'Nada para imprimir na cozinha' : 'Nenhum item',
        description:
          type === 'cozinha'
            ? 'Envie itens à cozinha primeiro ou a rodada já foi impressa.'
            : undefined,
        variant: 'destructive',
      })
      return
    }
    const ok = await printComanda(comanda, type, printPrefs.thermalPaperWidth, {
      printAssistantEnabled: printPrefs.printAssistantEnabled,
    })
    if (!ok) {
      toast({
        title: 'Não foi possível imprimir',
        description: native
          ? 'Tente novamente ou use o diálogo de impressão do sistema.'
          : 'Permita pop-ups neste navegador.',
        variant: 'destructive',
      })
      return
    }
    const assistantOn = await isPrintAssistantHandlingJobs(printPrefs.printAssistantEnabled)
    toast({
      title: assistantOn
        ? type === 'cozinha'
          ? 'Rodada enviada ao Assistente'
          : 'Conta enviada ao Assistente'
        : type === 'cozinha'
          ? 'Impressão da cozinha enviada'
          : 'Impressão da conta enviada',
    })
    if (type === 'cozinha' && !assistantOn) {
      try {
        await fetch(`/api/presencial/comandas/${comanda.id}/mark-kitchen-printed`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            itemIds: printable.map((i) => i.id).filter(Boolean),
          }),
        })
        await loadComanda(comanda.id)
        onChanged?.()
      } catch {
        /* impressão já abriu; falha ao marcar é não crítica */
      }
    }
  }

  const handleFecharConta = () => {
    if (!comanda || comanda.items.length === 0) {
      toast({ title: 'Comanda vazia', variant: 'destructive' })
      return
    }
    setCloseTarget({
      id: comanda.id,
      subtotal: comanda.subtotal,
      discount: comanda.discount,
      serviceFeePct: comanda.serviceFeePct,
      mesa: comanda.mesa ? { name: comanda.mesa.name } : null,
      amountPaid: comanda.amountPaid ?? 0,
      balanceDue: comanda.balanceDue ?? comanda.total,
    })
    setCloseOpen(true)
  }

  const handleCancelarComanda = async () => {
    if (!comanda || !isComandaEmptyForCancel(comanda)) return
    const label =
      target?.kind === 'mesa'
        ? `Cancelar a comanda da ${target.mesa.name} sem consumo e liberar a mesa?`
        : 'Cancelar esta comanda de balcão sem itens?'
    if (!window.confirm(label)) return
    setCancelling(true)
    try {
      await cancelEmptyComanda(comanda.id)
      toast({ title: 'Comanda cancelada', description: 'Mesa liberada.' })
      onChanged?.()
      onClose()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao cancelar',
        variant: 'destructive',
      })
    } finally {
      setCancelling(false)
    }
  }

  const isOpen = comanda?.status === 'OPEN'
  const canCancelEmpty = comanda ? isComandaEmptyForCancel(comanda) : false
  const balanceDue = comanda?.balanceDue ?? comanda?.total ?? 0
  const amountPaid = comanda?.amountPaid ?? 0

  const modalIcon = uiVariant === 'conta' ? CreditCard : UtensilsCrossed
  const modalTitle =
    uiVariant === 'conta'
      ? `Conta — ${title}`
      : uiVariant === 'pedidos'
        ? `Pedidos — ${title}`
        : title

  const nativeTabBar =
    !isPage && native && variant === 'full' && comanda ? (
      <div className="shrink-0 flex rounded-xl border border-gray-200 dark:border-gray-700 p-1 bg-gray-100 dark:bg-gray-800/80 mb-3">
        <button
          type="button"
          className={cn(
            'flex-1 rounded-lg py-2 text-sm font-semibold transition-colors',
            nativeTab === 'pedidos'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-gray-600 dark:text-gray-300'
          )}
          onClick={() => setNativeTab('pedidos')}
        >
          Pedidos
        </button>
        <button
          type="button"
          className={cn(
            'flex-1 rounded-lg py-2 text-sm font-semibold transition-colors',
            nativeTab === 'conta'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-gray-600 dark:text-gray-300'
          )}
          onClick={() => setNativeTab('conta')}
        >
          Conta
        </button>
      </div>
    ) : null

  const comandaItemsPanel = (maxHeightClass = 'max-h-[40vh]') => (
    <>
      <h3 className="font-semibold text-gray-900 dark:text-white mb-3 shrink-0">Comanda</h3>
      {comanda!.items.length === 0 ? (
        <p className="text-sm text-gray-500">
          Nenhum item lançado.
          {canCancelEmpty ? (
            <span className="mt-1 block text-amber-700 dark:text-amber-400">
              Use &quot;Cancelar comanda&quot; abaixo para liberar a mesa sem cobrança.
            </span>
          ) : null}
        </p>
      ) : (
        <div className={cn('overflow-y-auto pr-1 flex-1 min-h-0', maxHeightClass)}>
          <SalaoComandaItemsList
            items={comanda!.items}
            isOpen={Boolean(isOpen && isPedidos)}
            itemBusy={itemBusy}
            onUpdateQty={(itemId, qty) => {
              if (!isPedidos) return
              if (qty < 1) {
                if (!confirm('Remover este item?')) return
                void removeItem(comanda!.id, itemId).then(() => onChanged?.())
                return
              }
              void updateItemQuantity(comanda!.id, itemId, qty).then(() => onChanged?.())
            }}
            onRemove={(itemId) => {
              if (!isPedidos) return
              if (!confirm('Remover este item?')) return
              void removeItem(comanda!.id, itemId).then(() => onChanged?.())
            }}
          />
        </div>
      )}
      <div className="mt-4 pt-3 border-t border-gray-200 dark:border-gray-600 space-y-1 shrink-0">
        <div className="flex justify-between text-sm">
          <span className="text-gray-600 dark:text-gray-400">Subtotal</span>
          <span>{formatCurrency(comanda!.subtotal)}</span>
        </div>
        {comanda!.discount > 0 && (
          <div className="flex justify-between text-sm text-amber-700 dark:text-amber-400">
            <span>Desconto</span>
            <span>-{formatCurrency(comanda!.discount)}</span>
          </div>
        )}
        {isConta ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-gray-600 dark:text-gray-400">Taxa de serviço</span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="sm"
                variant={comanda!.serviceFeePct === 10 ? 'default' : 'outline'}
                className="h-7 px-2 text-xs"
                disabled={!isOpen}
                onClick={() =>
                  void updateServiceFeePct(comanda!.id, 10).then(() => onChanged?.())
                }
              >
                10%
              </Button>
              <Button
                type="button"
                size="sm"
                variant={!comanda!.serviceFeePct ? 'default' : 'outline'}
                className="h-7 px-2 text-xs"
                disabled={!isOpen}
                onClick={() =>
                  void updateServiceFeePct(comanda!.id, null).then(() => onChanged?.())
                }
              >
                Sem
              </Button>
              {(comanda!.serviceFeeAmt ?? 0) > 0 && (
                <span className="text-blue-700 dark:text-blue-300 font-medium tabular-nums">
                  +{formatCurrency(comanda!.serviceFeeAmt ?? 0)}
                </span>
              )}
            </div>
          </div>
        ) : (comanda!.serviceFeeAmt ?? 0) > 0 ? (
          <div className="flex justify-between text-sm">
            <span className="text-gray-600 dark:text-gray-400">Taxa</span>
            <span>+{formatCurrency(comanda!.serviceFeeAmt ?? 0)}</span>
          </div>
        ) : null}
        {amountPaid > 0 && (
          <div className="flex justify-between text-sm text-emerald-700 dark:text-emerald-400">
            <span>Já pago</span>
            <span>-{formatCurrency(amountPaid)}</span>
          </div>
        )}
        <div className="flex justify-between font-bold text-lg text-gray-900 dark:text-white">
          <span>{amountPaid > 0 ? 'Saldo' : 'Total'}</span>
          <span>
            {formatCurrency(balanceDue > 0 && amountPaid > 0 ? balanceDue : comanda!.total)}
          </span>
        </div>
      </div>
    </>
  )

  const pedidosExtras =
    target?.kind === 'mesa' && comanda && isOpen ? (
      <>
        <SalaoComandaOpsPanel
          comanda={comanda}
          salaoSnapshot={salaoSnapshot}
          onChanged={() => onChanged?.()}
          onTransferComplete={(mesaId) => {
            onChanged?.()
            if (onNavigateMesa) onNavigateMesa(mesaId)
          }}
        />
        {tenantSlug ? (
          <SalaoComandaQrPanel
            tenantSlug={tenantSlug}
            mesaId={target.mesa.id}
            mesaName={target.mesa.name}
          />
        ) : null}
      </>
    ) : null

  return (
    <>
      <SalaoModal
        open={open}
        onClose={onClose}
        embedded={isPage}
        hideHeader={isPage}
        size={uiVariant === 'pedidos' ? 'pedidos' : 'default'}
        title={modalTitle}
        subtitle={
          comanda
            ? `${formatComandaDisplayRef({
                displayNumber: comanda.displayNumber,
                mesa: comanda.mesa,
                label: comanda.label,
                fallbackId: comanda.id,
              })} · ${formatCurrency(comanda.total)}${
                amountPaid > 0 ? ` · pago ${formatCurrency(amountPaid)}` : ''
              }${
                balanceDue > 0 && amountPaid > 0 ? ` · saldo ${formatCurrency(balanceDue)}` : ''
              } · ${formatDateTime(comanda.createdAt)}${
                comanda.guestCount ? ` · ${comanda.guestCount} pessoa(s)` : ''
              }`
            : 'Mesa livre — abra uma comanda para lançar'
        }
        icon={modalIcon}
        footer={
          comanda && isOpen ? (
            <div
              className={cn(
                'flex flex-wrap gap-2 justify-end items-center min-w-0 max-w-full',
                native && 'gap-1.5'
              )}
            >
              {isSplit && onSwitchScreen && !isPage ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="mr-auto text-blue-700 dark:text-blue-300"
                  onClick={() =>
                    onSwitchScreen(variant === 'pedidos' ? 'conta' : 'pedidos')
                  }
                >
                  <ArrowLeftRight className="h-4 w-4 mr-1.5" />
                  {variant === 'pedidos' ? 'Ir para conta' : 'Ir para pedidos'}
                </Button>
              ) : null}
              {isPedidos && canSendPrep ? (
                <Button
                  type="button"
                  size="sm"
                  className="bg-orange-600 hover:bg-orange-700"
                  disabled={kitchenSending}
                  onClick={() => void handleSendPrep()}
                >
                  {kitchenSending ? (
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4 mr-1.5" />
                  )}
                  {draftKitchenCount > 0 && draftBarCount > 0
                    ? `Enviar produção (${draftPrepCount})`
                    : draftBarCount > 0
                      ? `Enviar copa (${draftBarCount})`
                      : `Enviar cozinha (${draftKitchenCount})`}
                </Button>
              ) : null}
              {isConta && !canCancelEmpty && !comanda.billRequestedAt && (
                <Button type="button" variant="outline" size="sm" onClick={() => void handleRequestBill()}>
                  <BellRing className="h-4 w-4 mr-1.5" />
                  Pedir conta
                </Button>
              )}
              {isConta && presencialImprimirComanda && !canCancelEmpty && (
                <Button type="button" variant="outline" size="sm" onClick={() => handlePrint('conta')}>
                  <Receipt className="h-4 w-4 mr-1.5" />
                  Imprimir conta
                </Button>
              )}
              {isPedidos && canCancelEmpty ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="border-red-300 text-red-700 hover:bg-red-50 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950/40"
                  disabled={cancelling}
                  onClick={() => void handleCancelarComanda()}
                >
                  {cancelling ? (
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                  ) : (
                    <XCircle className="h-4 w-4 mr-1.5" />
                  )}
                  Cancelar comanda
                </Button>
              ) : isConta && !canCancelEmpty ? (
                <Button
                  type="button"
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700"
                  onClick={handleFecharConta}
                >
                  <CreditCard className="h-4 w-4 mr-1.5" />
                  {balanceDue <= 0.01 ? 'Encerrar mesa' : 'Fechar conta'}
                </Button>
              ) : null}
            </div>
          ) : null
        }
      >
        {loading && !comanda ? (
          <div className="flex items-center justify-center py-16 text-gray-500">
            <Loader2 className="h-8 w-8 animate-spin mr-2" />
            Carregando…
          </div>
        ) : !comanda && target?.kind === 'mesa' ? (
          <div className="text-center py-12 space-y-4">
            <p className="text-gray-600 dark:text-gray-400">Nenhuma comanda aberta nesta mesa.</p>
            <Button
              type="button"
              className="bg-blue-600 hover:bg-blue-700"
              onClick={() => void handleOpenComanda()}
              disabled={loading}
            >
              Abrir comanda
            </Button>
          </div>
        ) : comanda ? (
          <>
            {nativeTabBar}
            {uiVariant === 'pedidos' && isOpen ? (
            <div
              className={cn(
                'flex flex-col flex-1 min-h-0 gap-3 min-w-0',
                native && 'overflow-y-auto overscroll-y-contain'
              )}
            >
              {target?.kind === 'balcao' ? (
                <div className="shrink-0 flex flex-wrap items-end gap-2">
                  <div className="flex-1 min-w-0">
                    <label className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1 block">
                      Nome da comanda
                    </label>
                    <Input
                      value={balcaoLabelDraft}
                      onChange={(e) => setBalcaoLabelDraft(e.target.value.slice(0, 80))}
                      onBlur={() => void saveBalcaoLabel()}
                      disabled={labelSaving}
                    />
                  </div>
                </div>
              ) : null}
              <div
                className={cn(
                  'flex min-h-0 gap-3 min-w-0',
                  native ? 'flex-col flex-1' : 'flex-col flex-1 lg:flex-row lg:gap-4'
                )}
              >
              {!native ? (
                <aside
                  className={cn(
                    'flex flex-col min-h-0 min-w-0 rounded-2xl p-3 sm:p-4',
                    'border border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/40 lg:w-[35%]'
                  )}
                >
                  {comandaItemsPanel('max-h-[min(42vh,320px)] lg:max-h-none')}
                </aside>
              ) : null}
              <main
                className={cn(
                  'flex flex-col min-w-0 min-h-0',
                  native ? 'flex-1 gap-0' : 'flex-1 gap-2'
                )}
              >
                {!native && pedidosExtras ? (
                  <div className="shrink-0 rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700">
                    <button
                      type="button"
                      className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-semibold text-gray-700 dark:text-gray-200 bg-gray-50 dark:bg-gray-800/80 hover:bg-gray-100 dark:hover:bg-gray-800"
                      onClick={() => setMaisOpen((v) => !v)}
                    >
                      <span>Mais — QR, transferir mesa…</span>
                      {maisOpen ? (
                        <ChevronUp className="h-4 w-4 shrink-0" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0" />
                      )}
                    </button>
                    {maisOpen ? (
                      <div className="p-3 space-y-3 border-t border-gray-200 dark:border-gray-700">
                        {pedidosExtras}
                      </div>
                    ) : null}
                  </div>
                ) : null}
                <div
                  className={cn(
                    'flex flex-col rounded-2xl overflow-hidden flex-1 min-h-0',
                    native
                      ? 'border border-gray-700/60 bg-gray-900/30'
                      : 'border border-gray-200 dark:border-gray-700'
                  )}
                >
                  <div className="shrink-0 px-3 pt-3 pb-1">
                    <h3 className="font-semibold text-gray-900 dark:text-white">Lançar item</h3>
                  </div>
                  <div className="flex flex-col flex-1 min-h-0 px-3 pb-2">
                    <SalaoCatalogLaunchPanel
                      catalog={catalog}
                      loading={catalogLoading}
                      disabled={itemBusy}
                      launchMode="staging"
                      stagedProductId={native ? null : staged?.productId ?? null}
                      draftProductIds={
                        native ? draftLines.map((l) => l.productId) : []
                      }
                      onStage={(item) =>
                        native ? addToDraft(item) : setStaged(item)
                      }
                      autoFocusSearch={!native}
                    />
                  </div>
                  {!native ? (
                    <SalaoCatalogConfirmBar
                      staged={staged}
                      busy={itemBusy}
                      onQuantityChange={(q) =>
                        setStaged((s) => (s ? { ...s, quantity: q } : null))
                      }
                      onNotesChange={(notes) =>
                        setStaged((s) => (s ? { ...s, notes } : null))
                      }
                      onConfirm={() => void confirmStaged()}
                      onCancel={() => setStaged(null)}
                    />
                  ) : null}
                </div>
                {native ? (
                  <SalaoCatalogDraftTray
                    lines={draftLines}
                    expanded={draftExpanded}
                    onExpandedChange={setDraftExpanded}
                    busy={itemBusy}
                    onQuantityChange={(lineId, q) =>
                      setDraftLines((prev) =>
                        prev.map((l) => (l.lineId === lineId ? { ...l, quantity: q } : l))
                      )
                    }
                    onRemove={(lineId) =>
                      setDraftLines((prev) => prev.filter((l) => l.lineId !== lineId))
                    }
                    onClear={() => {
                      setDraftLines([])
                      setDraftExpanded(false)
                    }}
                    onConfirmAll={() => void confirmDraft()}
                  />
                ) : null}
              </main>
              </div>
            </div>
          ) : uiVariant === 'conta' && native && comanda ? (
            <div className="flex flex-col flex-1 min-h-0 gap-3 overflow-y-auto overscroll-y-contain min-w-0">
              {target?.kind === 'balcao' ? (
                <div className="shrink-0 flex flex-wrap items-end gap-2">
                  <div className="flex-1 min-w-0">
                    <label className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1 block">
                      Nome da comanda
                    </label>
                    <Input
                      value={balcaoLabelDraft}
                      onChange={(e) => setBalcaoLabelDraft(e.target.value.slice(0, 80))}
                      onBlur={() => void saveBalcaoLabel()}
                      disabled={labelSaving}
                    />
                  </div>
                </div>
              ) : null}
              <div className="rounded-2xl border border-gray-700/60 bg-gray-800/50 p-3 sm:p-4 flex flex-col min-h-0 flex-1">
                {comandaItemsPanel()}
              </div>
              {isOpen && comanda.items.length > 0 ? (
                <div className="space-y-4 shrink-0">
                  {(comanda.payments?.length ?? 0) > 0 ? (
                    <div className="rounded-2xl border border-gray-700/60 p-4">
                      <h3 className="font-semibold text-gray-900 dark:text-white mb-3">
                        Pagamentos recebidos
                      </h3>
                      <ul className="space-y-2 text-sm">
                        {comanda.payments?.map((p) => (
                          <li
                            key={p.id}
                            className="flex justify-between gap-2 border-b border-gray-100 dark:border-gray-800 pb-2 last:border-0"
                          >
                            <span className="text-gray-600 dark:text-gray-400">
                              {paymentMethodLabel(p.method)} · {formatDateTime(p.createdAt)}
                            </span>
                            <span className="font-semibold tabular-nums">
                              {formatCurrency(p.amount)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  <SalaoComandaPartialPaymentPanel
                    comandaId={comanda.id}
                    balanceDue={balanceDue}
                    onPaid={() => {
                      void loadComanda(comanda.id).then(() => onChanged?.())
                    }}
                  />
                </div>
              ) : null}
              {pedidosExtras ? (
                <div className="shrink-0 rounded-xl overflow-hidden border border-gray-700/60">
                  <button
                    type="button"
                    className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-semibold text-gray-200 bg-gray-800/80 hover:bg-gray-800"
                    onClick={() => setMaisOpen((v) => !v)}
                  >
                    <span>Mais — QR, transferir mesa…</span>
                    {maisOpen ? (
                      <ChevronUp className="h-4 w-4 shrink-0" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0" />
                    )}
                  </button>
                  {maisOpen ? (
                    <div className="p-3 space-y-3 border-t border-gray-700">{pedidosExtras}</div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : (
          <div
            className={cn(
              'grid grid-cols-1 gap-5 min-w-0',
              !native && 'lg:grid-cols-2'
            )}
          >
            {target?.kind === 'balcao' ? (
              <div className="lg:col-span-2 flex flex-wrap items-end gap-2">
                <div className="flex-1 min-w-[200px]">
                  <label className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1 block">
                    Nome da comanda
                  </label>
                  <Input
                    value={balcaoLabelDraft}
                    onChange={(e) => setBalcaoLabelDraft(e.target.value.slice(0, 80))}
                    onBlur={() => void saveBalcaoLabel()}
                    disabled={labelSaving}
                  />
                </div>
              </div>
            ) : null}
            {isPedidos && comanda && isOpen && variant === 'full' && !native ? (
              <SalaoComandaOpsPanel
                comanda={comanda}
                salaoSnapshot={salaoSnapshot}
                onChanged={() => onChanged?.()}
                onTransferComplete={(mesaId) => {
                  onChanged?.()
                  const mesa = salaoSnapshot?.mesas.find((m) => m.id === mesaId)
                  if (mesa && onNavigateMesa) onNavigateMesa(mesaId)
                }}
              />
            ) : null}
            {isPedidos && target?.kind === 'mesa' && tenantSlug && comanda && variant === 'full' && !native ? (
              <div className="lg:col-span-2">
                <SalaoComandaQrPanel
                  tenantSlug={tenantSlug}
                  mesaId={target.mesa.id}
                  mesaName={target.mesa.name}
                />
              </div>
            ) : null}
            <div className="rounded-2xl border border-gray-200 dark:border-gray-700 p-4 bg-gray-50/50 dark:bg-gray-800/40">
              {comandaItemsPanel()}
            </div>

            {isConta && isOpen && comanda.items.length > 0 ? (
              <div className="lg:col-span-2 space-y-4">
                {(comanda.payments?.length ?? 0) > 0 ? (
                  <div className="rounded-2xl border border-gray-200 dark:border-gray-700 p-4">
                    <h3 className="font-semibold text-gray-900 dark:text-white mb-3">
                      Pagamentos recebidos
                    </h3>
                    <ul className="space-y-2 text-sm">
                      {comanda.payments?.map((p) => (
                        <li
                          key={p.id}
                          className="flex justify-between gap-2 border-b border-gray-100 dark:border-gray-800 pb-2 last:border-0"
                        >
                          <span className="text-gray-600 dark:text-gray-400">
                            {paymentMethodLabel(p.method)} ·{' '}
                            {formatDateTime(p.createdAt)}
                          </span>
                          <span className="font-semibold tabular-nums">
                            {formatCurrency(p.amount)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <SalaoComandaPartialPaymentPanel
                  comandaId={comanda.id}
                  balanceDue={balanceDue}
                  onPaid={() => {
                    void loadComanda(comanda.id).then(() => onChanged?.())
                  }}
                />
              </div>
            ) : null}

            {isPedidos && isOpen && uiVariant !== 'pedidos' && !native && (
              <div className="rounded-2xl border border-gray-200 dark:border-gray-700 p-4">
                <h3 className="font-semibold text-gray-900 dark:text-white mb-3">Lançar item</h3>
                <SalaoCatalogLaunchPanel
                  catalog={catalog}
                  loading={catalogLoading}
                  disabled={itemBusy}
                  launchMode="immediate"
                  onAdd={(payload) => handleAddProduct(payload)}
                />
              </div>
            )}
          </div>
          )}
          </>
        ) : null}
      </SalaoModal>

      {closeTarget && (
        <ComandaCloseModal
          comanda={closeTarget}
          open={closeOpen}
          onClose={() => {
            setCloseOpen(false)
            setCloseTarget(null)
          }}
          onSuccess={() => {
            setCloseOpen(false)
            setCloseTarget(null)
            onChanged?.()
            onClose()
          }}
        />
      )}
    </>
  )
}
