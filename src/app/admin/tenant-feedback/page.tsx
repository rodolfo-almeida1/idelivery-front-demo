import { prisma } from '@/lib/prisma/client'
import { TenantFeedbackAdminTable } from '@/components/admin/TenantFeedbackAdminTable'

export default async function AdminTenantFeedbackPage() {
  const rows = await prisma.tenantAppFeedback.findMany({
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: {
      tenant: { select: { name: true, slug: true } },
      user: { select: { name: true, email: true } },
    },
  })

  const serialized = rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    title: r.title,
    body: r.body,
    pageUrl: r.pageUrl,
    status: r.status,
    internalNotes: r.internalNotes,
    tenantReply: r.tenantReply,
    lastTenantNotifiedAt: r.lastTenantNotifiedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    tenant: r.tenant,
    user: r.user,
  }))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">Feedback dos lojistas</h1>
        <p className="text-slate-500 dark:text-slate-400 mt-1 text-sm">
          Bugs e sugestões enviados a partir do painel da loja (menu Ajuda → Bugs e sugestões). Expanda uma linha para
          alterar estado, notas internas, resposta ao lojista e enviar e-mail (Resend).
        </p>
      </div>

      <TenantFeedbackAdminTable rows={serialized} />
    </div>
  )
}
