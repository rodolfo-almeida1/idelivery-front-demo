import {
  fetchIfoodCancellationReasons,
  pickDefaultIfoodCancellationReason,
} from '@/lib/ifood/cancellation-reasons'

export type { IfoodCancellationReason } from '@/lib/ifood/cancellation-reasons'
export { fetchIfoodCancellationReasons, pickDefaultIfoodCancellationReason }

const ORDER_BASE = (orderId: string) =>
  `https://merchant-api.ifood.com.br/order/v1.0/orders/${encodeURIComponent(orderId)}`

export type IfoodOrderApiAction =
  | 'confirm'
  | 'startPreparation'
  | 'readyToPickup'
  | 'dispatch'
  | 'verifyDeliveryCode'
  | 'requestCancellation'

export type IfoodOrderApiResult = {
  ok: boolean
  status: number
  action: IfoodOrderApiAction
  error?: string
}

async function postOrderAction(
  orderId: string,
  action: IfoodOrderApiAction,
  accessToken: string,
  body?: Record<string, unknown>
): Promise<IfoodOrderApiResult> {
  const url = `${ORDER_BASE(orderId)}/${action}`
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    })
    if (res.ok || res.status === 202) {
      return { ok: true, status: res.status, action }
    }
    const text = await res.text().catch(() => '')
    return {
      ok: false,
      status: res.status,
      action,
      error: text.slice(0, 300) || res.statusText,
    }
  } catch (e) {
    return {
      ok: false,
      status: 0,
      action,
      error: e instanceof Error ? e.message : 'Erro de rede',
    }
  }
}

export async function ifoodConfirmOrder(orderId: string, accessToken: string) {
  return postOrderAction(orderId, 'confirm', accessToken)
}

export async function ifoodStartPreparation(orderId: string, accessToken: string) {
  return postOrderAction(orderId, 'startPreparation', accessToken)
}

export async function ifoodReadyToPickup(orderId: string, accessToken: string) {
  return postOrderAction(orderId, 'readyToPickup', accessToken)
}

export async function ifoodDispatchMerchantDelivery(orderId: string, accessToken: string) {
  return postOrderAction(orderId, 'dispatch', accessToken, { deliveredBy: 'MERCHANT' })
}

/** Entrega própria: confirma entrega no iFood (evita "concluído sem confirmação"). */
export async function ifoodVerifyDeliveryCode(
  orderId: string,
  accessToken: string,
  code: string
): Promise<IfoodOrderApiResult> {
  return postOrderAction(orderId, 'verifyDeliveryCode', accessToken, { code })
}

/** Motivos válidos mudam por pedido e etapa — sempre consultar por orderId. */
async function resolveCancellationReason(
  orderId: string,
  accessToken: string,
  preferredCode?: string
): Promise<{ code: string; description: string } | null> {
  const result = await fetchIfoodCancellationReasons(orderId, accessToken)
  if (!result.ok || result.reasons.length === 0) {
    console.warn('[ifood:cancel] cancellationReasons', orderId, result.ok ? 'vazio' : result.error)
    return null
  }
  const picked =
    (preferredCode
      ? result.reasons.find((r) => r.code === preferredCode.trim())
      : null) ?? pickDefaultIfoodCancellationReason(result.reasons)
  return picked
}

export async function ifoodRequestCancellation(
  orderId: string,
  accessToken: string,
  options?: { cancellationCode?: string }
) {
  const resolved = await resolveCancellationReason(orderId, accessToken, options?.cancellationCode)
  if (!resolved) {
    return {
      ok: false,
      status: 0,
      action: 'requestCancellation' as const,
      error: 'Não foi possível obter motivos de cancelamento válidos para este pedido',
    }
  }
  const codeNum = Number.parseInt(resolved.code, 10)
  const cancellationCode = Number.isFinite(codeNum) ? codeNum : resolved.code
  return postOrderAction(orderId, 'requestCancellation', accessToken, {
    reason: resolved.description,
    cancellationCode,
  })
}
