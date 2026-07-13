import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import { prisma } from '@/lib/prisma/client'
import { getAffiliateCommissionBalances, getAffiliatePayoutRules } from '@/lib/affiliate/balance'

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id || session.user.role !== 'AFFILIATE') {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }

  const userId = session.user.id

  const [balances, rules, payouts] = await Promise.all([
    getAffiliateCommissionBalances(userId),
    getAffiliatePayoutRules(),
    prisma.affiliatePayout.findMany({
      where: { affiliateUserId: userId },
      orderBy: { requestedAt: 'desc' },
      take: 50,
    }),
  ])

  return NextResponse.json({ balances, rules, payouts })
}

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id || session.user.role !== 'AFFILIATE') {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }

  const userId = session.user.id

  const body = await request.json().catch(() => ({}))
  const amount = typeof body.amount === 'number' ? body.amount : Number(body.amount)
  const pixKey = typeof body.pixKey === 'string' ? body.pixKey.trim() : ''
  const pixKeyType = typeof body.pixKeyType === 'string' ? body.pixKeyType.trim() : 'EMAIL'

  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: 'Informe um valor válido' }, { status: 400 })
  }

  if (pixKey.length < 5) {
    return NextResponse.json({ error: 'Informe uma chave PIX válida' }, { status: 400 })
  }

  try {
    const payout = await prisma.$transaction(async (tx) => {
      const pendingCount = await tx.affiliatePayout.count({
        where: { affiliateUserId: userId, status: 'PENDING' },
      })
      if (pendingCount > 0) {
        throw new Error('Já existe um saque pendente. Aguarde a análise.')
      }

      const [accrued, paid, pendingSum] = await Promise.all([
        tx.affiliateAccrual.aggregate({
          where: { affiliateUserId: userId },
          _sum: { commissionAmountBrl: true },
        }),
        tx.affiliatePayout.aggregate({
          where: { affiliateUserId: userId, status: 'COMPLETED' },
          _sum: { netAmount: true },
        }),
        tx.affiliatePayout.aggregate({
          where: { affiliateUserId: userId, status: 'PENDING' },
          _sum: { amount: true },
        }),
      ])

      const totalAccrued = accrued._sum.commissionAmountBrl ?? 0
      const totalPaid = paid._sum.netAmount ?? 0
      const pendingHold = pendingSum._sum.amount ?? 0
      const available = Math.max(0, totalAccrued - totalPaid - pendingHold)

      const gs = await tx.globalSettings.findUnique({
        where: { key: 'global' },
        select: { affiliateMinPayoutBrl: true, affiliatePayoutFeeBrl: true },
      })
      const minPayout = gs?.affiliateMinPayoutBrl ?? 50
      const fee = gs?.affiliatePayoutFeeBrl ?? 0

      if (amount < minPayout) {
        throw new Error(`Valor mínimo para saque: R$ ${minPayout.toFixed(2)}`)
      }

      if (amount > available + 1e-6) {
        throw new Error(`Saldo disponível insuficiente. Disponível: R$ ${available.toFixed(2)}`)
      }

      const netAmount = Math.max(0, amount - fee)

      if (netAmount <= 0) {
        throw new Error('O valor líquido após taxa deve ser maior que zero.')
      }

      return tx.affiliatePayout.create({
        data: {
          affiliateUserId: userId,
          amount,
          fee,
          netAmount,
          status: 'PENDING',
          pixKey,
          pixKeyType: pixKeyType || 'EMAIL',
        },
      })
    })

    return NextResponse.json({ payout })
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Erro ao solicitar saque'
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}
