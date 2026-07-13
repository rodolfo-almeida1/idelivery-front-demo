import { OrderStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { driverAccessEmail } from '@/lib/driver-app/auth'
import { sendFcmLegacyToToken } from '@/lib/driver-app/fcm-send'
import { tenantStoreSelect } from '@/lib/driver-app/tenant-store'
import bcrypt from 'bcryptjs'

const OFFER_TTL_MINUTES = 8

export async function createDeliveryOfferForOrder(orderId: string, tenantId: string) {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { driverPoolEnabled: true },
  })
  if (!tenant?.driverPoolEnabled) {
    throw new Error('Rede de entregadores desativada nesta loja.')
  }

  const order = await prisma.order.findFirst({
    where: {
      id: orderId,
      tenantId,
      type: 'DELIVERY',
      deliveryDriverId: null,
      status: { in: [OrderStatus.READY, OrderStatus.PREPARING, OrderStatus.CONFIRMED] },
    },
    select: { id: true },
  })
  if (!order) {
    throw new Error('Pedido indisponível para oferta na rede.')
  }

  const expiresAt = new Date(Date.now() + OFFER_TTL_MINUTES * 60 * 1000)

  const offer = await prisma.deliveryOffer.upsert({
    where: { orderId },
    create: { orderId, tenantId, status: 'pending', expiresAt },
    update: { status: 'pending', expiresAt, acceptedAt: null, acceptedByAccountId: null },
    include: {
      order: { select: { orderNumber: true, deliveryAddress: true } },
      tenant: { select: { name: true } },
    },
  })

  // Notificar pilotos aprovados e online via push (fire-and-forget)
  void notifyPoolPilotsNewOffer(offer).catch(() => {})

  return offer
}

async function notifyPoolPilotsNewOffer(offer: {
  order: { orderNumber: string; deliveryAddress: string | null }
  tenant: { name: string }
}) {
  const pilots = await prisma.driverAccount.findMany({
    where: { isPoolApproved: true, status: { not: 'offline' }, pushToken: { not: null } },
    select: { pushToken: true },
  })

  const addr = offer.order.deliveryAddress ?? ''
  const addrShort = addr.length > 80 ? `${addr.slice(0, 77)}…` : addr

  await Promise.allSettled(
    pilots.map((p) =>
      sendFcmLegacyToToken(
        p.pushToken!,
        `🚀 Nova corrida — ${offer.tenant.name}`,
        `#${offer.order.orderNumber} · ${addrShort}`,
        { type: 'POOL_OFFER_NEW' }
      )
    )
  )
}

export async function expireStaleOffers() {
  await prisma.deliveryOffer.updateMany({
    where: {
      status: 'pending',
      expiresAt: { lt: new Date() },
    },
    data: { status: 'expired' },
  })
}

export async function listPendingOffersForPool() {
  await expireStaleOffers()
  return prisma.deliveryOffer.findMany({
    where: {
      status: 'pending',
      expiresAt: { gt: new Date() },
      tenant: { driverPoolEnabled: true, isBlocked: false },
      order: {
        deliveryDriverId: null,
        type: 'DELIVERY',
      },
    },
    include: {
      order: {
        select: {
          id: true,
          orderNumber: true,
          customerName: true,
          deliveryAddress: true,
          deliveryLatitude: true,
          deliveryLongitude: true,
          total: true,
          deliveryFee: true,
          createdAt: true,
        },
      },
      tenant: { select: tenantStoreSelect },
    },
    orderBy: { createdAt: 'asc' },
    take: 40,
  })
}

export async function ensureTenantDriverForAccount(
  tenantId: string,
  account: { id: string; name: string; phone: string; vehicleType?: string | null; vehiclePlate?: string | null }
) {
  let driver = await prisma.deliveryDriver.findFirst({
    where: { tenantId, phone: account.phone },
  })
  if (!driver) {
    driver = await prisma.deliveryDriver.create({
      data: {
        tenantId,
        name: account.name,
        phone: account.phone,
        vehicleType: account.vehicleType,
        vehiclePlate: account.vehiclePlate,
        status: 'delivering',
        isActive: true,
      },
    })
    const email = driverAccessEmail(tenantId, driver.id)
    const pinPlaceholder = await bcrypt.hash('000000', 10)
    await prisma.user.upsert({
      where: { tenantId_email: { tenantId, email } },
      create: {
        tenantId,
        email,
        name: account.name,
        password: pinPlaceholder,
        role: 'TENANT_STAFF',
        isActive: true,
      },
      update: {},
    })
  }
  return driver
}

export async function acceptPoolOffer(orderId: string, accountId: string) {
  await expireStaleOffers()

  const offer = await prisma.deliveryOffer.findFirst({
    where: {
      orderId,
      status: 'pending',
      expiresAt: { gt: new Date() },
    },
    include: {
      order: true,
      tenant: { select: { driverPoolEnabled: true, name: true } },
    },
  })
  if (!offer?.tenant.driverPoolEnabled) {
    throw new Error('Oferta indisponível.')
  }
  if (offer.order.deliveryDriverId) {
    throw new Error('Pedido já possui entregador.')
  }

  const account = await prisma.driverAccount.findFirst({
    where: { id: accountId, isPoolApproved: true },
  })
  if (!account) throw new Error('Conta de entregador inválida.')

  const driver = await ensureTenantDriverForAccount(offer.tenantId, account)

  const updated = await prisma.$transaction(async (tx) => {
    const locked = await tx.deliveryOffer.updateMany({
      where: { id: offer.id, status: 'pending' },
      data: {
        status: 'accepted',
        acceptedAt: new Date(),
        acceptedByAccountId: accountId,
      },
    })
    if (locked.count === 0) throw new Error('Oferta já foi aceita por outro entregador.')

    return tx.order.update({
      where: { id: orderId },
      data: {
        deliveryDriverId: driver.id,
        status: OrderStatus.OUT_FOR_DELIVERY,
      },
    })
  })

  await prisma.deliveryDriver.update({
    where: { id: driver.id },
    data: { status: 'delivering' },
  })
  await prisma.driverAccount.update({
    where: { id: accountId },
    data: { status: 'delivering' },
  })

  await prisma.orderStatusHistory.create({
    data: {
      orderId,
      status: OrderStatus.OUT_FOR_DELIVERY,
      changedBy: accountId,
      notes: `Aceito na rede iDelivery (${account.name})`,
    },
  })

  return { order: updated, driver, tenantName: offer.tenant.name }
}

export function poolAccountAccessEmail(accountId: string) {
  return `pool.driver.${accountId}@idelivery.app`
}
