import Link from 'next/link'
import { prisma } from '@/lib/prisma/client'
import { formatCurrency } from '@/lib/utils/format'
import { Download } from 'lucide-react'
import { AffiliatePayoutsPanel } from '@/components/admin/AffiliatePayoutsPanel'
import { groupWithdrawalsByTenant } from '@/lib/admin/group-financeiro-withdrawals'
import { GroupedTenantWithdrawals } from '@/components/admin/GroupedFinanceiroWithdrawals'
import { MasterWithdrawalWhatsAppAlertSettings } from '@/components/admin/MasterWithdrawalWhatsAppAlertSettings'

type Aba = 'lojistas' | 'afiliados'

export default async function AdminWithdrawalsPage({
  searchParams,
}: {
  searchParams: { aba?: string; status?: string; dateFrom?: string; dateTo?: string }
}) {
  const aba: Aba = searchParams.aba === 'afiliados' ? 'afiliados' : 'lojistas'
  const statusFilter = searchParams.status ?? ''
  const dateFrom = searchParams.dateFrom ?? ''
  const dateTo = searchParams.dateTo ?? ''

  const where: Record<string, unknown> = {}
  if (statusFilter) where.status = statusFilter
  if (dateFrom) (where as any).requestedAt = { ...((where as any).requestedAt ?? {}), gte: new Date(dateFrom) }
  if (dateTo) (where as any).requestedAt = { ...((where as any).requestedAt ?? {}), lte: new Date(dateTo + 'T23:59:59Z') }

  const withdrawals =
    aba === 'lojistas'
      ? await prisma.withdrawal.findMany({
          where: where as any,
          include: { tenant: { select: { name: true } } },
          orderBy: { requestedAt: 'desc' },
        })
      : []

  const allWithdrawals = aba === 'lojistas'
    ? await prisma.withdrawal.aggregate({ _sum: { amount: true, netAmount: true }, _count: { _all: true } })
    : null

  const pendingAmount =
    aba === 'lojistas' ? withdrawals.filter((w) => w.status === 'PENDING').reduce((sum, w) => sum + w.amount, 0) : 0
  const approvedAmountTotal = allWithdrawals?._sum?.netAmount ?? 0
  const totalWithdrawalsCount = allWithdrawals?._count?._all ?? 0

  const tenantGroups =
    aba === 'lojistas'
      ? groupWithdrawalsByTenant(withdrawals).map((g) => ({
          tenantId: g.tenantId,
          tenantName: g.tenantName,
          rows: g.items.map((w) => ({
            id: w.id,
            requestedAt: w.requestedAt.toISOString(),
            netAmount: w.netAmount,
            fee: w.fee,
            pixKey: w.pixKey,
            pixKeyType: w.pixKeyType,
            status: w.status,
          })),
        }))
      : []

  const tabBase =
    'inline-flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-sm font-semibold border-b-2 -mb-px transition-colors'
  const tabActive = 'border-blue-600 text-blue-600 dark:text-blue-400 bg-white dark:bg-slate-900'
  const tabInactive =
    'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600'

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">Financeiro — Saques</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">
            Gerencie solicitações de repasse para lojistas e para afiliados. Cada lojista ou afiliado aparece numa
            linha: clique para expandir o histórico de saques (sempre do mais recente para o mais antigo). Quem teve o
            pedido mais recente aparece primeiro na lista.
          </p>
        </div>
      </div>

      <MasterWithdrawalWhatsAppAlertSettings />

      <div className="border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-1">
        <Link href="/admin/withdrawals" className={`${tabBase} ${aba === 'lojistas' ? tabActive : tabInactive}`}>
          Saques lojistas
        </Link>
        <Link
          href="/admin/withdrawals?aba=afiliados"
          className={`${tabBase} ${aba === 'afiliados' ? tabActive : tabInactive}`}
        >
          Saques afiliados
        </Link>
      </div>

      {aba === 'lojistas' ? (
        <>
          {/* Resumo financeiro */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-amber-50 dark:bg-amber-900/20 px-4 py-3 rounded-xl border border-amber-100 dark:border-amber-800">
              <p className="text-[10px] text-amber-600 dark:text-amber-400 font-bold uppercase">Aguardando Aprovação</p>
              <p className="text-xl font-bold text-amber-700 dark:text-amber-300">{formatCurrency(pendingAmount)}</p>
            </div>
            <div className="bg-green-50 dark:bg-green-900/20 px-4 py-3 rounded-xl border border-green-100 dark:border-green-800">
              <p className="text-[10px] text-green-600 dark:text-green-400 font-bold uppercase">Total Pago (todos)</p>
              <p className="text-xl font-bold text-green-700 dark:text-green-300">{formatCurrency(approvedAmountTotal)}</p>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800/50 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700">
              <p className="text-[10px] text-slate-500 font-bold uppercase">Total de Solicitações</p>
              <p className="text-xl font-bold text-slate-700 dark:text-slate-300">{totalWithdrawalsCount}</p>
            </div>
          </div>

          {/* Filtros */}
          <form className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input type="hidden" name="aba" value="lojistas" />
            <select name="status" defaultValue={statusFilter}
              className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:ring-2 focus:ring-blue-500 outline-none">
              <option value="">Todos os status</option>
              <option value="PENDING">Pendente</option>
              <option value="APPROVED">Aprovado</option>
              <option value="REJECTED">Rejeitado</option>
            </select>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">De</label>
              <input name="dateFrom" type="date" defaultValue={dateFrom}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">Até</label>
              <input name="dateTo" type="date" defaultValue={dateTo}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
            </div>
            <div className="flex items-end gap-2">
              <Link href="/admin/withdrawals" className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm hover:bg-slate-50 dark:hover:bg-slate-800">
                Limpar
              </Link>
              <button type="submit" className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold">
                Filtrar
              </button>
              <a href="/api/admin/export?kind=withdrawals"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800">
                <Download className="h-4 w-4" />
                CSV
              </a>
            </div>
          </form>

          <GroupedTenantWithdrawals groups={tenantGroups} />
        </>
      ) : (
        <div className="space-y-6">
          <AffiliatePayoutsPanel />
        </div>
      )}
    </div>
  )
}
