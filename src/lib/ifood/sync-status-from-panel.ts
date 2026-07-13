import { OrderSource, OrderStatus, OrderType } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { getValidIfoodAccessTokenForIntegration } from '@/lib/ifood/ifood-access-token'
import { burstPollIfoodEventsForIntegration } from '@/lib/ifood/ifood-events-polling'
import {
  ifoodConfirmOrder,
  ifoodDispatchMerchantDelivery,
  ifoodReadyToPickup,
  ifoodRequestCancellation,
  ifoodStartPreparation,
  ifoodVerifyDeliveryCode,
  type IfoodOrderApiResult,
} from '@/lib/ifood/order-api'
import {
  extractIfoodOrderDetailsFromPayload,
  parseIfoodOrderDeliveryContext,
} from '@/lib/ifood/order-context'
import { extractIfoodDeliveryVerificationCode } from '@/lib/ifood/delivery-verification-code'

const STATUS_RANK: Record<OrderStatus, number> = {
  [OrderStatus.PENDING]: 0,
  [OrderStatus.CONFIRMED]: 1,
  [OrderStatus.PREPARING]: 2,
  [OrderStatus.READY]: 3,
  [OrderStatus.OUT_FOR_DELIVERY]: 4,
  [OrderStatus.DELIVERED]: 5,
  [OrderStatus.CANCELLED]: -1,
}

function rank(status: OrderStatus): number {
  return STATUS_RANK[status] ?? 0
}

type IfoodPanelAction =
  | 'confirm'
  | 'startPreparation'
  | 'readyToPickup'
  | 'dispatch'
  | 'verifyDeliveryCode'
  | 'requestCancellation'

function planIfoodActions(args: {
  newStatus: OrderStatus
  orderType: OrderType
  usesIfoodCourier: boolean
}): IfoodPanelAction[] {
  const { newStatus, orderType, usesIfoodCourier } = args

  if (newStatus === OrderStatus.CANCELLED) {
    return ['requestCancellation']
  }

  if (newStatus === OrderStatus.DELIVERED) {
    if (orderType === OrderType.DELIVERY && !usesIfoodCourier) {
      return ['verifyDeliveryCode']
    }
    return []
  }

  const actions: Array<'confirm' | 'startPreparation' | 'readyToPickup' | 'dispatch'> = []
  const targetRank = rank(newStatus)
  if (targetRank < rank(OrderStatus.CONFIRMED)) return actions

  actions.push('confirm')

  if (targetRank >= rank(OrderStatus.PREPARING)) {
    actions.push('startPreparation')
  }

  const pickupLike = orderType === OrderType.PICKUP || orderType === OrderType.DINE_IN

  if (targetRank >= rank(OrderStatus.READY) && (pickupLike || usesIfoodCourier)) {
    actions.push('readyToPickup')
  }

  if (newStatus === OrderStatus.OUT_FOR_DELIVERY && orderType === OrderType.DELIVERY && !usesIfoodCourier) {
    actions.push('dispatch')
  }

  return actions
}

async function runAction(
  externalOrderId: string,
  token: string,
  action: IfoodPanelAction,
  options?: { deliveryVerificationCode?: string; ifoodCancellationCode?: string }
): Promise<IfoodOrderApiResult> {
  switch (action) {
    case 'confirm':
      return ifoodConfirmOrder(externalOrderId, token)
    case 'startPreparation':
      return ifoodStartPreparation(externalOrderId, token)
    case 'readyToPickup':
      return ifoodReadyToPickup(externalOrderId, token)
    case 'dispatch':
      return ifoodDispatchMerchantDelivery(externalOrderId, token)
    case 'verifyDeliveryCode': {
      const code = options?.deliveryVerificationCode?.trim()
      if (!code) {
        return {
          ok: false,
          status: 0,
          action: 'verifyDeliveryCode',
          error: 'Código de confirmação de entrega não disponível (telefone do cliente ou evento DDCR)',
        }
      }
      return ifoodVerifyDeliveryCode(externalOrderId, token, code)
    }
    case 'requestCancellation':
      return ifoodRequestCancellation(externalOrderId, token, {
        cancellationCode: options?.ifoodCancellationCode,
      })
  }
}

/**
 * Propaga mudança de status do gestor iDelivery para a API iFood (OAuth da loja).
 * Falhas são logadas; o status local já foi persistido.
 */
export type IfoodPanelSyncResult = {
  /** Pedido iFood com integração ativa e ação enviada (ou tentada). */
  attempted: boolean
  warnings: string[]
}

export async function syncIfoodOrderStatusFromPanel(args: {
  orderId: string
  tenantId: string
  previousStatus: OrderStatus
  newStatus: OrderStatus
  ifoodCancellationCode?: string
}): Promise<IfoodPanelSyncResult> {
  const empty: IfoodPanelSyncResult = { attempted: false, warnings: [] }
  const { orderId, tenantId, previousStatus, newStatus, ifoodCancellationCode } = args
  if (previousStatus === newStatus) return empty

  const order = await prisma.order.findFirst({
    where: { id: orderId, tenantId },
    select: {
      id: true,
      orderSource: true,
      externalOrderId: true,
      externalPayload: true,
      type: true,
      customerPhone: true,
    },
  })
  if (!order || order.orderSource !== OrderSource.IFOOD || !order.externalOrderId?.trim()) {
    return empty
  }

  const integ = await prisma.tenantIfoodIntegration.findUnique({
    where: { tenantId },
    select: {
      id: true,
      enabled: true,
      ifoodOnDemandDeliveryEnabled: true,
    },
  })
  if (!integ?.enabled) return empty

  const token = await getValidIfoodAccessTokenForIntegration(integ.id)
  if (!token) {
    console.warn('[ifood:sync-out] sem token OAuth para tenant', tenantId)
    return { attempted: true, warnings: ['Sem token OAuth da loja — revincule em Integrações'] }
  }

  const details = extractIfoodOrderDetailsFromPayload(order.externalPayload)
  const ctx = parseIfoodOrderDeliveryContext(details, integ.ifoodOnDemandDeliveryEnabled)
  const orderType = order.type ?? ctx.orderType

  const actions = planIfoodActions({
    newStatus,
    orderType,
    usesIfoodCourier: ctx.usesIfoodCourier,
  })

  if (actions.length === 0) return empty

  const externalOrderId = order.externalOrderId.trim()
  const warnings: string[] = []
  const deliveryVerificationCode = actions.includes('verifyDeliveryCode')
    ? extractIfoodDeliveryVerificationCode({
        externalPayload: order.externalPayload,
        orderDetails: details,
        customerPhone: order.customerPhone,
      }) ?? undefined
    : undefined

  for (const action of actions) {
    const result = await runAction(externalOrderId, token, action, {
      deliveryVerificationCode,
      ifoodCancellationCode,
    })
    if (!result.ok) {
      warnings.push(`${action}: HTTP ${result.status} ${result.error ?? ''}`.trim())
      console.warn('[ifood:sync-out]', externalOrderId, action, result.status, result.error)
    }
  }

  if (warnings.length > 0) {
    console.warn('[ifood:sync-out] pedido', orderId, warnings.join('; '))
  }

  // Firefly Audit: após confirmar/cancelar/despachar, consumir fila via GET :polling + ACK.
  void (async () => {
    try {
      const integRow = await prisma.tenantIfoodIntegration.findUnique({
        where: { tenantId },
        select: { id: true, tenantId: true, merchantId: true, autoAcceptOrders: true, enabled: true },
      })
      if (integRow?.enabled && integRow.merchantId?.trim()) {
        await burstPollIfoodEventsForIntegration(
          {
            id: integRow.id,
            tenantId: integRow.tenantId,
            merchantId: integRow.merchantId.trim(),
            autoAcceptOrders: integRow.autoAcceptOrders,
          },
          { attempts: 30, delayMs: 500 }
        )
      }
    } catch (e) {
      console.warn('[ifood:sync-out] poll pós-ação falhou', tenantId, e)
    }
  })()

  return { attempted: true, warnings }
}
