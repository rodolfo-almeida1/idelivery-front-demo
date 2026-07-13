'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ExternalLink, Eye, X } from 'lucide-react'
import { toast } from 'sonner'
import { AffiliateCommissionEditor } from '@/components/admin/AffiliateCommissionEditor'
import { AffiliateActiveToggle } from '@/components/admin/AffiliateActiveToggle'
import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils/format'

type ReferralRow = {
  id: string
  name: string
  slug: string
  status: string
  subscriptionPlan: string
  createdAt: Date | string
}

type AccrualRow = {
  id: string
  source: string
  commissionAmountBrl: number
  createdAt: Date | string
}

type PayoutRow = {
  id: string
  status: string
  amount: number
  netAmount: number
  requestedAt: Date | string
}

type ApplicationRow = {
  id: string
  fullName: string
  instagramHandle: string
  whatsapp: string
  status: string
  createdAt: Date | string
  notes?: string | null
}

export function AffiliateDetailsModal(props: {
  profileId: string
  userRole: string
  referralCount: number
  affiliate: {
    name: string | null
    email: string
    phone: string | null
    code: string
    commissionPercent: number
    isActive: boolean
    createdAt: Date | string
    notes?: string | null
    referralCount: number
    activeTenants: number
    accruedTotal: number
    paidTotal: number
    pendingPayouts: number
    pendingPayoutAmount: number
    recentReferrals: ReferralRow[]
    recentAccruals: AccrualRow[]
    recentPayouts: PayoutRow[]
    linkedApplications: ApplicationRow[]
  }
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [notes, setNotes] = useState(props.affiliate.notes || '')
  const [savingNotes, setSavingNotes] = useState(false)
  const [promoting, setPromoting] = useState(false)
  const a = props.affiliate
  const isTenantOwnerPartner = props.userRole !== 'AFFILIATE'
  const fullCodeUrl = useMemo(() => `https://painel.idelivery.app/?ref=${a.code}`, [a.code])

  useEffect(() => {
    if (open) setNotes(props.affiliate.notes || '')
  }, [open, props.affiliate.notes])

  async function promoteToCommercial() {
    setPromoting(true)
    try {
      const res = await fetch(`/api/admin/affiliates/${props.profileId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ promoteToCommercial: true }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || 'Erro ao promover parceiro')
        return
      }
      toast.success('Conta promovida a parceiro comercial oficial')
      router.refresh()
    } catch {
      toast.error('Erro de rede')
    } finally {
      setPromoting(false)
    }
  }

  async function saveNotes() {
    setSavingNotes(true)
    try {
      const res = await fetch(`/api/admin/affiliates/${props.profileId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: notes.trim() || null }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || 'Erro ao salvar notas')
        return
      }
      toast.success('Notas atualizadas')
      router.refresh()
    } catch {
      toast.error('Erro de rede')
    } finally {
      setSavingNotes(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        <Eye className="h-3.5 w-3.5" />
        Detalhes
      </button>

      {open ? (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-5xl rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {a.name || 'Afiliado sem nome'} — visão completa
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{a.email}</p>
                {isTenantOwnerPartner ? (
                  <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                    Conta de lojista usada em teste — {props.referralCount} indicação(ões) ativas como parceiro.
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[80vh] overflow-y-auto p-5 space-y-6">
              <div className="grid gap-3 md:grid-cols-4">
                <InfoCard label="WhatsApp" value={a.phone || 'Não informado'} />
                <InfoCard label="Código" value={a.code} mono />
                <InfoCard label="Provisionado" value={formatCurrency(a.accruedTotal)} />
                <InfoCard label="Pago" value={formatCurrency(a.paidTotal)} />
                <InfoCard label="Saques pendentes" value={`${a.pendingPayouts} (${formatCurrency(a.pendingPayoutAmount)})`} />
                <InfoCard label="Criado em" value={formatDate(a.createdAt)} />
              </div>

              {isTenantOwnerPartner ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/50 dark:bg-amber-950/30">
                  <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                    Tornar parceiro comercial oficial
                  </p>
                  <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">
                    Converte o login para o painel de afiliado (<code>/afiliado</code>) sem perder o código nem as indicações.
                    A loja de teste continua vinculada à conta, mas o acesso principal passa a ser de parceiro.
                  </p>
                  <button
                    type="button"
                    disabled={promoting}
                    onClick={promoteToCommercial}
                    className="mt-3 rounded-xl bg-amber-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50 hover:bg-amber-800"
                  >
                    {promoting ? 'Promovendo…' : 'Promover a parceiro comercial'}
                  </button>
                </div>
              ) : null}

              <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Configuração do parceiro</p>
                <div className="mt-4 flex flex-wrap items-center gap-4">
                  <div>
                    <p className="mb-2 text-xs font-semibold text-slate-500">% Comissão</p>
                    <AffiliateCommissionEditor
                      profileId={props.profileId}
                      initialPercent={a.commissionPercent}
                    />
                  </div>
                  <div>
                    <p className="mb-2 text-xs font-semibold text-slate-500">Status</p>
                    <AffiliateActiveToggle profileId={props.profileId} initialActive={a.isActive} />
                  </div>
                </div>
                <div className="mt-4">
                  <p className="mb-2 text-xs font-semibold text-slate-500">Notas internas</p>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={3}
                    placeholder="Observações comerciais sobre este parceiro…"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={savingNotes}
                    onClick={saveNotes}
                    className="mt-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50 dark:bg-slate-700"
                  >
                    {savingNotes ? 'Salvando…' : 'Salvar notas'}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Link de indicação</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <code className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {fullCodeUrl}
                  </code>
                  <a
                    href={fullCodeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 dark:border-blue-900/50 dark:text-blue-300 dark:hover:bg-blue-900/20"
                  >
                    Abrir
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>

              <SectionTable
                title="Solicitações públicas vinculadas"
                empty="Nenhuma solicitação pública vinculada a este afiliado."
                columns={['Nome', 'Instagram', 'WhatsApp', 'Status', 'Data']}
                rows={a.linkedApplications.map((item) => [
                  item.fullName,
                  `@${item.instagramHandle}`,
                  item.whatsapp,
                  item.status,
                  formatDateTime(item.createdAt),
                ])}
              />

              <SectionTable
                title={`Lojas indicadas (${a.referralCount})`}
                empty="Sem lojas indicadas até o momento."
                columns={['Loja', 'Slug', 'Plano', 'Status', 'Criada em']}
                rows={a.recentReferrals.map((item) => [
                  item.name,
                  `/${item.slug}`,
                  item.subscriptionPlan,
                  item.status,
                  formatDateTime(item.createdAt),
                ])}
              />

              <div className="grid gap-4 md:grid-cols-2">
                <SectionTable
                  title="Comissões recentes"
                  empty="Sem eventos de comissão."
                  columns={['Origem', 'Valor', 'Data']}
                  rows={a.recentAccruals.map((item) => [
                    item.source,
                    formatCurrency(item.commissionAmountBrl),
                    formatDateTime(item.createdAt),
                  ])}
                />

                <SectionTable
                  title="Saques recentes"
                  empty="Sem saques registrados."
                  columns={['Status', 'Bruto', 'Líquido', 'Solicitado']}
                  rows={a.recentPayouts.map((item) => [
                    item.status,
                    formatCurrency(item.amount),
                    formatCurrency(item.netAmount),
                    formatDateTime(item.requestedAt),
                  ])}
                />
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}

function InfoCard(props: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/40">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{props.label}</p>
      <p className={`mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100 ${props.mono ? 'font-mono' : ''}`}>
        {props.value}
      </p>
    </div>
  )
}

function SectionTable(props: {
  title: string
  empty: string
  columns: string[]
  rows: string[][]
}) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800">
      <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{props.title}</h4>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-900/50">
              {props.columns.map((col) => (
                <th key={col} className="px-3 py-2 text-left font-semibold text-slate-500">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {props.rows.length === 0 ? (
              <tr>
                <td colSpan={props.columns.length} className="px-3 py-4 text-center text-slate-500">
                  {props.empty}
                </td>
              </tr>
            ) : (
              props.rows.map((row, idx) => (
                <tr key={`${props.title}-${idx}`} className="border-t border-slate-100 dark:border-slate-800">
                  {row.map((value, colIdx) => (
                    <td key={`${idx}-${colIdx}`} className="px-3 py-2 text-slate-700 dark:text-slate-200">
                      {value}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
