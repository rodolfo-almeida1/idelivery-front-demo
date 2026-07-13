import { buildEscposPayloads } from '@/lib/print-assistant/escpos-payload'
import { formatComandaThermalText } from '@/lib/print-assistant/comanda-thermal'
import { dayClosingToThermalText } from '@/lib/reports/day-closing-print-html'
import { buildDayClosingPayload } from '@/lib/reports/build-day-closing'
import {
  formatKitchenThermalPrint,
  formatThermalPrint,
  stringToThermalWire,
} from '@/lib/printers/thermal-printer'
import { normalizeThermalPaperWidth } from '@/lib/print/paper-width'
import { prisma } from '@/lib/prisma/client'
import type { GarcomPrintComanda } from '@/lib/presencial/print-comanda-window'
import {
  loadComandaDetailForApi,
  serializeComandaForApi,
} from '@/lib/presencial/serialize-comanda-api'
import type { PrintTarget } from '@/lib/print/dispatch-thermal-print'

function textToBase64(text: string): string {
  return stringToThermalWire(text).toString('base64')
}

export async function buildPrintJobPayload(
  tenantId: string,
  job: {
    jobType: string
    orderId?: string | null
    target?: string | null
    comandaId?: string | null
    comandaType?: string | null
    prepStationSlug?: string | null
    itemIds?: string[] | null
    closingDate?: string | null
  }
): Promise<{
  paperWidth: 58 | 80
  merchantEscposBase64: string | null
  kitchenEscposBase64: string | null
  label: string
}> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      name: true,
      thermalPaperWidth: true,
      document: true,
      receiptShowCnpj: true,
      receiptShowCategory: true,
      receiptShowDescription: true,
      receiptPizzaDisplayMode: true,
      receiptAddonQuantityMode: true,
    },
  })

  const paperWidth = normalizeThermalPaperWidth(tenant?.thermalPaperWidth)

  if (job.jobType === 'device_test') {
    const now = new Date()
    const testData = {
      orderNumber: 'TESTE',
      customerName: 'iDelivery',
      customerPhone: null,
      createdAt: now,
      items: [
        {
          name: 'Item de teste',
          quantity: 1,
          price: 9.9,
          notes: 'Impressora OK',
        },
      ],
      subtotal: 9.9,
      total: 9.9,
      tenantName: tenant?.name ?? 'Loja',
      orderType: job.target === 'kitchen' ? ('DINE_IN' as const) : ('PICKUP' as const),
    }
    const opts = { paperWidth, printerIP: '127.0.0.1' }
    const merchantRaw = formatThermalPrint(testData, opts)
    const kitchenRaw = formatKitchenThermalPrint(testData, opts)
    return {
      paperWidth,
      merchantEscposBase64: stringToThermalWire(merchantRaw).toString('base64'),
      kitchenEscposBase64: stringToThermalWire(kitchenRaw).toString('base64'),
      label: 'Teste de impressora',
    }
  }

  if (job.jobType === 'order' && job.orderId) {
    const order = await prisma.order.findFirst({
      where: { id: job.orderId, tenantId },
      include: {
        items: {
          include: {
            product: { include: { category: { select: { name: true } } } },
            variants: true,
            extras: true,
          },
        },
        user: { select: { name: true, phone: true } },
        tenant: { select: { name: true } },
      },
    })
    if (!order) throw new Error('Pedido não encontrado')

    const target = (job.target ?? 'merchant') as PrintTarget
    const payloads = buildEscposPayloads(
      { ...order, tenant: { name: tenant?.name ?? order.tenant?.name ?? 'Loja' } },
      target,
      paperWidth,
      tenant ?? undefined
    )

    return {
      paperWidth,
      merchantEscposBase64: payloads.merchant ?? null,
      kitchenEscposBase64: payloads.kitchen ?? null,
      label: `Pedido #${order.orderNumber}`,
    }
  }

  if (
    (job.jobType === 'comanda' || job.jobType === 'prep_station') &&
    job.comandaId
  ) {
    const comandaRow = await loadComandaDetailForApi(tenantId, job.comandaId)
    if (!comandaRow) throw new Error('Comanda não encontrada')

    const serialized = serializeComandaForApi(comandaRow) as unknown as GarcomPrintComanda
    let items = serialized.items

    if (job.itemIds?.length) {
      const idSet = new Set(job.itemIds)
      items = items.filter((i) => i.id && idSet.has(i.id))
    }

    const comandaForPrint: GarcomPrintComanda = { ...serialized, items }
    const type = job.jobType === 'prep_station' ? 'cozinha' : (job.comandaType as 'conta' | 'cozinha')

    let stationLabel: string | undefined
    if (job.prepStationSlug) {
      const station = await prisma.prepStation.findFirst({
        where: { tenantId, slug: job.prepStationSlug },
        select: { name: true },
      })
      stationLabel = station?.name ?? job.prepStationSlug
    }

    const text = formatComandaThermalText(comandaForPrint, type, paperWidth, { stationLabel })
    const b64 = textToBase64(text)
    const isConta = type === 'conta'

    return {
      paperWidth,
      merchantEscposBase64: isConta ? b64 : null,
      kitchenEscposBase64: isConta ? null : b64,
      label: isConta ? 'Conta' : stationLabel ?? 'Cozinha',
    }
  }

  if (job.jobType === 'day_closing' && job.closingDate) {
    const payload = await buildDayClosingPayload(prisma, tenantId, job.closingDate)
    const text = dayClosingToThermalText(payload, paperWidth)
    const b64 = textToBase64(text)
    return {
      paperWidth,
      merchantEscposBase64: b64,
      kitchenEscposBase64: null,
      label: `Fechamento ${job.closingDate}`,
    }
  }

  throw new Error('Trabalho de impressão inválido')
}
