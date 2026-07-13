import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import {
  CASH_REGISTER_PAYMENT_METHODS,
  roundMoney,
  type CashRegisterPaymentMethod,
} from '@/lib/cash-register/payment-details'
import { requireOpenCashShift } from '@/lib/cash-register/open-shift'
import { computeBalanceDue, sumComandaPayments } from '@/lib/presencial/comanda-billing'
import { computeComandaTotals } from '@/lib/presencial/comanda-service-fee'
import { requirePresencialComandasApi } from '@/lib/presencial/presencial-api-access'
import { loadComandaDetailForApi } from '@/lib/presencial/serialize-comanda-api'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requirePresencialComandasApi(request)
    if (!gate.ok) return gate.response

    const { id: comandaId } = await params
    const body = await request.json().catch(() => ({}))
    const amount = roundMoney(typeof body.amount === 'number' ? body.amount : parseFloat(String(body.amount ?? '')))
    const paymentMethod = body.paymentMethod as CashRegisterPaymentMethod

    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: 'Informe um valor maior que zero' }, { status: 400 })
    }
    if (!paymentMethod || !CASH_REGISTER_PAYMENT_METHODS.includes(paymentMethod)) {
      return NextResponse.json(
        { error: 'Forma de pagamento inválida (CASH, CREDIT_CARD, DEBIT_CARD, PIX ou ONLINE)' },
        { status: 400 }
      )
    }

    const notes =
      typeof body.notes === 'string' ? body.notes.trim().slice(0, 200) || null : null

    await prisma.$transaction(async (tx) => {
      const openShift = await requireOpenCashShift(tx, gate.access.tenantId)

      const comanda = await tx.comanda.findFirst({
        where: { id: comandaId, tenantId: gate.access.tenantId, status: 'OPEN' },
        include: {
          items: { select: { totalPrice: true } },
          payments: { select: { amount: true } },
        },
      })
      if (!comanda) throw new Error('COMANDA_NOT_OPEN')
      if (comanda.items.length === 0) throw new Error('EMPTY_COMANDA')

      const subtotal = roundMoney(comanda.items.reduce((s, i) => s + i.totalPrice, 0))
      const { total } = computeComandaTotals({
        subtotal,
        discount: comanda.discount,
        serviceFeePct: comanda.serviceFeePct,
      })
      const amountPaid = sumComandaPayments(comanda.payments)
      const balanceDue = computeBalanceDue(total, amountPaid)

      if (amount > balanceDue + 0.01) {
        throw new Error('AMOUNT_EXCEEDS_BALANCE')
      }

      await tx.comandaPayment.create({
        data: {
          comandaId,
          tenantId: gate.access.tenantId,
          amount,
          paymentMethod,
          notes,
          cashShiftId: openShift.id,
        },
      })
    })

    const comanda = await loadComandaDetailForApi(gate.access.tenantId, comandaId)
    if (!comanda) {
      return NextResponse.json({ error: 'Comanda não encontrada' }, { status: 404 })
    }
    return NextResponse.json({ comanda })
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'NO_OPEN_CASH_SHIFT') {
        return NextResponse.json(
          {
            error: 'Abra o caixa antes de registrar pagamentos.',
            code: 'NO_OPEN_CASH_SHIFT',
          },
          { status: 400 }
        )
      }
      if (error.message === 'COMANDA_NOT_OPEN') {
        return NextResponse.json({ error: 'Comanda não está aberta' }, { status: 409 })
      }
      if (error.message === 'EMPTY_COMANDA') {
        return NextResponse.json({ error: 'Comanda sem itens' }, { status: 400 })
      }
      if (error.message === 'AMOUNT_EXCEEDS_BALANCE') {
        return NextResponse.json(
          { error: 'Valor maior que o saldo em aberto' },
          { status: 400 }
        )
      }
    }
    console.error('Error registering comanda payment:', error)
    return NextResponse.json({ error: 'Erro ao registrar pagamento' }, { status: 500 })
  }
}
