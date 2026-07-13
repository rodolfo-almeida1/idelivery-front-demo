import { NextRequest, NextResponse } from 'next/server'
import { PaymentMode } from '@prisma/client'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'
import {
  getTenantDeliveryRuralEnabled,
  getTenantDriverProofRequired,
  setTenantDeliveryRuralEnabled,
  setTenantDriverProofRequired,
} from '@/lib/tenant/delivery-extras'

const STORE_SELECT = {
  id: true,
  name: true,
  slug: true,
  email: true,
  phone: true,
  logo: true,
  storePaused: true,
  deliveryEnabled: true,
  pickupEnabled: true,
  minOrderValue: true,
  defaultEstimatedDeliveryMinutes: true,
  businessType: true,
  thermalPrinterEnabled: true,
  thermalPrinterIP: true,
  kitchenMode: true,
  autoConfirmOrders: true,
  paymentMode: true,
  platformCommission: true,
  directPixKey: true,
  manualPixSendKeyViaWhatsApp: true,
  cardPaymentAtDelivery: true,
} as const

const ALLOWED_PATCH_KEYS = [
  'name',
  'email',
  'phone',
  'storePaused',
  'deliveryEnabled',
  'pickupEnabled',
  'minOrderValue',
  'defaultEstimatedDeliveryMinutes',
  'thermalPrinterEnabled',
  'thermalPrinterIP',
  'kitchenMode',
  'autoConfirmOrders',
  'paymentMode',
  'directPixKey',
  'manualPixSendKeyViaWhatsApp',
  'cardPaymentAtDelivery',
] as const

function normalizePrismaPatch(data: Record<string, unknown>) {
  if ('minOrderValue' in data) {
    const v = data.minOrderValue
    if (v === null) return
    const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'))
    if (!Number.isFinite(n) || n < 0) delete data.minOrderValue
    else data.minOrderValue = n
  }
  if ('defaultEstimatedDeliveryMinutes' in data) {
    const v = data.defaultEstimatedDeliveryMinutes
    if (v === null) return
    const n = typeof v === 'number' ? v : parseInt(String(v), 10)
    if (!Number.isFinite(n) || n < 1) delete data.defaultEstimatedDeliveryMinutes
    else data.defaultEstimatedDeliveryMinutes = Math.min(180, Math.round(n))
  }
  if (data.thermalPrinterIP === '') data.thermalPrinterIP = null

  if (data.paymentMode !== undefined) {
    const v = String(data.paymentMode).toUpperCase()
    if (v === 'CENTRALIZED' || v === 'OWN_CREDENTIALS' || v === 'MANUAL') {
      data.paymentMode = v as PaymentMode
    } else {
      delete data.paymentMode
    }
  }
  if (data.directPixKey === '') data.directPixKey = null
  if (data.manualPixSendKeyViaWhatsApp !== undefined) {
    data.manualPixSendKeyViaWhatsApp = Boolean(data.manualPixSendKeyViaWhatsApp)
  }
  if (data.cardPaymentAtDelivery !== undefined && data.cardPaymentAtDelivery !== null) {
    data.cardPaymentAtDelivery = Boolean(data.cardPaymentAtDelivery)
  }
}

export async function GET(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const store = await prisma.tenant.findUnique({
      where: { id: auth.tenantId },
      select: STORE_SELECT,
    })

    if (!store) return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })

    const [deliveryRuralEnabled, driverProofRequired] = await Promise.all([
      getTenantDeliveryRuralEnabled(auth.tenantId),
      getTenantDriverProofRequired(auth.tenantId),
    ])

    return NextResponse.json({
      store: {
        ...store,
        deliveryRuralEnabled,
        driverProofRequired,
      },
    })
  } catch (e) {
    console.error('[GET /api/tenant-app/store]', e)
    return NextResponse.json({ error: 'Erro ao carregar configurações' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const data: Record<string, unknown> = {}
    for (const key of ALLOWED_PATCH_KEYS) {
      if (body[key] !== undefined) data[key] = body[key]
    }
    normalizePrismaPatch(data)

    const deliveryRural = body.deliveryRuralEnabled
    const driverProof = body.driverProofRequired

    const hasPrisma = Object.keys(data).length > 0
    const hasRural = deliveryRural !== undefined
    const hasProof = driverProof !== undefined

    if (!hasPrisma && !hasRural && !hasProof) {
      return NextResponse.json({ error: 'Nenhum campo válido para atualizar' }, { status: 400 })
    }

    if (hasPrisma) {
      await prisma.tenant.update({
        where: { id: auth.tenantId },
        data,
        select: { id: true },
      })
    }

    if (hasRural) await setTenantDeliveryRuralEnabled(auth.tenantId, Boolean(deliveryRural))
    if (hasProof) await setTenantDriverProofRequired(auth.tenantId, Boolean(driverProof))

    const store = await prisma.tenant.findUnique({
      where: { id: auth.tenantId },
      select: STORE_SELECT,
    })
    if (!store) return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })

    const [deliveryRuralEnabled, driverProofRequired] = await Promise.all([
      getTenantDeliveryRuralEnabled(auth.tenantId),
      getTenantDriverProofRequired(auth.tenantId),
    ])

    return NextResponse.json({
      store: {
        ...store,
        deliveryRuralEnabled,
        driverProofRequired,
      },
    })
  } catch (e) {
    console.error('[PATCH /api/tenant-app/store]', e)
    return NextResponse.json({ error: 'Erro ao salvar configurações' }, { status: 500 })
  }
}
