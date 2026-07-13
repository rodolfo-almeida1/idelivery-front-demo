import { formatSalaoPlaceLabel } from '@/lib/presencial/resolve-prep-destination'
import { sendExpoPushToTokens } from '@/lib/tenant-app/expo-push-send'
import { resolveGarcomPushTokens } from '@/lib/waiter-app/garcom-push-scope'

export async function notifyWaitersComandaItemsReady(input: {
  tenantId: string
  comandaId: string
  mesaName?: string | null
  label?: string | null
  /** Nome da estação (ex.: Cozinha, Bar / Copa, Churrasqueira). */
  stationLabel?: string | null
}): Promise<void> {
  const tokens = await resolveGarcomPushTokens({
    tenantId: input.tenantId,
    comandaId: input.comandaId,
  })
  if (!tokens.length) {
    console.warn(
      `[waiter push] Nenhum token ativo para tenant ${input.tenantId} (comanda ${input.comandaId})`
    )
    return
  }

  const place = formatSalaoPlaceLabel({
    mesaName: input.mesaName,
    balcaoLabel: input.label,
  })
  const station = input.stationLabel?.trim() || 'produção'

  await sendExpoPushToTokens(
    tokens,
    'Itens prontos',
    `${place} — retirar na ${station}`,
    {
      comandaId: input.comandaId,
      type: 'item_ready',
    }
  )
}

/** Cliente pediu pelo QR na mesa — avisa garçons para confirmar antes de enviar à cozinha. */
export async function notifyWaitersMesaQrOrder(input: {
  tenantId: string
  comandaId: string
  mesaName: string
  itemsSummary: string
}): Promise<void> {
  const tokens = await resolveGarcomPushTokens({
    tenantId: input.tenantId,
    comandaId: input.comandaId,
  })
  if (!tokens.length) return

  await sendExpoPushToTokens(
    tokens,
    `${input.mesaName} — pedido QR`,
    input.itemsSummary,
    {
      comandaId: input.comandaId,
      type: 'mesa_qr_order',
      mesaName: input.mesaName,
    }
  )
}
