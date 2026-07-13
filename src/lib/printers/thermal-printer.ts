/** Formatação de cupom (sem TCP — seguro para import no cliente). */
export * from './thermal-receipt-format'

/** Envio TCP 9100 — apenas servidor / API routes. */
export { sendToThermalPrinter } from './thermal-printer-send'
