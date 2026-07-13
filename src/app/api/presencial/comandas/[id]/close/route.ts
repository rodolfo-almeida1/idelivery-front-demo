import { NextRequest, NextResponse } from 'next/server'
import { OrderSource, OrderStatus, OrderType, Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import {
  CASH_REGISTER_PAYMENT_METHODS,
  parsePaymentDetails,
  roundMoney,
  type CashRegisterPaymentMethod,
} from '@/lib/cash-register/payment-details'
import { requireOpenCashShift } from '@/lib/cash-register/open-shift'
import { PRESENCIAL_COMANDA_ORDER_PREFIX } from '@/lib/cash-register/presencial-order'
import { sumComandaPayments, computeBalanceDue } from '@/lib/presencial/comanda-billing'
import {
  computeComandaTotals,
  normalizeServiceFeePct,
} from '@/lib/presencial/comanda-service-fee'
import { closePresencialKitchenOrdersForComanda } from '@/lib/presencial/presencial-kitchen-order'
import { requirePresencialComandasApi } from '@/lib/presencial/presencial-api-access'
import { deductStockForOrder, validateStockForOrderLines } from '@/lib/inventory/stock-service'

type PaymentMethodValue = CashRegisterPaymentMethod

async function getNextOrderNumber(tx: Prisma.TransactionClient, tenantId: string): Promise<string> {
  const last = await tx.order.findFirst({
    where: { tenantId },
    orderBy: { createdAt: 'desc' },
    select: { orderNumber: true },
  })
  const num = last?.orderNumber ? parseInt(last.orderNumber.replace(/\D/g, ''), 10) || 0 : 0
  return String(num + 1).padStart(4, '0')
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requirePresencialComandasApi(request)
    if (!gate.ok) return gate.response

    const { id: comandaId } = await params
    const comanda = await prisma.comanda.findFirst({
      where: { id: comandaId, tenantId: gate.access.tenantId },
    })
    if (!comanda) {
      return NextResponse.json({ error: 'Comanda não encontrada' }, { status: 404 })
    }
    if (comanda.status === 'CLOSED') {
      return NextResponse.json({ error: 'Comanda já está fechada' }, { status: 400 })
    }

    const body = await request.json().catch(() => ({}))
    const { paymentMethod, discount, serviceFeePct: serviceFeePctBody } = body
    const paymentDetails = parsePaymentDetails(body.paymentDetails)

    const paymentMethodValue =
      paymentMethod && CASH_REGISTER_PAYMENT_METHODS.includes(paymentMethod as PaymentMethodValue)
        ? (paymentMethod as PaymentMethodValue)
        : undefined

    const discountValue = typeof discount === 'number' ? roundMoney(Math.max(0, discount)) : comanda.discount

    const closedAt = new Date()

    const updated = await prisma.$transaction(
      async (tx) => {
        const openShift = await requireOpenCashShift(tx, gate.access.tenantId)

        const fresh = await tx.comanda.findFirst({
          where: { id: comandaId, tenantId: gate.access.tenantId, status: 'OPEN' },
          include: {
            mesa: { select: { name: true } },
            items: {
              select: {
                productId: true,
                quantity: true,
                unitPrice: true,
                totalPrice: true,
                notes: true,
              },
            },
            payments: true,
          },
        })
        if (!fresh) throw new Error('COMANDA_NOT_OPEN')
        if (fresh.items.length === 0) throw new Error('EMPTY_COMANDA')

        const subtotal = roundMoney(fresh.items.reduce((s, i) => s + i.totalPrice, 0))
        if (discountValue > subtotal) throw new Error('DISCOUNT_TOO_HIGH')
        const feePct =
          serviceFeePctBody !== undefined
            ? normalizeServiceFeePct(serviceFeePctBody)
            : fresh.serviceFeePct
        const { serviceFeeAmt, total: totalValue } = computeComandaTotals({
          subtotal,
          discount: discountValue,
          serviceFeePct: feePct,
        })

        const amountPaidBefore = sumComandaPayments(fresh.payments)
        const balanceDue = computeBalanceDue(totalValue, amountPaidBefore)

        if (balanceDue > 0.01) {
          if (paymentDetails) {
            const finalPaid = roundMoney(paymentDetails.reduce((sum, row) => sum + row.amount, 0))
            if (Math.abs(finalPaid - balanceDue) > 0.01) throw new Error('PAYMENT_TOTAL_MISMATCH')
            for (const row of paymentDetails) {
              if (row.amount <= 0) continue
              await tx.comandaPayment.create({
                data: {
                  comandaId,
                  tenantId: gate.access.tenantId,
                  amount: roundMoney(row.amount),
                  paymentMethod: row.method,
                  cashShiftId: openShift.id,
                },
              })
            }
          } else if (paymentMethodValue) {
            await tx.comandaPayment.create({
              data: {
                comandaId,
                tenantId: gate.access.tenantId,
                amount: balanceDue,
                paymentMethod: paymentMethodValue,
                cashShiftId: openShift.id,
              },
            })
          } else {
            throw new Error('PAYMENT_REQUIRED')
          }
        } else if (paymentDetails || paymentMethodValue) {
          throw new Error('ALREADY_PAID')
        }

        const closeResult = await tx.comanda.updateMany({
          where: { id: comandaId, tenantId: gate.access.tenantId, status: 'OPEN' },
          data: {
            status: 'CLOSED',
            subtotal,
            discount: discountValue,
            serviceFeePct: feePct,
            serviceFeeAmt,
            total: totalValue,
            closedAt,
            paymentMethod: paymentDetails ? paymentDetails[0]?.method : paymentMethodValue,
            paymentMethodDetails: paymentDetails ? JSON.stringify(paymentDetails) : null,
            cashShiftId: openShift.id,
          },
        })
        if (closeResult.count !== 1) throw new Error('COMANDA_NOT_OPEN')

        if (fresh.mesaId) {
          const remainingOpen = await tx.comanda.count({
            where: {
              tenantId: gate.access.tenantId,
              mesaId: fresh.mesaId,
              status: 'OPEN',
            },
          })
          if (remainingOpen === 0) {
            await tx.mesa.updateMany({
              where: { id: fresh.mesaId, tenantId: gate.access.tenantId },
              data: { status: 'FREE' },
            })
          }
        }

        await closePresencialKitchenOrdersForComanda(tx, gate.access.tenantId, comandaId)

        const externalOrderId = `${PRESENCIAL_COMANDA_ORDER_PREFIX}${comandaId}`
        const existingOrder = await tx.order.findUnique({
          where: { tenantId_externalOrderId: { tenantId: gate.access.tenantId, externalOrderId } },
          select: { id: true },
        })
        if (!existingOrder) {
          const stockLines = fresh.items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
          }))
          const stockCheck = await validateStockForOrderLines(tx, gate.access.tenantId, stockLines)
          if (!stockCheck.ok) throw new Error(`STOCK:${stockCheck.error}`)

          const orderNumber = await getNextOrderNumber(tx, gate.access.tenantId)
          const createdOrder = await tx.order.create({
            data: {
              tenantId: gate.access.tenantId,
              cashShiftId: openShift.id,
              orderNumber,
              status: OrderStatus.DELIVERED,
              type: OrderType.DINE_IN,
              orderSource: OrderSource.PRESENCIAL,
              externalOrderId,
              externalPayload: {
                comandaId,
                mesaId: fresh.mesaId,
                mesaName: fresh.mesa?.name ?? null,
                paymentDetails,
              },
              subtotal,
              deliveryFee: 0,
              discount: discountValue,
              total: totalValue,
              customerName: fresh.mesa?.name ? `Mesa ${fresh.mesa.name}` : 'Balcão',
              paymentMethod: paymentDetails ? paymentDetails[0]?.method : paymentMethodValue,
              paymentStatus: 'paid',
              internalNotes:
                serviceFeeAmt > 0 && feePct != null
                  ? `Comanda presencial ${comandaId}. Taxa de serviço ${feePct}%: R$ ${serviceFeeAmt.toFixed(2)}`
                  : `Gerado automaticamente ao fechar a comanda presencial ${comandaId}.`,
              deliveredAt: closedAt,
              items: {
                create: fresh.items.map((item) => ({
                  productId: item.productId,
                  quantity: item.quantity,
                  unitPrice: item.unitPrice,
                  totalPrice: item.totalPrice,
                  notes: item.notes,
                })),
              },
            },
            select: { id: true },
          })
          await deductStockForOrder(tx, {
            tenantId: gate.access.tenantId,
            orderId: createdOrder.id,
            items: fresh.items.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
            })),
          })
        }

        return tx.comanda.findUnique({
          where: { id: comandaId },
          include: {
            mesa: { select: { id: true, name: true, status: true } },
          },
        })
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )

    return NextResponse.json({ comanda: updated })
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.startsWith('STOCK:')) {
        return NextResponse.json({ error: error.message.slice(6) }, { status: 400 })
      }
      if (error.message === 'NO_OPEN_CASH_SHIFT') {
        return NextResponse.json(
          {
            error: 'Abra o caixa antes de fechar comandas. Vá em Caixa ou no Dashboard.',
            code: 'NO_OPEN_CASH_SHIFT',
          },
          { status: 400 }
        )
      }
      if (error.message === 'COMANDA_NOT_OPEN') {
        return NextResponse.json({ error: 'Comanda já está fechada ou não foi encontrada' }, { status: 409 })
      }
      if (error.message === 'EMPTY_COMANDA') {
        return NextResponse.json({ error: 'Não é possível fechar comanda sem itens' }, { status: 400 })
      }
      if (error.message === 'DISCOUNT_TOO_HIGH') {
        return NextResponse.json({ error: 'Desconto não pode ser maior que o subtotal' }, { status: 400 })
      }
      if (error.message === 'PAYMENT_TOTAL_MISMATCH') {
        return NextResponse.json(
          { error: 'A soma dos pagamentos deve bater com o saldo restante da comanda' },
          { status: 400 }
        )
      }
      if (error.message === 'PAYMENT_REQUIRED') {
        return NextResponse.json({ error: 'Informe o pagamento do saldo restante' }, { status: 400 })
      }
      if (error.message === 'ALREADY_PAID') {
        return NextResponse.json(
          { error: 'Comanda já quitada — confirme o fechamento sem novo pagamento' },
          { status: 400 }
        )
      }
    }
    if (typeof error === 'object' && error && 'code' in error && (error as { code?: string }).code === 'P2034') {
      return NextResponse.json({ error: 'A comanda foi alterada ao mesmo tempo. Atualize e tente novamente.' }, { status: 409 })
    }
    console.error('Error closing comanda:', error)
    return NextResponse.json({ error: 'Erro ao fechar comanda' }, { status: 500 })
  }
}
