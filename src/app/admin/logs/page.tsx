import { prisma } from '@/lib/prisma/client'
import { formatDateTime } from '@/lib/utils/format'
import { User, Calendar, Search, Download, ChevronLeft, ChevronRight } from 'lucide-react'
import Link from 'next/link'
import { AuditAction } from '@prisma/client'
import { LogDetailRow } from '@/components/admin/LogDetailRow'

const ACTION_LABELS: Record<AuditAction, string> = {
  CREATE: 'Criação',
  UPDATE: 'Atualização',
  DELETE: 'Exclusão',
  LOGIN: 'Login',
  LOGOUT: 'Logout',
  BLOCK: 'Bloqueio',
  UNBLOCK: 'Desbloqueio',
  PAYMENT: 'Pagamento',
}

const ENTITY_LABELS: Record<string, string> = {
  IMPERSONATION: 'Personificação de lojista',
  WITHDRAWAL_REQUEST: 'Solicitação de saque',
  WITHDRAWAL_APPROVED: 'Saque aprovado',
  WITHDRAWAL_REJECTED: 'Saque rejeitado',
  GLOBAL_SETTINGS: 'Configurações globais',
  PLATFORM_INTEGRATIONS: 'Integrações da plataforma',
  OPENAI_USAGE: 'Uso OpenAI',
  ORDER: 'Pedido',
  TENANT: 'Lojista',
  TENANT_SUBSCRIPTION: 'Assinatura',
  TENANT_PERMANENT_DELETE: 'Exclusão de lojista',
  OVERDUE_REMINDER_MASS: 'Lembrete inadimplência em massa',
  PLAN_CONFIG: 'Config. de plano',
  PRODUCT: 'Produto',
}

function formatEntityTypeLabel(value: string): string {
  if (!value) return '—'
  if (ENTITY_LABELS[value]) return ENTITY_LABELS[value]
  return value
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((chunk) => chunk.charAt(0).toUpperCase() + chunk.slice(1))
    .join(' ')
}

const PAGE_SIZE = 50

export default async function AdminAuditLogsPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  const q = typeof searchParams.q === 'string' ? searchParams.q.trim() : ''
  const action = typeof searchParams.action === 'string' ? (searchParams.action as AuditAction) : undefined
  const entityType = typeof searchParams.entityType === 'string' ? searchParams.entityType.trim() : ''
  const dateFrom = typeof searchParams.dateFrom === 'string' ? searchParams.dateFrom : ''
  const dateTo = typeof searchParams.dateTo === 'string' ? searchParams.dateTo : ''
  const page = Math.max(1, parseInt(typeof searchParams.page === 'string' ? searchParams.page : '1') || 1)

  const impersonationOnly = entityType === 'IMPERSONATION' || searchParams.impersonation === '1'

  const exportHref = `/api/admin/export?kind=audit-logs${q ? `&q=${encodeURIComponent(q)}` : ''}${action ? `&action=${encodeURIComponent(action)}` : ''}`

  const where: Record<string, unknown> = {}
  if (action) where.action = action
  if (impersonationOnly) where.entityType = 'IMPERSONATION'
  else if (entityType) where.entityType = { contains: entityType, mode: 'insensitive' }
  if (dateFrom) (where as any).createdAt = { ...((where as any).createdAt ?? {}), gte: new Date(dateFrom) }
  if (dateTo) (where as any).createdAt = { ...((where as any).createdAt ?? {}), lte: new Date(dateTo + 'T23:59:59Z') }
  if (q) {
    where.OR = [
      { entityType: { contains: q, mode: 'insensitive' } },
      { entityId: { contains: q, mode: 'insensitive' } },
      { userId: { contains: q, mode: 'insensitive' } },
      { ipAddress: { contains: q, mode: 'insensitive' } },
    ]
  }

  const [logs, total] = await Promise.all([
    (prisma.auditLog as any).findMany({
      where: where as any,
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { name: true, email: true } },
      },
    }) as Promise<any[]>,
    prisma.auditLog.count({ where: where as any }),
  ])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const buildHref = (p: number) => {
    const params = new URLSearchParams()
    if (q) params.set('q', q)
    if (action) params.set('action', action)
    if (entityType) params.set('entityType', entityType)
    if (dateFrom) params.set('dateFrom', dateFrom)
    if (dateTo) params.set('dateTo', dateTo)
    if (impersonationOnly) params.set('impersonation', '1')
    params.set('page', String(p))
    return `/admin/logs?${params.toString()}`
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">Logs de Auditoria</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">{total.toLocaleString('pt-BR')} registros encontrados</p>
        </div>
        <a
          href={exportHref}
          className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <Download className="h-4 w-4" />
          CSV
        </a>
      </div>

      {/* Filtros */}
      <form className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative sm:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              name="q"
              type="text"
              defaultValue={q}
              placeholder="Filtrar por ID, entidade, usuário, IP..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border-none rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
          <select
            name="action"
            defaultValue={action || ''}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border-none rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
          >
            <option value="">Todas as ações</option>
            {Object.entries(ACTION_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <select
            name="entityType"
            defaultValue={entityType || ''}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border-none rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
          >
            <option value="">Todas as entidades</option>
            <option value="IMPERSONATION">Personificação</option>
            <option value="TENANT_SUBSCRIPTION">Assinatura</option>
            <option value="TENANT">Lojista</option>
            <option value="TENANT_PERMANENT_DELETE">Exclusão de lojista</option>
            <option value="OVERDUE_REMINDER_MASS">Lembrete inadimplência</option>
            {Object.keys(ENTITY_LABELS)
              .filter((k) => !['IMPERSONATION', 'TENANT_SUBSCRIPTION', 'TENANT', 'TENANT_PERMANENT_DELETE', 'OVERDUE_REMINDER_MASS'].includes(k))
              .map((k) => (
                <option key={k} value={k}>{ENTITY_LABELS[k]}</option>
              ))}
          </select>
          <div>
            <label className="block text-[10px] text-slate-500 mb-1 font-semibold uppercase">De</label>
            <input
              name="dateFrom"
              type="date"
              defaultValue={dateFrom}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border-none rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] text-slate-500 mb-1 font-semibold uppercase">Até</label>
            <input
              name="dateTo"
              type="date"
              defaultValue={dateTo}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border-none rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
          <div className="sm:col-span-2 flex items-end gap-2">
            <Link
              href="/admin/logs"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Limpar
            </Link>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
            >
              Filtrar
            </button>
          </div>
        </div>
      </form>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Ação</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Entidade</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Usuário</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Data</th>
                <th className="px-6 py-4 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">Detalhe</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-slate-500">
                    Nenhum log encontrado para os filtros selecionados.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <LogDetailRow
                    key={log.id}
                    log={{
                      id: log.id,
                      action: log.action,
                      entityType: log.entityType,
                      entityId: log.entityId,
                      userId: log.userId,
                      ipAddress: log.ipAddress,
                      createdAt: log.createdAt,
                      changes: log.changes as Record<string, unknown> | null,
                      userName: (log as any).user?.name ?? null,
                      userEmail: (log as any).user?.email ?? null,
                    }}
                    actionLabel={ACTION_LABELS[log.action as AuditAction] ?? String(log.action)}
                    entityLabel={formatEntityTypeLabel(log.entityType)}
                    formattedDate={formatDateTime(log.createdAt)}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Paginação */}
        {totalPages > 1 && (
          <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <p className="text-xs text-slate-500">
              Página {page} de {totalPages} · {total.toLocaleString('pt-BR')} registros
            </p>
            <div className="flex items-center gap-2">
              {page > 1 && (
                <Link
                  href={buildHref(page - 1)}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Link>
              )}
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                const p = Math.max(1, Math.min(totalPages - 4, page - 2)) + i
                return (
                  <Link
                    key={p}
                    href={buildHref(p)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      p === page
                        ? 'bg-blue-600 text-white'
                        : 'border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {p}
                  </Link>
                )
              })}
              {page < totalPages && (
                <Link
                  href={buildHref(page + 1)}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ChevronRight className="h-4 w-4" />
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
