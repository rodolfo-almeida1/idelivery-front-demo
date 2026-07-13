'use client'

import { useCallback, useEffect, useRef } from 'react'
import { useTenantPrintPrefs } from '@/contexts/TenantPrintPrefsContext'
import { isMesaQrBillRequestText } from '@/lib/presencial/mesa-qr-attention'
import {
  enqueuePrintAssistantJob,
  isPrintAssistantHandlingJobs,
} from '@/lib/print/print-assistant-client'
import { printComandaInNewWindow } from '@/lib/presencial/print-comanda-window'
import {
  PANEL_ATTENTION_MESA_EVENT,
  type PanelAttentionMesaEventDetail,
} from '@/lib/tenant/panel-attention-events'
import { toast } from '@/hooks/useToast'

type Props = {
  enabled?: boolean
}

/** Imprime a conta no PDV/garçom quando o cliente pede fechamento pelo QR. */
export function SalaoBillRequestAutoPrint({ enabled = false }: Props) {
  const printPrefs = useTenantPrintPrefs()
  const printedRef = useRef<Set<string>>(new Set())
  const printingRef = useRef<Set<string>>(new Set())

  const printComandaConta = useCallback(
    async (comandaId: string, mesaName: string) => {
      if (!enabled || printedRef.current.has(comandaId) || printingRef.current.has(comandaId)) {
        return
      }
      printingRef.current.add(comandaId)
      try {
        const res = await fetch(`/api/presencial/comandas/${comandaId}`, { cache: 'no-store' })
        if (!res.ok) return
        const data = await res.json()
        const comanda = data.comanda
        if (!comanda?.items?.length) return

        const assistantOn = await isPrintAssistantHandlingJobs(
          printPrefs.printAssistantEnabled
        )
        let ok = false
        if (assistantOn) {
          const result = await enqueuePrintAssistantJob({
            jobType: 'comanda',
            comandaId,
            comandaType: 'conta',
          })
          ok = result.ok
        } else {
          ok = printComandaInNewWindow(comanda, 'conta', printPrefs.thermalPaperWidth)
        }
        if (!ok) {
          toast({
            title: assistantOn ? 'Assistente indisponível' : 'Impressão da conta bloqueada',
            description: assistantOn
              ? 'Verifique se o Assistente Windows está conectado.'
              : `Permita pop-ups para imprimir a conta da ${mesaName}.`,
            variant: 'destructive',
          })
          return
        }
        printedRef.current.add(comandaId)
        toast({
          title: assistantOn ? `Conta enviada — ${mesaName}` : `Conta impressa — ${mesaName}`,
          description: 'Cliente pediu fechamento pelo QR.',
        })
      } catch {
        /* silencioso — operador pode imprimir manualmente */
      } finally {
        printingRef.current.delete(comandaId)
      }
    },
    [enabled, printPrefs.thermalPaperWidth, printPrefs.printAssistantEnabled]
  )

  useEffect(() => {
    if (!enabled) return

    const onMesa = (e: Event) => {
      const detail = (e as CustomEvent<PanelAttentionMesaEventDetail>).detail
      const payload = detail?.mesaQr
      if (!payload || !isMesaQrBillRequestText(payload.itemsText)) return
      void printComandaConta(payload.comandaId, payload.mesaName)
    }

    window.addEventListener(PANEL_ATTENTION_MESA_EVENT, onMesa)
    return () => window.removeEventListener(PANEL_ATTENTION_MESA_EVENT, onMesa)
  }, [enabled, printComandaConta])

  return null
}
