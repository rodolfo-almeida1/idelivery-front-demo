import { getEffectiveTenantIdForLayout } from '@/lib/auth/impersonation'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma/client'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { formatCurrency } from '@/lib/utils/format'
import { PaymentMethod } from '@prisma/client'
import { netAmountAfterPlatformFee } from '@/lib/payments/platform-wallet'

function platformFeeLabel(
  pm: PaymentMethod | string | null,
  cardCheckoutMode: string | null | undefined
): string {
  if (pm === PaymentMethod.PIX) return 'PIX: taxa 1%'
  if (
    (pm === PaymentMethod.CREDIT_CARD || pm === PaymentMethod.DEBIT_CARD) &&
    String(cardCheckoutMode || '').toLowerCase() === 'online'
  ) {
    return 'cartão online: taxa 5%'
  }
  return 'crédito carteira'
}

export default async function TransactionsPage() {
  const tenantId = await getEffectiveTenantIdForLayout()
  if (!tenantId) redirect('/login')

  const [tenant, creditedOrders, withdrawals] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { balance: true },
    }),
    prisma.order.findMany({
      where: {
        tenantId,
        platformWalletCreditedAt: { not: null },
      },
      orderBy: { platformWalletCreditedAt: 'desc' },
      take: 100,
      select: {
        id: true,
        orderNumber: true,
        total: true,
        paymentMethod: true,
        cardCheckoutMode: true,
        platformWalletCreditedAt: true,
      },
    }),
    prisma.withdrawal.findMany({
      where: { tenantId },
      orderBy: { requestedAt: 'desc' },
      take: 100,
    }),
  ])

  const credits = creditedOrders.map((o) => ({
    type: 'credit' as const,
    date: o.platformWalletCreditedAt!,
    description: `Crédito pedido ${o.orderNumber} (${platformFeeLabel(o.paymentMethod, o.cardCheckoutMode)} já descontada)`,
    amount: netAmountAfterPlatformFee(o.total, o.paymentMethod, o.cardCheckoutMode),
    orderId: o.id,
  }))

  const debits = withdrawals.map((w) => ({
    type: 'debit' as const,
    date: w.requestedAt,
    description: `Saque #${w.id.slice(-6)}`,
    amount: -w.amount,
    withdrawalId: w.id,
  }))

  const transactions = [...credits, ...debits].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  )

  return (
    <div className="w-full">
      <div className="mb-4 md:mb-6 mobile-title-padding">
        <Link
          href="/withdrawals"
          className="inline-flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 mb-4"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para Saques
        </Link>
        <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 dark:text-white">
          Histórico de transações
        </h1>
        <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1">
          Créditos: pedidos no modo <strong>centralizado</strong> pagos em <strong>PIX</strong> (líquido após 1%) ou{' '}
          <strong>cartão online</strong> (líquido após 5%). Dinheiro, cartão na entrega ou conta MP própria do lojista
          não geram crédito aqui. Débitos: saques.
        </p>
      </div>

      <div className="mb-6 bg-white dark:bg-gray-800 rounded-xl p-4 border border-gray-100 dark:border-gray-700">
        <p className="text-sm text-gray-500 dark:text-gray-400">Saldo atual</p>
        <p className="text-2xl font-bold text-green-600 dark:text-green-400">
          {formatCurrency(tenant?.balance ?? 0)}
        </p>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 dark:text-gray-300">
                  Data
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 dark:text-gray-300">
                  Descrição
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-gray-700 dark:text-gray-300">
                  Valor
                </th>
              </tr>
            </thead>
            <tbody>
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-12 text-center text-gray-500 dark:text-gray-400">
                    Nenhuma transação ainda.
                  </td>
                </tr>
              ) : (
                transactions.map((t, i) => (
                  <tr
                    key={`${t.type}-${i}`}
                    className="border-b border-gray-100 dark:border-gray-700/50"
                  >
                    <td className="px-4 py-3 text-sm text-gray-600 dark:text-gray-400">
                      {new Date(t.date).toLocaleDateString('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-900 dark:text-white">
                      {t.description}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-medium ${
                        t.type === 'credit'
                          ? 'text-green-600 dark:text-green-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {t.type === 'credit' ? '+' : ''}
                      {formatCurrency(t.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
