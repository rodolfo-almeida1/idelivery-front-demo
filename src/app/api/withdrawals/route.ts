import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { createAuditLog } from '@/lib/utils/audit'
import { AuditAction } from '@prisma/client'
import { formatCurrency } from '@/lib/utils/format'
import { notifyMasterWithdrawalRequestWhatsApp } from '@/lib/admin/master-withdrawal-whatsapp-alert'

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const [tenant, withdrawals] = await Promise.all([
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { balance: true },
      }),
      prisma.withdrawal.findMany({
        where: { tenantId },
        orderBy: { requestedAt: 'desc' },
      }),
    ])

    return NextResponse.json({
      balance: tenant?.balance ?? 0,
      withdrawals,
    })
  } catch (error) {
    console.error('Error fetching withdrawals:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar saques' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const { amount, pixKey, pixKeyType, pixBeneficiaryTaxId } = body

    if (!amount || typeof amount !== 'number' || amount < 10) {
      return NextResponse.json(
        { error: 'Valor mínimo para saque é R$ 10,00' },
        { status: 400 }
      )
    }

    if (!pixKey || typeof pixKey !== 'string' || pixKey.trim().length < 5) {
      return NextResponse.json(
        { error: 'Informe uma chave PIX válida' },
        { status: 400 }
      )
    }

    const typeUpper = String(pixKeyType || 'CPF').toUpperCase()
    const needsBeneficiaryDoc = typeUpper === 'EMAIL' || typeUpper === 'PHONE' || typeUpper === 'RANDOM'
    const beneficiaryDigits =
      typeof pixBeneficiaryTaxId === 'string' ? pixBeneficiaryTaxId.replace(/\D/g, '') : ''
    if (needsBeneficiaryDoc && beneficiaryDigits.length !== 11 && beneficiaryDigits.length !== 14) {
      return NextResponse.json(
        {
          error:
            'Para chave e-mail, telefone ou aleatória, informe também o CPF ou CNPJ do titular da conta PIX.',
        },
        { status: 400 }
      )
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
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
          tenantId,
          amount,
          fee,
          netAmount,
          status: 'PENDING',
          pixKey: pixKey.trim(),
          pixKeyType: pixKeyType || 'CPF',
          ...(needsBeneficiaryDoc && beneficiaryDigits
            ? { pixBeneficiaryTaxId: beneficiaryDigits }
            : {}),
        },
        include: { tenant: { select: { name: true } } }
      }),
      prisma.tenant.update({
        where: { id: tenantId },
        data: { balance: { decrement: amount } },
      }),
    ])

    // Log de Auditoria: Solicitação de saque criada
    await createAuditLog({
      action: AuditAction.PAYMENT,
      entityType: 'WITHDRAWAL_REQUEST',
      entityId: withdrawal.id,
      tenantId,
      userId: session.user.id,
      notes: `Lojista '${withdrawal.tenant.name}' solicitou saque de ${formatCurrency(amount)}.`
    })

    void notifyMasterWithdrawalRequestWhatsApp({
      withdrawalId: withdrawal.id,
      tenantName: withdrawal.tenant.name,
      amount: withdrawal.amount,
      netAmount: withdrawal.netAmount,
      pixKey: withdrawal.pixKey || '',
      pixKeyType: withdrawal.pixKeyType,
      pixBeneficiaryTaxId: withdrawal.pixBeneficiaryTaxId,
    }).catch((err) => console.warn('[POST /api/withdrawals] master alert:', err))

    return NextResponse.json({ withdrawal })
  } catch (error) {
    console.error('Error creating withdrawal:', error)
    return NextResponse.json(
      { error: 'Erro ao solicitar saque' },
      { status: 500 }
    )
  }
}
