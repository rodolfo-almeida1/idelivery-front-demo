import { prisma } from '@/lib/prisma/client'
import { sendFcmLegacyToToken } from '@/lib/driver-app/fcm-send'

/** Dispara push quando o pedido passa a “saiu para entrega” e já tem entregador. */
export async function notifyDriverNewOutForDelivery(
  driverId: string,
  info: { orderNumber: string; address: string }
) {
  const driver = await prisma.deliveryDriver.findUnique({
    where: { id: driverId },
    select: { pushToken: true },
  })
  if (!driver?.pushToken) return

  const line = info.address.length > 100 ? `${info.address.slice(0, 97)}…` : info.address
  await sendFcmLegacyToToken(
    driver.pushToken,
    'Nova entrega',
    `Pedido #${info.orderNumber} — ${line}`,
    {
      type: 'NEW_OUT_FOR_DELIVERY',
    }
  )
}
