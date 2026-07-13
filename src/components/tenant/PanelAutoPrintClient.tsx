'use client'

import { useCallback, useRef } from 'react'
import { useTenantPrintPrefs } from '@/contexts/TenantPrintPrefsContext'
import { useRealtimeOrders } from '@/hooks/useRealtimeOrders'
import { shouldAutoPrintOnNewOrderArrival } from '@/lib/print/order-print-target'
import { isPrintAssistantHandlingJobs } from '@/lib/print/print-assistant-client'
import { printOrderOnReceive } from '@/lib/utils/print'

const AUTO_PRINT_DEDUPE_MS = 4000
const printedOrderIds = new Map<string, number>()

function shouldDedupeOrderPrint(orderId: string): boolean {
  const now = Date.now()
  const last = printedOrderIds.get(orderId) ?? 0
  if (now - last < AUTO_PRINT_DEDUPE_MS) return true
  printedOrderIds.set(orderId, now)
  if (printedOrderIds.size > 200) {
    for (const [id, ts] of printedOrderIds) {
      if (now - ts > 60_000) printedOrderIds.delete(id)
    }
  }
  return false
}

/** Impressão automática no navegador (RawBT no celular / rede no PC) ao chegar pedido. */
export function PanelAutoPrintClient() {
  const printPrefs = useTenantPrintPrefs()
  const prefsRef = useRef(printPrefs)
  prefsRef.current = printPrefs

  const handleNewOrder = useCallback(async (order: { id: string; orderNumber?: string; status: string }) => {
    const prefs = prefsRef.current
    if (!shouldAutoPrintOnNewOrderArrival(prefs)) return
    if (shouldDedupeOrderPrint(order.id)) return
    if (await isPrintAssistantHandlingJobs(prefs.printAssistantEnabled)) return

    const status = String(order.status ?? '').toUpperCase()
    if (status !== 'PENDING' && status !== 'CONFIRMED') return

    const orderNumber = String(order.orderNumber ?? order.id.slice(-6))
    void printOrderOnReceive(order.id, orderNumber, prefs, { silentDirect: true })
  }, [])

  useRealtimeOrders(handleNewOrder, undefined, undefined)
  return null
}
