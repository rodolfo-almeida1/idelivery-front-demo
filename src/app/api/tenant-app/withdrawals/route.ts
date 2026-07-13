import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'
import { createAuditLog } from '@/lib/utils/audit'
import { AuditAction } from '@prisma/client'
import { formatCurrency } from '@/lib/utils/format'
import { notifyMasterWithdrawalRequestWhatsApp } from '@/lib/admin/master-withdrawal-whatsapp-alert'

export async function GET(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const [tenant, withdrawals] = await Promise.all([
      prisma.tenant.findUnique({
        where: { id: auth.tenantId },
        select: { balance: true },
      }),
      prisma.withdrawal.findMany({
        where: { tenantId: auth.tenantId },
        orderBy: { requestedAt: 'desc' },
      }),
    ])

    return NextResponse.json({
      balance: tenant?.balance ?? 0,
      withdrawals,
    })
  } catch (e) {
    console.error('[GET /api/tenant-app/withdrawals]', e)
    return NextResponse.json({ error: 'Erro ao buscar saques' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const body = await request.json()
    const { amount, pixKey, pixKeyType } = body

    if (!amount || typeof amount !== 'number' || amount < 10) {
      return NextResponse.json({ error: 'Valor mínimo para saque é R$ 10,00' }, { status: 400 })
    }

    if (!pixKey || typeof pixKey !== 'string' || pixKey.trim().length < 5) {
      return NextResponse.json({ error: 'Informe uma chave PIX válida' }, { status: 400 })
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: auth.tenantId },
      select: { balance: true },
    })
    const balance = tenant?.balance ?? 0
    if (balance < amount) {
      return NextResponse.json(
        { error: `Saldo insuficiente. Disponível: R$ ${balance.toFixed(2)}` },
        { status: 400 }
      )
    }

    const fee = 0
    const netAmount = amount

    const [withdrawal] = await prisma.$transaction([
      prisma.withdrawal.create({
        data: {
          tenantId: auth.tenantId,
          amount,
          fee,
          netAmount,
          status: 'PENDING',
          pixKey: pixKey.trim(),
          pixKeyType: pixKeyType || 'CPF',
        },
        include: { tenant: { select: { name: true } } },
      }),
      prisma.tenant.update({
        where: { id: auth.tenantId },
        data: { balance: { decrement: amount } },
      }),
    ])

    await createAuditLog({
      action: AuditAction.PAYMENT,
      entityType: 'WITHDRAWAL_REQUEST',
      entityId: withdrawal.id,
      tenantId: auth.tenantId,
      userId: auth.userId,
      notes: `Lojista '${withdrawal.tenant.name}' solicitou saque de ${formatCurrency(amount)} (app).`,
    })

    void notifyMasterWithdrawalRequestWhatsApp({
      withdrawalId: withdrawal.id,
      tenantName: withdrawal.tenant.name,
      amount: withdrawal.amount,
      netAmount: withdrawal.netAmount,
      pixKey: withdrawal.pixKey || '',
      pixKeyType: withdrawal.pixKeyType,
      pixBeneficiaryTaxId: withdrawal.pixBeneficiaryTaxId,
    }).catch((err) => console.warn('[POST /api/tenant-app/withdrawals] master alert:', err))

    return NextResponse.json({ withdrawal })
  } catch (e) {
    console.error('[POST /api/tenant-app/withdrawals]', e)
    return NextResponse.json({ error: 'Erro ao solicitar saque' }, { status: 500 })
  }
}
