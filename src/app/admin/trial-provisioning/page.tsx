import { prisma } from '@/lib/prisma/client'
import { formatDate, formatDateTime } from '@/lib/utils/format'
import { splitSalesContactInternalNotes, describeStructuredOnboardingNotes } from '@/lib/marketing/sales-contact-internal-notes'
import { TrialProvisioningActions } from '@/components/admin/TrialProvisioningActions'
import Link from 'next/link'

const REVIEW_STATUSES = ['NEEDS_ADMIN_REVIEW', 'MENU_FAILED', 'MENU_IMPORTING', 'PENDING']

async function getQueue() {
  const contacts = await (prisma as any).salesOnboardingContact.findMany({
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: {
      tenant: {
        select: { id: true, name: true, slug: true, createdAt: true, onboardingCompleted: true },
      },
    },
  })

  return contacts
    .map((c: any) => {
      const { structured } = splitSalesContactInternalNotes(c.internalNotes)
      return {
        id: c.id,
        tenantId: c.tenant?.id || c.tenantId,
        phone: c.phone,
        storeName: c.tenant?.name || '—',
        slug: c.tenant?.slug || '',
        createdAt: c.createdAt as Date,
        onboardingCompleted: Boolean(c.tenant?.onboardingCompleted),
        status: c.status,
        trialIntakeVersion: structured.trialIntakeVersion,
        menuSource: structured.menuSource as string | undefined,
        provisioningStatus: structured.provisioningStatus as string | undefined,
        deliveryMode: structured.deliveryMode as string | undefined,
        provisioningError: structured.provisioningError as string | undefined,
        menuImportStats: structured.menuImportStats as Record<string, number> | undefined,
        submittedAt: structured.trialIntakeSubmittedAt as string | undefined,
        descLines: describeStructuredOnboardingNotes(structured),
      }
    })
    .filter((r: any) => r.trialIntakeVersion)
}

const statusBadge: Record<string, string> = {
  NEEDS_ADMIN_REVIEW: 'bg-amber-100 text-amber-700',
  MENU_FAILED: 'bg-red-100 text-red-700',
  MENU_IMPORTING: 'bg-blue-100 text-blue-700',
  MENU_APPLIED: 'bg-emerald-100 text-emerald-700',
  MENU_SKIPPED: 'bg-slate-100 text-slate-500',
  PENDING: 'bg-slate-100 text-slate-500',
}

export default async function TrialProvisioningPage() {
  const queue = await getQueue()

  const needsReview = queue.filter((r: any) => REVIEW_STATUSES.includes(r.provisioningStatus || ''))
  const applied = queue.filter((r: any) => r.provisioningStatus === 'MENU_APPLIED' || r.provisioningStatus === 'MENU_SKIPPED')

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-900">Trial Provisioning</h1>
          <p className="text-sm text-slate-500 mt-1">
            Fila de lojas criadas via trial intake — revisão e aplicação de cardápio.
          </p>
        </div>
        <Link
          href="/admin/marketing"
          className="text-sm text-blue-600 hover:text-blue-700 underline underline-offset-2"
        >
          ← Marketing
        </Link>
      </div>

      {/* Contadores */}
      <div className="grid grid-cols-3 gap-4">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-2xl font-black text-amber-700">{needsReview.length}</p>
          <p className="text-sm text-amber-600 font-medium">Aguardando revisão</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="text-2xl font-black text-emerald-700">{applied.length}</p>
          <p className="text-sm text-emerald-600 font-medium">Cardápio aplicado</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-2xl font-black text-slate-700">{queue.length}</p>
          <p className="text-sm text-slate-600 font-medium">Total trial intakes</p>
        </div>
      </div>

      {/* Tabela principal */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="font-bold text-slate-900">Fila de revisão</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <th className="px-4 py-3 font-semibold">Loja</th>
                <th className="px-4 py-3 font-semibold">WhatsApp</th>
                <th className="px-4 py-3 font-semibold">Cardápio</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Submetido</th>
                <th className="px-4 py-3 font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {queue.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                    Nenhum trial intake registrado ainda.
                  </td>
                </tr>
              )}
              {queue.map((row: any) => (
                <tr key={row.id} className={REVIEW_STATUSES.includes(row.provisioningStatus || '') ? 'bg-amber-50/40' : ''}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{row.storeName}</p>
                    <div className="flex gap-2 mt-0.5">
                      <a
                        href={`/admin/tenants/${row.tenantId}`}
                        className="text-xs text-blue-500 hover:underline"
                        target="_blank"
                      >
                        Painel admin
                      </a>
                      <span className="text-slate-300">·</span>
                      {row.slug && (
                        <a
                          href={`/${row.slug}`}
                          className="text-xs text-blue-500 hover:underline"
                          target="_blank"
                        >
                          Cardápio
                        </a>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{row.phone}</td>
                  <td className="px-4 py-3">
                    {row.menuSource && (
                      <span className="text-xs font-medium text-slate-700">
                        {row.menuSource}
                      </span>
                    )}
                    {row.menuImportStats && (
                      <p className="text-xs text-slate-400 mt-0.5">
                        {(row.menuImportStats as any).categoriesCount ?? 0} cat · {(row.menuImportStats as any).productsCount ?? 0} prod
                      </p>
                    )}
                    {row.provisioningError && (
                      <p className="text-xs text-red-500 mt-0.5 max-w-[200px] truncate" title={row.provisioningError}>
                        ⚠ {row.provisioningError}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        statusBadge[row.provisioningStatus || ''] ?? 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {row.provisioningStatus || 'N/A'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {row.submittedAt ? formatDateTime(new Date(row.submittedAt)) : formatDate(row.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    <TrialProvisioningActions
                      tenantId={row.tenantId}
                      menuSource={row.menuSource}
                      provisioningStatus={row.provisioningStatus}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
