'use client'

import { useState } from 'react'
import { ChevronDown, Clock, CheckCircle2, XCircle, Calendar } from 'lucide-react'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import { WithdrawalActions } from '@/components/admin/WithdrawalActions'
import { AffiliatePayoutActions } from '@/components/admin/AffiliatePayoutActions'

export type TenantWithdrawalRowProps = {
  id: string
  requestedAt: string
  netAmount: number
  fee: number
  pixKey: string | null
  pixKeyType: string | null
  status: string
}

export type TenantGroupProps = {
  tenantId: string
  tenantName: string
  rows: TenantWithdrawalRowProps[]
}

export type AffiliatePayoutRowProps = {
  id: string
  requestedAt: string
  amount: number
  fee: number
  netAmount: number
  pixKey: string | null
  pixKeyType: string | null
  status: string
}

export type AffiliateGroupProps = {
  userId: string
  name: string
  email: string
  rows: AffiliatePayoutRowProps[]
}

function statusBadge(status: string) {
  const cls =
    status === 'COMPLETED'
      ? 'bg-green-100 text-green-700 dark:bg-green-900/30'
      : status === 'PENDING'
        ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30'
        : 'bg-red-100 text-red-700 dark:bg-red-900/30'
  const label = status === 'PENDING' ? 'Pendente' : status === 'COMPLETED' ? 'Pago' : 'Rejeitado'
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${cls}`}
    >
      {status === 'PENDING' && <Clock className="h-3 w-3" />}
      {status === 'COMPLETED' && <CheckCircle2 className="h-3 w-3" />}
      {status === 'REJECTED' && <XCircle className="h-3 w-3" />}
      {label}
    </span>
  )
}

export function GroupedTenantWithdrawals({ groups }: { groups: TenantGroupProps[] }) {
  if (groups.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-12 text-center text-slate-500">
        Nenhuma solicitação de saque encontrada.
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {groups.map((g) => (
        <TenantWithdrawalGroup key={g.tenantId} group={g} />
      ))}
    </div>
  )
}

function TenantWithdrawalGroup({ group }: { group: TenantGroupProps }) {
  const [open, setOpen] = useState(false)
  const pending = group.rows.filter((r) => r.status === 'PENDING').length
  const lastIso = group.rows[0]?.requestedAt

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-3 px-4 py-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
      >
        <ChevronDown
          className={`h-5 w-5 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden
        />
        <div className="flex-1 min-w-0">
          <div className="font-bold text-slate-900 dark:text-white truncate">{group.tenantName}</div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3 shrink-0" />
              {lastIso ? `Último pedido: ${formatDateTime(lastIso)}` : '—'}
            </span>
            <span>·</span>
            <span>
              {group.rows.length} {group.rows.length === 1 ? 'saque' : 'saques'}
            </span>
            {pending > 0 && (
              <>
                <span>·</span>
                <span className="text-amber-600 dark:text-amber-400 font-semibold">{pending} pendente(s)</span>
              </>
            )}
          </div>
        </div>
      </button>
      {open && (
        <div className="border-t border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50">
              <tr>
                <th className="px-4 py-3 text-left text-[10px] font-semibold text-slate-500 uppercase">Data</th>
                <th className="px-4 py-3 text-left text-[10px] font-semibold text-slate-500 uppercase">Valor / Taxa</th>
                <th className="px-4 py-3 text-left text-[10px] font-semibold text-slate-500 uppercase">PIX</th>
                <th className="px-4 py-3 text-left text-[10px] font-semibold text-slate-500 uppercase">Status</th>
                <th className="px-4 py-3 text-right text-[10px] font-semibold text-slate-500 uppercase">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {group.rows.map((w) => (
                <tr key={w.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                    {formatDateTime(w.requestedAt)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="font-semibold text-slate-900 dark:text-white">{formatCurrency(w.netAmount)}</div>
                    <div className="text-[10px] text-slate-500">Taxa: {formatCurrency(w.fee)}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-xs text-slate-700 dark:text-slate-300">{w.pixKey || '—'}</div>
                    <div className="text-[10px] text-slate-500 uppercase">{w.pixKeyType || '—'}</div>
                  </td>
                  <td className="px-4 py-3">{statusBadge(w.status)}</td>
                  <td className="px-4 py-3 text-right">
                    <WithdrawalActions withdrawalId={w.id} status={w.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export function GroupedAffiliatePayouts({ groups }: { groups: AffiliateGroupProps[] }) {
  if (groups.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-12 text-center text-slate-500">
        Nenhum pedido de saque de afiliado.
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {groups.map((g) => (
        <AffiliatePayoutGroup key={g.userId} group={g} />
      ))}
    </div>
  )
}

function AffiliatePayoutGroup({ group }: { group: AffiliateGroupProps }) {
  const [open, setOpen] = useState(false)
  const pending = group.rows.filter((r) => r.status === 'PENDING').length
  const pendingNet = group.rows.filter((r) => r.status === 'PENDING').reduce((s, r) => s + r.netAmount, 0)
  const lastIso = group.rows[0]?.requestedAt

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-3 px-4 py-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
      >
        <ChevronDown
          className={`h-5 w-5 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden
        />
        <div className="flex-1 min-w-0">
          <div className="font-bold text-slate-900 dark:text-white truncate">{group.name}</div>
          <div className="text-[11px] text-slate-500 truncate">{group.email}</div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3 shrink-0" />
              {lastIso ? `Último pedido: ${formatDateTime(lastIso)}` : '—'}
            </span>
            <span>·</span>
            <span>
              {group.rows.length} {group.rows.length === 1 ? 'saque' : 'saques'}
            </span>
            {pending > 0 && (
              <>
                <span>·</span>
                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                  {pending} pendente(s) · {formatCurrency(pendingNet)}
                </span>
              </>
            )}
          </div>
        </div>
      </button>
      {open && (
        <div className="border-t border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50">
              <tr>
                <th className="px-4 py-3 text-left text-[10px] font-semibold text-slate-500 uppercase">Data</th>
                <th className="px-4 py-3 text-left text-[10px] font-semibold text-slate-500 uppercase">Valores</th>
                <th className="px-4 py-3 text-left text-[10px] font-semibold text-slate-500 uppercase">PIX</th>
                <th className="px-4 py-3 text-left text-[10px] font-semibold text-slate-500 uppercase">Status</th>
                <th className="px-4 py-3 text-right text-[10px] font-semibold text-slate-500 uppercase">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {group.rows.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                    {formatDateTime(p.requestedAt)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="font-semibold text-slate-900 dark:text-white">{formatCurrency(p.netAmount)}</div>
                    <div className="text-[10px] text-slate-500">
                      Bruto {formatCurrency(p.amount)} · Taxa {formatCurrency(p.fee)}
                    </div>
                  </td>
                  <td className="px-4 py-3 max-w-[200px]">
                    <div className="text-[10px] text-slate-500">{p.pixKeyType || '—'} ·</div>
                    <div className="text-xs text-slate-700 dark:text-slate-300 truncate">{p.pixKey || '—'}</div>
                  </td>
                  <td className="px-4 py-3">{statusBadge(p.status)}</td>
                  <td className="px-4 py-3 text-right">
                    <AffiliatePayoutActions payoutId={p.id} status={p.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
