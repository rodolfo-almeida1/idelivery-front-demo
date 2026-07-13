import { prisma } from '@/lib/prisma/client'
import Link from 'next/link'

// Preços OpenAI reais (mistura gpt-4o-mini padrão + gpt-4o ocasional):
// gpt-4o-mini: ~US$0,00038/1k tokens | gpt-4o: ~US$0,005/1k tokens
// Estimativa conservadora para a mistura:
const OPENAI_COST_PER_1K_TOKENS_USD = 0.0008
const USD_TO_BRL = 5.1
// WhatsApp: bot não-oficial (Baileys/whatsapp-web.js) → custo por mensagem = R$ 0
// Exibimos apenas o volume, sem custo estimado
const WHATSAPP_COST_PER_MSG_BRL = 0

type TenantUsageRow = {
  tenantId: string
  tenantName: string
  tenantSlug: string
  openaiRequests: number
  openaiTokens: number
  whatsappOut: number
  estimatedCostBrl: number
}

export default async function AdminUsagePage({
  searchParams,
}: {
  searchParams: { dateFrom?: string; dateTo?: string }
}) {
  const dateFrom = searchParams.dateFrom ?? ''
  const dateTo = searchParams.dateTo ?? ''

  const dateWhere: Record<string, unknown> = {}
  if (dateFrom) dateWhere.gte = new Date(dateFrom)
  if (dateTo) dateWhere.lte = new Date(dateTo + 'T23:59:59Z')

  const openAiWhere: Record<string, unknown> = { entityType: 'OPENAI_USAGE' }
  if (Object.keys(dateWhere).length > 0) openAiWhere.createdAt = dateWhere

  const whatsappWhere: Record<string, unknown> = { direction: 'OUT' }
  if (Object.keys(dateWhere).length > 0) whatsappWhere.createdAt = dateWhere

  const [tenants, openAiUsageLogs, whatsappOutByTenant, totalWhatsAppOut] = await Promise.all([
    prisma.tenant.findMany({
      select: { id: true, name: true, slug: true },
      orderBy: { name: 'asc' },
    }),
    prisma.auditLog.findMany({
      where: openAiWhere as any,
      select: { tenantId: true, changes: true },
    }),
    prisma.whatsAppMessage.groupBy({
      by: ['tenantId'],
      where: whatsappWhere as any,
      _count: { _all: true },
    }),
    prisma.whatsAppMessage.count({ where: whatsappWhere as any }),
  ])

  const openAiByTenant = new Map<string, { requests: number; tokens: number }>()
  for (const row of openAiUsageLogs) {
    if (!row.tenantId) continue
    const current = openAiByTenant.get(row.tenantId) || { requests: 0, tokens: 0 }
    const changes = (row.changes || {}) as Record<string, unknown>
    const totalTokens = Number(changes.totalTokens || 0)
    openAiByTenant.set(row.tenantId, {
      requests: current.requests + 1,
      tokens: current.tokens + (Number.isFinite(totalTokens) ? totalTokens : 0),
    })
  }

  const whatsappByTenant = new Map<string, number>()
  for (const row of whatsappOutByTenant) {
    whatsappByTenant.set(row.tenantId, Number(row._count?._all || 0))
  }

  const tenantRows: TenantUsageRow[] = tenants
    .map((tenant) => {
      const openAi = openAiByTenant.get(tenant.id) || { requests: 0, tokens: 0 }
      const waMsgs = whatsappByTenant.get(tenant.id) || 0
      const openaiCostBrl = (openAi.tokens / 1000) * OPENAI_COST_PER_1K_TOKENS_USD * USD_TO_BRL
      const waCostBrl = waMsgs * WHATSAPP_COST_PER_MSG_BRL
      return {
        tenantId: tenant.id,
        tenantName: tenant.name,
        tenantSlug: tenant.slug,
        openaiRequests: openAi.requests,
        openaiTokens: openAi.tokens,
        whatsappOut: waMsgs,
        estimatedCostBrl: openaiCostBrl + waCostBrl,
      }
    })
    .filter((r) => r.openaiRequests > 0 || r.whatsappOut > 0)
    .sort((a, b) => b.estimatedCostBrl - a.estimatedCostBrl)

  const totalOpenAiRequests = tenantRows.reduce((s, r) => s + r.openaiRequests, 0)
  const totalOpenAiTokens = tenantRows.reduce((s, r) => s + r.openaiTokens, 0)
  const totalCostBrl = tenantRows.reduce((s, r) => s + r.estimatedCostBrl, 0)
  const totalOpenAiCostBrl = (totalOpenAiTokens / 1000) * OPENAI_COST_PER_1K_TOKENS_USD * USD_TO_BRL
  const totalWaCostBrl = totalWhatsAppOut * WHATSAPP_COST_PER_MSG_BRL

  const fmtBrl = (n: number) =>
    n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">Uso de IA e WhatsApp</h1>
        <p className="text-slate-500 dark:text-slate-400 mt-1">
          Custo de IA estimado com base na mistura gpt-4o-mini (padrão) + gpt-4o (escalado). WhatsApp usa bot não-oficial — sem custo por mensagem.
        </p>
      </div>

      {/* Filtros de data */}
      <form className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 flex flex-wrap gap-3 items-end">
        <div>
          <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">De</label>
          <input name="dateFrom" type="date" defaultValue={dateFrom}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
        </div>
        <div>
          <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">Até</label>
          <input name="dateTo" type="date" defaultValue={dateTo}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
        </div>
        <Link href="/admin/usage" className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm hover:bg-slate-50 dark:hover:bg-slate-800">Limpar</Link>
        <button type="submit" className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold">Filtrar</button>
      </form>

      {/* Cards de resumo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
          <p className="text-[10px] font-bold uppercase text-slate-500">OpenAI • Requests</p>
          <p className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">{totalOpenAiRequests.toLocaleString('pt-BR')}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
          <p className="text-[10px] font-bold uppercase text-slate-500">OpenAI • Custo estimado</p>
          <p className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">{fmtBrl(totalOpenAiCostBrl)}</p>
          <p className="text-xs text-slate-500 mt-0.5">{totalOpenAiTokens.toLocaleString('pt-BR')} tokens</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
          <p className="text-[10px] font-bold uppercase text-slate-500">WhatsApp • Msgs OUT</p>
          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{totalWhatsAppOut.toLocaleString('pt-BR')}</p>
          <p className="text-xs text-slate-500 mt-0.5">Bot não-oficial · sem custo/msg</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
          <p className="text-[10px] font-bold uppercase text-slate-500">Custo Total Estimado (IA)</p>
          <p className="text-2xl font-bold text-red-600 dark:text-red-400 mt-1">{fmtBrl(totalCostBrl)}</p>
          <p className="text-xs text-slate-500 mt-0.5">Apenas OpenAI · ~US$0,0008/1k tokens</p>
        </div>
      </div>

      {/* Tabela ranking por custo */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-bold text-slate-900 dark:text-white">Ranking por custo (maior → menor)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead className="bg-slate-50 dark:bg-slate-800/50">
              <tr>
                <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Lojista</th>
                <th className="text-right px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Requests</th>
                <th className="text-right px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Tokens</th>
                <th className="text-right px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Msgs WA</th>
                <th className="text-right px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Custo estimado</th>
              </tr>
            </thead>
            <tbody>
              {tenantRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-500">
                    Sem dados de uso para o período selecionado.
                  </td>
                </tr>
              ) : (
                tenantRows.map((row) => (
                  <tr key={row.tenantId} className="border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="px-5 py-3 text-sm">
                      <div className="font-semibold text-slate-900 dark:text-white">{row.tenantName}</div>
                      <div className="text-[11px] text-slate-500">{row.tenantSlug}</div>
                    </td>
                    <td className="px-5 py-3 text-sm text-right text-slate-600 dark:text-slate-300">
                      {row.openaiRequests.toLocaleString('pt-BR')}
                    </td>
                    <td className="px-5 py-3 text-sm text-right text-indigo-600 dark:text-indigo-400 font-medium">
                      {row.openaiTokens.toLocaleString('pt-BR')}
                    </td>
                    <td className="px-5 py-3 text-sm text-right text-emerald-600 dark:text-emerald-400 font-medium">
                      {row.whatsappOut.toLocaleString('pt-BR')}
                    </td>
                    <td className="px-5 py-3 text-sm text-right font-bold text-red-600 dark:text-red-400">
                      {fmtBrl(row.estimatedCostBrl)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        * Custo estimado apenas para OpenAI (gpt-4o-mini ~US$0,00015/1k + gpt-4o ~US$0,005/1k tokens). Mensagens WhatsApp via bot não-oficial não têm custo por envio. Tokens contabilizados a partir da implementação do audit log.
      </p>
    </div>
  )
}
