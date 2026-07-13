import Link from 'next/link'
import { prisma } from '@/lib/prisma/client'
import { formatDate, formatDateTime, formatCurrency } from '@/lib/utils/format'
import { ArrowRight, Clock, Megaphone, Target, Users, UserCheck, ShoppingBag } from 'lucide-react'
import { MetaAdsIntegrationCard } from '@/components/admin/MetaAdsIntegrationCard'
import { SalesWhatsAppAutomationCard } from '@/components/admin/SalesWhatsAppAutomationCard'
import { getSalesWhatsAppIntegration, withSalesWhatsAppDefaults } from '@/lib/marketing/sales-whatsapp'
import { SalesInboxActions } from '@/components/admin/SalesInboxActions'
import { computeSalesLeadScore } from '@/lib/marketing/sales-onboarding'

type AffiliateApplicationRow = {
  id: string
  fullName: string
  instagramHandle: string
  whatsapp: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  createdAt: Date
}

function pct(part: number, total: number) {
  if (!total) return '0%'
  return `${Math.round((part / total) * 100)}%`
}

export default async function AdminMarketingPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  const now = new Date()
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
  const view = typeof searchParams?.view === 'string' ? searchParams.view : 'all'
  const paidOnly = view === 'paid'

  const [
    recentTenantsAll,
    acquisitions30d,
    pendingAffiliateApplications,
    affiliateApplicationsRecent,
    salesOnboardingRecent,
    salesMessages30d,
    freeTrialNoStartCount,
    freeTrialExpiredCount,
    freeTrialExpiredStillActiveCount,
  ] = await Promise.all([
    prisma.tenant.findMany({
      where: { createdAt: { gte: thirtyDaysAgo } },
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: {
        id: true,
        name: true,
        createdAt: true,
        subscriptionPlan: true,
        onboardingCompleted: true,
        referredByUserId: true,
      },
    }),
    (prisma as any).tenantAcquisition.findMany({
      where: { createdAt: { gte: thirtyDaysAgo } },
      select: {
        tenantId: true,
        source: true,
        medium: true,
        campaign: true,
        isPaidTraffic: true,
        createdAt: true,
      },
    }) as Promise<
      Array<{
        tenantId: string
        source: string | null
        medium: string | null
        campaign: string | null
        isPaidTraffic: boolean
        createdAt: Date
      }>
    >,
    (prisma as any).affiliateApplication.count({
      where: { status: 'PENDING' },
    }),
    (prisma as any).affiliateApplication.findMany({
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        fullName: true,
        instagramHandle: true,
        whatsapp: true,
        status: true,
        createdAt: true,
      },
    }) as Promise<AffiliateApplicationRow[]>,
    (prisma as any).salesOnboardingContact.findMany({
      where: { createdAt: { gte: thirtyDaysAgo } },
      orderBy: { updatedAt: 'desc' },
      take: 200,
      select: {
        id: true,
        tenantId: true,
        phone: true,
        status: true,
        attempts: true,
        welcomeSentAt: true,
        lastAttemptAt: true,
        lastError: true,
        internalNotes: true,
        createdAt: true,
        tenant: {
          select: {
            name: true,
            createdAt: true,
            onboardingCompleted: true,
            subscriptionPlan: true,
          },
        },
        messages: {
          orderBy: { sentAt: 'desc' },
          take: 1,
          select: {
            stage: true,
            variant: true,
            sentAt: true,
            repliedAt: true,
            wasSuccessful: true,
          },
        },
      },
    }) as Promise<
      Array<{
        id: string
        tenantId: string
        phone: string
        status: 'PENDING' | 'SENT' | 'FAILED' | 'REPLIED' | 'HUMAN_ASSIGNED' | 'OPTOUT'
        attempts: number
        welcomeSentAt: Date | null
        lastAttemptAt: Date | null
        lastError: string | null
        internalNotes: string | null
        createdAt: Date
        tenant: {
          name: string
          createdAt: Date
          onboardingCompleted: boolean
          subscriptionPlan: string
        }
        messages: Array<{
          stage: 'D0' | 'D1' | 'D3' | 'D7' | 'RECOVERY' | 'MANUAL'
          variant: string | null
          sentAt: Date
          repliedAt: Date | null
          wasSuccessful: boolean
        }>
      }>
    >,
    (prisma as any).salesOnboardingMessage.findMany({
      where: { sentAt: { gte: thirtyDaysAgo } },
      select: {
        stage: true,
        variant: true,
        wasSuccessful: true,
        repliedAt: true,
      },
    }) as Promise<
      Array<{
        stage: 'D0' | 'D1' | 'D3' | 'D7' | 'RECOVERY' | 'MANUAL'
        variant: string | null
        wasSuccessful: boolean
        repliedAt: Date | null
      }>
    >,
    prisma.tenant.count({
      where: {
        subscriptionPlan: 'FREE',
        subscriptionEnds: null,
      },
    }),
    prisma.tenant.count({
      where: {
        subscriptionPlan: 'FREE',
        subscriptionEnds: { lt: now },
      },
    }),
    prisma.tenant.count({
      where: {
        subscriptionPlan: 'FREE',
        subscriptionEnds: { lt: now },
        status: 'ACTIVE',
        isBlocked: false,
      },
    }),
  ])

  const salesConfig = withSalesWhatsAppDefaults(await getSalesWhatsAppIntegration())
  const acquisitionByTenant = new Map(acquisitions30d.map((row) => [row.tenantId, row]))
  const recentTenants = paidOnly
    ? recentTenantsAll.filter((tenant) => acquisitionByTenant.get(tenant.id)?.isPaidTraffic)
    : recentTenantsAll
  const recentTenantIds = recentTenants.map((tenant) => tenant.id)

  const [ordersFromRecentSignups, ordersFromRecentSignups30d] =
    recentTenantIds.length > 0
      ? await Promise.all([
          prisma.order.findMany({
            where: {
              createdAt: { gte: thirtyDaysAgo },
              tenantId: { in: recentTenantIds },
              status: { not: 'CANCELLED' },
            },
            select: { tenantId: true, createdAt: true },
            orderBy: { createdAt: 'asc' },
          }),
          prisma.order.aggregate({
            where: {
              createdAt: { gte: thirtyDaysAgo },
              status: { not: 'CANCELLED' },
              tenantId: { in: recentTenantIds },
            },
            _sum: { total: true },
          }),
        ])
      : [[], { _sum: { total: 0 } }]

  const signups30d = recentTenants.length
  const signups7d = recentTenants.filter((tenant) => tenant.createdAt >= sevenDaysAgo).length
  const withAffiliateRef30d = recentTenants.filter((tenant) => tenant.referredByUserId).length
  const onboardingDone30d = recentTenants.filter((tenant) => tenant.onboardingCompleted).length
  const firstOrderByTenant = ordersFromRecentSignups.reduce((acc, row) => {
    if (!acc.has(row.tenantId)) acc.set(row.tenantId, row.createdAt)
    return acc
  }, new Map<string, Date>())
  const firstOrderTenantIds = new Set(firstOrderByTenant.keys())
  const activatedByOrder30d = recentTenants.filter((tenant) => firstOrderTenantIds.has(tenant.id)).length
  const stillCold30d = Math.max(0, signups30d - activatedByOrder30d)
  const paidPlan30d = recentTenants.filter((tenant) => tenant.subscriptionPlan !== 'FREE').length

  const avgHoursToFirstOrder =
    activatedByOrder30d > 0
      ? Math.round(
          recentTenants
            .filter((tenant) => firstOrderByTenant.has(tenant.id))
            .reduce((sum, tenant) => {
              const firstOrderAt = firstOrderByTenant.get(tenant.id)!
              return sum + (firstOrderAt.getTime() - tenant.createdAt.getTime()) / (1000 * 60 * 60)
            }, 0) / activatedByOrder30d
        )
      : 0

  const sourceRows = Array.from(
    recentTenants.reduce((acc, tenant) => {
      const acquisition = acquisitionByTenant.get(tenant.id)
      const source = acquisition?.source || 'desconhecido'
      const medium = acquisition?.medium || 'desconhecido'
      const campaign = acquisition?.campaign || 'sem_campanha'
      const key = `${source}__${medium}__${campaign}`
      const prev = acc.get(key) || {
        source,
        medium,
        campaign,
        count: 0,
        activated: 0,
        paid: 0,
      }
      prev.count += 1
      if (firstOrderTenantIds.has(tenant.id)) prev.activated += 1
      if (tenant.subscriptionPlan !== 'FREE') prev.paid += 1
      acc.set(key, prev)
      return acc
    }, new Map<string, { source: string; medium: string; campaign: string; count: number; activated: number; paid: number }>())
      .values()
  ).sort((a, b) => b.count - a.count)

  const salesTotal = salesOnboardingRecent.length
  const salesSent = salesOnboardingRecent.filter((item) => item.status === 'SENT').length
  const salesFailed = salesOnboardingRecent.filter((item) => item.status === 'FAILED').length
  const salesPending = salesOnboardingRecent.filter((item) => item.status === 'PENDING').length
  const salesReplied = salesOnboardingRecent.filter((item) => item.status === 'REPLIED').length

  const contactedWithinSla = salesOnboardingRecent.filter((item) => {
    if (!item.welcomeSentAt) return false
    return (
      item.welcomeSentAt.getTime() - item.tenant.createdAt.getTime() <=
      salesConfig.contactSlaMinutes * 60 * 1000
    )
  }).length
  const contactableLeads = salesOnboardingRecent.filter((item) => item.welcomeSentAt).length
  const replyBase = salesSent + salesReplied
  const paidTrafficTenantIds = new Set(
    acquisitions30d.filter((item) => item.isPaidTraffic).map((item) => item.tenantId)
  )

  const salesInboxRows = salesOnboardingRecent
    .map((contact) => {
      const hasOrder = firstOrderTenantIds.has(contact.tenantId)
      const ageHours = (now.getTime() - contact.tenant.createdAt.getTime()) / (1000 * 60 * 60)
      const leadScore = computeSalesLeadScore({
        hasOrder,
        isPaidTraffic: paidTrafficTenantIds.has(contact.tenantId),
        onboardingCompleted: contact.tenant.onboardingCompleted,
        subscriptionPlan: contact.tenant.subscriptionPlan,
        status: contact.status,
        attempts: contact.attempts,
        ageHours,
      })
      return {
        ...contact,
        hasOrder,
        leadScore: leadScore.score,
        leadTier: leadScore.tier,
      }
    })
    .sort((a, b) => b.leadScore - a.leadScore)

  const abByStageVariant = Array.from(
    salesMessages30d.reduce((acc, item) => {
      const variant = item.variant === 'B' ? 'B' : 'A'
      const key = `${item.stage}:${variant}`
      const prev = acc.get(key) || {
        stage: item.stage,
        variant,
        sent: 0,
        replied: 0,
      }
      if (item.wasSuccessful) prev.sent += 1
      if (item.repliedAt) prev.replied += 1
      acc.set(key, prev)
      return acc
    }, new Map<string, { stage: string; variant: 'A' | 'B'; sent: number; replied: number }>())
      .values()
  ).sort((a, b) => a.stage.localeCompare(b.stage) || a.variant.localeCompare(b.variant))

  const cards = [
    {
      label: 'Cadastros (7 dias)',
      value: signups7d,
      hint: 'Novos lojistas no período',
      icon: Users,
    },
    {
      label: 'Cadastros (30 dias)',
      value: signups30d,
      hint: 'Base para funil de conversão',
      icon: Megaphone,
    },
    {
      label: 'Via afiliados (30d)',
      value: `${withAffiliateRef30d} (${pct(withAffiliateRef30d, signups30d)})`,
      hint: 'Aquisição por canal afiliado',
      icon: Target,
    },
    {
      label: 'Onboarding concluído',
      value: `${onboardingDone30d} (${pct(onboardingDone30d, signups30d)})`,
      hint: 'Lojistas que avançaram na ativação',
      icon: UserCheck,
    },
    {
      label: 'Com 1º pedido (30d)',
      value: `${activatedByOrder30d} (${pct(activatedByOrder30d, signups30d)})`,
      hint: 'Sinal forte de ativação comercial',
      icon: ShoppingBag,
    },
    {
      label: 'Trial -> Plano pago (30d)',
      value: `${paidPlan30d} (${pct(paidPlan30d, signups30d)})`,
      hint: 'Conversão para assinatura não gratuita',
      icon: Target,
    },
    {
      label: 'GMV novos lojistas (30d)',
      value: formatCurrency(ordersFromRecentSignups30d._sum.total || 0),
      hint: 'Receita transacionada no período',
      icon: ArrowRight,
    },
    {
      label: 'Tempo médio até 1º pedido',
      value: activatedByOrder30d > 0 ? `${avgHoursToFirstOrder}h` : '—',
      hint: 'Velocidade de ativação comercial',
      icon: UserCheck,
    },
    {
      label: 'Trial sem início (FREE)',
      value: freeTrialNoStartCount,
      hint: 'Lojas FREE com trial ainda não iniciado',
      icon: Clock,
    },
    {
      label: 'Trial expirado e ativo (risco)',
      value: freeTrialExpiredStillActiveCount,
      hint: `De ${freeTrialExpiredCount} trials expirados`,
      icon: Target,
    },
  ]

  return (
    <div className="space-y-8">
      <div className="rounded-2xl border border-blue-200/70 bg-gradient-to-r from-blue-50 to-indigo-50 p-5 shadow-sm dark:border-blue-900/40 dark:from-blue-950/30 dark:to-indigo-950/20">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">Marketing</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">
            Painel do gestor de tráfego e aquisição: funil, canais e operação comercial.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/admin/marketing"
            className={`px-3 py-2 text-xs font-semibold rounded-xl border ${
              !paidOnly
                ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            Todos os leads
          </Link>
          <Link
            href="/admin/marketing?view=paid"
            className={`px-3 py-2 text-xs font-semibold rounded-xl border ${
              paidOnly
                ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            Apenas tráfego pago
          </Link>
          <Link
            href="/admin/crm"
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
          >
            Abrir CRM Comercial
          </Link>
          <Link
            href="/admin/affiliates"
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Gerir afiliados
          </Link>
          <Link
            href="/admin/orders"
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Ver pedidos globais
          </Link>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-xl border border-blue-200 bg-white/80 px-4 py-3 dark:border-blue-900/40 dark:bg-slate-900/50">
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">Saúde do trial</p>
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">
            Sem início: <strong>{freeTrialNoStartCount}</strong>
          </p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-white/80 px-4 py-3 dark:border-amber-900/40 dark:bg-slate-900/50">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">Trials expirados</p>
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">
            Total: <strong>{freeTrialExpiredCount}</strong>
          </p>
        </div>
        <div className="rounded-xl border border-rose-200 bg-white/80 px-4 py-3 dark:border-rose-900/40 dark:bg-slate-900/50">
          <p className="text-xs font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-300">Risco operacional</p>
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">
            Expirado e ainda ativo: <strong>{freeTrialExpiredStillActiveCount}</strong>
          </p>
        </div>
      </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {cards.map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{card.label}</p>
              <card.icon className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            </div>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-2">{card.value}</p>
            <p className="text-xs text-slate-500 mt-1">{card.hint}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="xl:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-bold text-slate-900 dark:text-white">Funil de ativação dos últimos 30 dias</h2>
            <p className="text-xs text-slate-500 mt-1">
              Quem cadastrou, ativou onboarding e já realizou primeiro pedido.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-900/80 text-left text-xs uppercase text-slate-500">
                  <th className="px-5 py-3 font-semibold">Loja</th>
                  <th className="px-5 py-3 font-semibold">Cadastro</th>
                  <th className="px-5 py-3 font-semibold">Canal</th>
                  <th className="px-5 py-3 font-semibold">Onboarding</th>
                  <th className="px-5 py-3 font-semibold">1º pedido</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentTenants.map((tenant) => {
                  const hasOrder = firstOrderTenantIds.has(tenant.id)
                  return (
                    <tr key={tenant.id}>
                      <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">{tenant.name}</td>
                      <td className="px-5 py-3 text-slate-500">{formatDateTime(tenant.createdAt)}</td>
                      <td className="px-5 py-3">
                        {tenant.referredByUserId ? (
                          <span className="rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 px-2 py-0.5 text-[10px] font-bold uppercase">
                            Afiliado
                          </span>
                        ) : acquisitionByTenant.get(tenant.id)?.isPaidTraffic ? (
                          <span className="rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 px-2 py-0.5 text-[10px] font-bold uppercase">
                            Tráfego pago
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 px-2 py-0.5 text-[10px] font-bold uppercase">
                            Orgânico
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            tenant.onboardingCompleted
                              ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                              : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                          }`}
                        >
                          {tenant.onboardingCompleted ? 'Concluído' : 'Pendente'}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            hasOrder
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {hasOrder ? 'Ativado' : 'Sem pedido'}
                        </span>
                      </td>
                    </tr>
                  )
                })}
                {recentTenants.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                      Sem cadastros recentes para exibir.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-5 space-y-4">
          <h2 className="font-bold text-slate-900 dark:text-white">Operação comercial</h2>
          <SalesWhatsAppAutomationCard />
          <MetaAdsIntegrationCard />
          <div className="rounded-xl border border-blue-200 dark:border-blue-900/40 bg-blue-50 dark:bg-blue-900/10 p-4">
            <p className="text-xs uppercase font-bold text-blue-700 dark:text-blue-300">Leads frios (30d)</p>
            <p className="text-2xl font-black text-blue-800 dark:text-blue-200 mt-1">{stillCold30d}</p>
            <p className="text-xs text-blue-700/80 dark:text-blue-300/80 mt-1">
              Cadastros sem primeiro pedido ainda.
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/40 bg-amber-50 dark:bg-amber-900/10 p-4">
            <p className="text-xs uppercase font-bold text-amber-700 dark:text-amber-300">Solicitações afiliado</p>
            <p className="text-2xl font-black text-amber-800 dark:text-amber-200 mt-1">{pendingAffiliateApplications}</p>
            <p className="text-xs text-amber-700/80 dark:text-amber-300/80 mt-1">
              Pendentes de aprovação da equipa.
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/40 bg-emerald-50 dark:bg-emerald-900/10 p-4">
            <p className="text-xs uppercase font-bold text-emerald-700 dark:text-emerald-300">Onboarding WhatsApp D0</p>
            <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-200 mt-1">
              {salesSent} enviados · {salesFailed} falhas · {salesPending} pendentes
            </p>
            <p className="text-xs text-emerald-700/80 dark:text-emerald-300/80 mt-1">
              Contatados em ate {salesConfig.contactSlaMinutes} min: {contactedWithinSla} de {contactableLeads} ({pct(contactedWithinSla, contactableLeads)})
            </p>
            <p className="text-xs text-emerald-700/80 dark:text-emerald-300/80 mt-1">
              Taxa de resposta WhatsApp: {salesReplied}/{replyBase} ({pct(salesReplied, replyBase)})
            </p>
            <p className="text-xs text-emerald-700/80 dark:text-emerald-300/80 mt-1">
              Total rastreado: {salesTotal} leads.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-4">
            <p className="text-xs uppercase font-bold text-slate-600 dark:text-slate-300">Automação de vendas</p>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 mt-1">Sequência D0/D1/D3/D7 já operacional</p>
            <p className="text-xs text-slate-500 mt-1">
              Ative/desative regras e rode o fluxo manualmente no card de WhatsApp Comercial.
            </p>
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-bold text-slate-900 dark:text-white">Leads por origem/campanha (30 dias)</h2>
          <p className="text-xs text-slate-500 mt-1">
            Base usada para separar tráfego pago e orgânico. Ideal para análise de CAC por campanha.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900/80 text-left text-xs uppercase text-slate-500">
                <th className="px-5 py-3 font-semibold">Source</th>
                <th className="px-5 py-3 font-semibold">Medium</th>
                <th className="px-5 py-3 font-semibold">Campaign</th>
                <th className="px-5 py-3 font-semibold">Leads</th>
                <th className="px-5 py-3 font-semibold">Ativação</th>
                <th className="px-5 py-3 font-semibold">Plano pago</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sourceRows.map((row) => (
                <tr key={`${row.source}-${row.medium}-${row.campaign}`}>
                  <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">{row.source}</td>
                  <td className="px-5 py-3">{row.medium}</td>
                  <td className="px-5 py-3">{row.campaign}</td>
                  <td className="px-5 py-3 font-bold">{row.count}</td>
                  <td className="px-5 py-3">{pct(row.activated, row.count)}</td>
                  <td className="px-5 py-3">{pct(row.paid, row.count)}</td>
                </tr>
              ))}
              {sourceRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                    Sem dados de aquisição rastreados no período.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-bold text-slate-900 dark:text-white">Teste A/B de mensagens (30 dias)</h2>
          <p className="text-xs text-slate-500 mt-1">
            Compare resposta por etapa e variante para otimizar copy comercial.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900/80 text-left text-xs uppercase text-slate-500">
                <th className="px-5 py-3 font-semibold">Etapa</th>
                <th className="px-5 py-3 font-semibold">Variante</th>
                <th className="px-5 py-3 font-semibold">Mensagens enviadas</th>
                <th className="px-5 py-3 font-semibold">Respostas</th>
                <th className="px-5 py-3 font-semibold">Taxa de resposta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {abByStageVariant.map((row) => (
                <tr key={`${row.stage}-${row.variant}`}>
                  <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">{row.stage}</td>
                  <td className="px-5 py-3">{row.variant}</td>
                  <td className="px-5 py-3">{row.sent}</td>
                  <td className="px-5 py-3">{row.replied}</td>
                  <td className="px-5 py-3 font-semibold">{pct(row.replied, row.sent)}</td>
                </tr>
              ))}
              {abByStageVariant.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                    Ainda sem volume de mensagens para comparar variantes.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-bold text-slate-900 dark:text-white">Inbox comercial</h2>
          <p className="text-xs text-slate-500 mt-1">
            Fila priorizada por score com ações rápidas para o time de fechamento.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900/80 text-left text-xs uppercase text-slate-500">
                <th className="px-5 py-3 font-semibold">Loja</th>
                <th className="px-5 py-3 font-semibold">WhatsApp</th>
                <th className="px-5 py-3 font-semibold">Score</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold">Último disparo</th>
                <th className="px-5 py-3 font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {salesInboxRows.map((lead) => (
                <tr key={lead.id}>
                  <td className="px-5 py-3">
                    <p className="font-medium text-slate-900 dark:text-white">{lead.tenant.name}</p>
                    <p className="text-xs text-slate-500">{lead.hasOrder ? 'Ja ativou 1º pedido' : 'Sem 1º pedido'}</p>
                  </td>
                  <td className="px-5 py-3">{lead.phone}</td>
                  <td className="px-5 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        lead.leadTier === 'HOT'
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                          : lead.leadTier === 'WARM'
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {lead.leadTier} · {lead.leadScore}
                    </span>
                  </td>
                  <td className="px-5 py-3">{lead.status}</td>
                  <td className="px-5 py-3 text-xs text-slate-500">
                    {lead.messages[0] ? (
                      <>
                        {lead.messages[0].stage} {lead.messages[0].variant || 'A'} <br />
                        {formatDateTime(lead.messages[0].sentAt)}
                      </>
                    ) : (
                      'Sem disparo'
                    )}
                  </td>
                  <td className="px-5 py-3 min-w-[220px]">
                    <SalesInboxActions
                      contactId={lead.id}
                      currentStatus={lead.status}
                      initialNotes={lead.internalNotes}
                    />
                  </td>
                </tr>
              ))}
              {salesInboxRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                    Sem leads comerciais no período.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-bold text-slate-900 dark:text-white">Últimas candidaturas em /afiliados</h2>
          <p className="text-xs text-slate-500 mt-1">
            Triagem rápida para o time comercial/marketing.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900/80 text-left text-xs uppercase text-slate-500">
                <th className="px-5 py-3 font-semibold">Nome</th>
                <th className="px-5 py-3 font-semibold">Instagram</th>
                <th className="px-5 py-3 font-semibold">WhatsApp</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold">Data</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {affiliateApplicationsRecent.map((item) => (
                <tr key={item.id}>
                  <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">{item.fullName}</td>
                  <td className="px-5 py-3">@{item.instagramHandle}</td>
                  <td className="px-5 py-3">{item.whatsapp}</td>
                  <td className="px-5 py-3">{item.status}</td>
                  <td className="px-5 py-3 text-slate-500">{formatDate(item.createdAt)}</td>
                </tr>
              ))}
              {affiliateApplicationsRecent.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                    Ainda não há candidaturas públicas.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      {/* Link rápido para fila trial */}
      <section className="rounded-2xl border border-indigo-200 bg-indigo-50 dark:bg-indigo-950/40 dark:border-indigo-800 shadow-sm p-5 flex items-center justify-between gap-4">
        <div>
          <h2 className="font-bold text-indigo-900 dark:text-indigo-100">Fila de Trial Provisioning</h2>
          <p className="text-sm text-indigo-700 dark:text-indigo-300 mt-0.5">
            Lojas criadas via /ativar que precisam de revisão de cardápio (NEEDS_ADMIN_REVIEW, MENU_FAILED, etc.)
          </p>
        </div>
        <Link
          href="/admin/trial-provisioning"
          className="shrink-0 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2 transition-colors"
        >
          Ver fila →
        </Link>
      </section>
    </div>
  )
}
