import { subDays } from 'date-fns'
import { OrderSource, OrderStatus, type PrismaClient } from '@prisma/client'
import { formatDate, formatDateTime } from '@/lib/utils/format'
import { orderSourceLabel } from '@/lib/constants/order-source'
import {
  analyticsRangeUtcFromDays,
  analyticsRangeUtcFromParams,
} from '@/lib/utils/brazil-time'
// @ts-ignore — xlsx
import * as XLSX from 'xlsx'

function commercialTypeLabel(value: string | null | undefined): string {
  return value === 'PARTY_PREORDER' ? 'Encomenda de festa' : 'Varejo / pronta entrega'
}

export type TenantReportQuery = {
  type: string
  format: string
  period: string
  startDateParam: string | null
  endDateParam: string | null
}

export async function buildTenantReportRows(
  prisma: PrismaClient,
  tenantId: string,
  q: TenantReportQuery
): Promise<Record<string, unknown>[]> {
  const { type, period, startDateParam, endDateParam } = q
  const days = period === '7d' ? 7 : period === '30d' ? 30 : 90
  let dateStart: Date
  let dateEnd: Date
  if (startDateParam && endDateParam) {
    const r = analyticsRangeUtcFromParams(new Date(startDateParam), new Date(endDateParam))
    dateStart = r.start
    dateEnd = r.end
  } else if (startDateParam || endDateParam) {
    const end = endDateParam ? new Date(endDateParam) : new Date()
    const start = startDateParam ? new Date(startDateParam) : subDays(end, days)
    const r = analyticsRangeUtcFromParams(start, end)
    dateStart = r.start
    dateEnd = r.end
  } else {
    const r = analyticsRangeUtcFromDays(days)
    dateStart = r.start
    dateEnd = r.end
  }

  let data: Record<string, unknown>[] = []

  if (type === 'sales') {
    const orders = await prisma.order.findMany({
      where: {
        tenantId,
        createdAt: { gte: dateStart, lte: dateEnd },
        status: { not: OrderStatus.CANCELLED },
      },
      include: {
        items: { include: { product: { select: { name: true } } } },
        user: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    })

    data = orders.map((order) => ({
      'Número do Pedido': order.orderNumber,
      Canal: orderSourceLabel(order.orderSource),
      'Tipo comercial': commercialTypeLabel(order.commercialType),
      'Unidades festa': order.partyUnits,
      Data: formatDate(order.createdAt),
      Cliente: order.customerName || order.user?.name || 'Não informado',
      Status: order.status,
      Subtotal: order.subtotal,
      'Taxa de Entrega': order.deliveryFee,
      Desconto: order.discount,
      Total: order.total,
      'Método de Pagamento': order.paymentMethod || 'Não informado',
      Itens: order.items.map((i) => `${i.product.name} x${i.quantity}`).join(', '),
    }))
  } else if (type === 'products') {
    const orderItems = await prisma.orderItem.findMany({
      where: {
        order: {
          tenantId,
          createdAt: { gte: dateStart, lte: dateEnd },
          status: { not: OrderStatus.CANCELLED },
        },
      },
      include: { product: { select: { name: true, price: true } } },
    })

    const productMap = new Map<string, { name: string; quantity: number; revenue: number }>()
    orderItems.forEach((item) => {
      const existing = productMap.get(item.productId) || {
        name: item.product.name,
        quantity: 0,
        revenue: 0,
      }
      productMap.set(item.productId, {
        name: item.product.name,
        quantity: existing.quantity + item.quantity,
        revenue: existing.revenue + item.totalPrice,
      })
    })

    data = Array.from(productMap.values()).map((p) => ({
      Produto: p.name,
      'Quantidade Vendida': p.quantity,
      'Receita Total': p.revenue,
    }))
  } else if (type === 'presencial') {
    const comandas = await prisma.comanda.findMany({
      where: {
        tenantId,
        status: 'CLOSED',
        closedAt: { gte: dateStart, lte: dateEnd },
      },
      include: {
        mesa: { select: { name: true } },
        items: { include: { product: { select: { name: true } } } },
      },
      orderBy: { closedAt: 'desc' },
    })

    const paymentLabels: Record<string, string> = {
      CASH: 'Dinheiro',
      CREDIT_CARD: 'Cartão Crédito',
      DEBIT_CARD: 'Cartão Débito',
      PIX: 'PIX',
      ONLINE: 'Online',
    }

    data = comandas.map((c) => ({
      Data: c.closedAt ? formatDateTime(c.closedAt) : '-',
      Mesa: c.mesa?.name ?? 'Balcão',
      Subtotal: c.subtotal,
      Desconto: c.discount,
      Total: c.total,
      'Forma de Pagamento': c.paymentMethod ? paymentLabels[c.paymentMethod] ?? c.paymentMethod : '-',
      Itens: c.items.map((i) => `${i.quantity}x ${i.product?.name ?? 'Item'}`).join(', '),
    }))

    const totalComandas = comandas.length
    const faturamento = comandas.reduce((s, c) => s + c.total, 0)
    const ticketMedio = totalComandas > 0 ? faturamento / totalComandas : 0
    const resumo = [
      { Data: 'RESUMO PRESENCIAL', Mesa: '', Subtotal: '', Desconto: '', Total: '', 'Forma de Pagamento': '', Itens: '' },
      { Data: 'Comandas fechadas', Mesa: '', Subtotal: '', Desconto: '', Total: totalComandas, 'Forma de Pagamento': '', Itens: '' },
      { Data: 'Faturamento total', Mesa: '', Subtotal: '', Desconto: '', Total: faturamento.toFixed(2), 'Forma de Pagamento': '', Itens: '' },
      { Data: 'Ticket médio', Mesa: '', Subtotal: '', Desconto: '', Total: ticketMedio.toFixed(2), 'Forma de Pagamento': '', Itens: '' },
      { Data: '', Mesa: '', Subtotal: '', Desconto: '', Total: '', 'Forma de Pagamento': '', Itens: '' },
    ]
    data = [...resumo, ...data]
  } else if (type === 'channels') {
    const orders = await prisma.order.findMany({
      where: {
        tenantId,
        createdAt: { gte: dateStart, lte: dateEnd },
        status: { not: OrderStatus.CANCELLED },
      },
      select: {
        orderSource: true,
        total: true,
        subtotal: true,
        deliveryFee: true,
        commercialType: true,
        partyUnits: true,
      },
    })

    const agg = new Map<
      OrderSource,
      { count: number; total: number; subtotal: number; deliveryFee: number }
    >()
    for (const o of orders) {
      const src = o.orderSource
      const cur = agg.get(src) ?? { count: 0, total: 0, subtotal: 0, deliveryFee: 0 }
      cur.count += 1
      cur.total += o.total
      cur.subtotal += o.subtotal
      cur.deliveryFee += o.deliveryFee
      agg.set(src, cur)
    }

    const rows = Array.from(agg.entries()).map(([source, v]) => ({
      Canal: orderSourceLabel(source),
      Pedidos: v.count,
      Subtotal: Math.round(v.subtotal * 100) / 100,
      'Taxa entrega': Math.round(v.deliveryFee * 100) / 100,
      Total: Math.round(v.total * 100) / 100,
    }))

    const commercialAgg = new Map<string, { count: number; total: number; units: number }>()
    for (const o of orders) {
      const key = commercialTypeLabel(o.commercialType)
      const cur = commercialAgg.get(key) ?? { count: 0, total: 0, units: 0 }
      cur.count += 1
      cur.total += o.total
      cur.units += o.partyUnits ?? 0
      commercialAgg.set(key, cur)
    }
    const commercialRows = Array.from(commercialAgg.entries()).map(([tipo, v]) => ({
      Canal: tipo,
      Pedidos: v.count,
      Subtotal: '',
      'Taxa entrega': `Unidades festa: ${v.units}`,
      Total: Math.round(v.total * 100) / 100,
    }))

    const totalPedidos = orders.length
    const totalGeral = orders.reduce((s, o) => s + o.total, 0)
    const header: Record<string, unknown>[] = [
      {
        Canal: 'RESUMO POR CANAL',
        Pedidos: '',
        Subtotal: '',
        'Taxa entrega': '',
        Total: '',
      },
      {
        Canal: 'Total de pedidos (período)',
        Pedidos: totalPedidos,
        Subtotal: '',
        'Taxa entrega': '',
        Total: '',
      },
      {
        Canal: 'Faturamento total (período)',
        Pedidos: '',
        Subtotal: '',
        'Taxa entrega': '',
        Total: Math.round(totalGeral * 100) / 100,
      },
      { Canal: '', Pedidos: '', Subtotal: '', 'Taxa entrega': '', Total: '' },
    ]
    data = [
      ...header,
      ...rows.sort((a, b) => String(a.Canal).localeCompare(String(b.Canal))),
      { Canal: '', Pedidos: '', Subtotal: '', 'Taxa entrega': '', Total: '' },
      { Canal: 'RESUMO VAREJO X FESTA', Pedidos: '', Subtotal: '', 'Taxa entrega': '', Total: '' },
      ...commercialRows,
    ]
  }

  return data
}

export function rowsToXlsxBuffer(data: Record<string, unknown>[], sheetName = 'Relatório'): Buffer {
  const worksheet = XLSX.utils.json_to_sheet(data)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName)
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer
}
