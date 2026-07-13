import { prisma } from '@/lib/prisma/client'
import { notFound } from 'next/navigation'
import { formatCurrency, formatDate } from '@/lib/utils/format'
import { brazilCalendarStartUtc } from '@/lib/utils/brazil-time'
import { 
  Store, 
  Mail, 
  Phone, 
  Globe, 
  Calendar, 
  CreditCard, 
  TrendingUp, 
  ShoppingBag, 
  Users, 
  Package,
  ArrowLeft,
  Clock,
  Wallet,
  FileText,
  MessageCircle,
  AlertTriangle,
  History,
} from 'lucide-react'
import Link from 'next/link'
import { DOMAINS } from '@/lib/constants/domains'
import { TenantStatusToggle } from '@/components/admin/TenantStatusToggle'
import { ImpersonateButton } from '@/components/admin/ImpersonateButton'
import { TenantCommissionEditor } from '@/components/admin/TenantCommissionEditor'
import { TenantWalletEditor } from '@/components/admin/TenantWalletEditor'
import { TenantPanelNotificationForm } from '@/components/admin/TenantPanelNotificationForm'
import { TenantEditForm } from '@/components/admin/TenantEditForm'
import { TenantDeleteButton } from '@/components/admin/TenantDeleteButton'
import { OrderStatus, UserRole } from '@prisma/client'
import { ResendOrganicInviteButton } from '@/components/admin/ResendOrganicInviteButton'
import { TenantUsersPasswordManager } from '@/components/admin/TenantUsersPasswordManager'
import { TenantSubscriptionActions } from '@/components/admin/TenantSubscriptionActions'
import { TIER_LABELS, BILLING_CYCLE_LABELS } from '@/lib/subscriptions/plan-capabilities'
import {
  onboardingHowHeardLabel,
  onboardingRevenueLabel,
  onboardingSegmentLabel,
  onboardingTeamSizeLabel,
} from '@/lib/onboarding/store-onboarding-options'

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: 'Pendente',
  CONFIRMED: 'Confirmado',
  PREPARING: 'Em preparo',
  READY: 'Pronto',
  OUT_FOR_DELIVERY: 'Saiu para entrega',
  DELIVERED: 'Entregue',
  CANCELLED: 'Cancelado',
}

export default async function TenantDetailPage({ params }: { params: { id: string } }) {
  const tenant = await prisma.tenant.findUnique({
    where: { id: params.id },
    include: {
      _count: {
        select: {
          orders: true,
          products: true,
          users: true,
          categories: true,
          deliveryDrivers: true
        }
      },
      orders: {
        take: 10,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          orderNumber: true,
          total: true,
          status: true,
          createdAt: true,
          customerName: true
        }
      }
    }
  })

  if (!tenant) {
    notFound()
  }

  const organicInvitePendingOwner = await prisma.user.findFirst({
    where: {
      tenantId: tenant.id,
      role: UserRole.TENANT_OWNER,
      isActive: true,
      password: null,
    },
    select: { id: true },
  })
  const canResendOrganicInvite = Boolean(organicInvitePendingOwner)

  const tenantPanelUsersRaw = await prisma.user.findMany({
    where: {
      tenantId: tenant.id,
      role: { in: [UserRole.TENANT_OWNER, UserRole.TENANT_STAFF] },
    },
    orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      password: true,
      passwordInviteExpiresAt: true,
    },
  })

  const now = new Date()
  const tenantPanelUsers = tenantPanelUsersRaw.map(
    ({ password, passwordInviteExpiresAt, role, ...rest }) => ({
      ...rest,
      role: role as 'TENANT_OWNER' | 'TENANT_STAFF',
      hasPassword: password !== null,
      invitePending:
        password === null &&
        passwordInviteExpiresAt !== null &&
        passwordInviteExpiresAt > now,
    })
  )

  // Estatísticas financeiras reais
  const financialStats = await prisma.order.aggregate({
    where: { 
      tenantId: tenant.id,
      status: { not: 'CANCELLED' }
    },
    _sum: { total: true },
    _avg: { total: true }
  })

  const storeAddressLine = [
    [tenant.storeStreet, tenant.storeNumber].filter(Boolean).join(', '),
    tenant.storeNeighborhood,
    [tenant.storeCity, tenant.storeState].filter(Boolean).join(' - '),
    tenant.storeZipCode,
  ]
    .filter(Boolean)
    .join(' · ')

  const hasOnboardingProfile =
    Boolean(tenant.businessType) ||
    Boolean(tenant.onboardingMonthlyRevenue) ||
    Boolean(tenant.onboardingTeamSize) ||
    Boolean(tenant.onboardingHowHeard) ||
    Boolean(storeAddressLine)

  const totalRevenue = financialStats._sum.total || 0
  const avgTicket = financialStats._avg.total || 0
  const platformCommission = totalRevenue * 0.05
  const startOfToday = brazilCalendarStartUtc(0)
  const sevenDaysFromNow = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)

  const [
    todayRevenueStats,
    operationalPendingOrders,
    openConversationsCount,
    pendingWithdrawals,
    subscriptionHistory,
  ] = await Promise.all([
    prisma.order.aggregate({
      where: {
        tenantId: tenant.id,
        status: { not: 'CANCELLED' },
        createdAt: { gte: startOfToday },
      },
      _sum: { total: true },
      _count: true,
    }),
    prisma.order.count({
      where: {
        tenantId: tenant.id,
        status: { in: ['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY'] },
      },
    }),
    prisma.whatsAppConversation.count({
      where: {
        tenantId: tenant.id,
        OR: [{ unreadCount: { gt: 0 } }, { awaitingResponse: true }],
      },
    }),
    prisma.withdrawal.aggregate({
      where: {
        tenantId: tenant.id,
        status: 'PENDING',
      },
      _sum: { amount: true },
      _count: true,
    }),
    prisma.auditLog.findMany({
      where: {
        tenantId: tenant.id,
        entityType: 'TENANT_SUBSCRIPTION',
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        id: true,
        action: true,
        changes: true,
        createdAt: true,
        userId: true,
      },
    }),
  ])

  const subscriptionCloseToExpire = !!tenant.subscriptionEnds && tenant.subscriptionEnds <= sevenDaysFromNow
  const todayRevenue = todayRevenueStats._sum.total || 0

  return (
    <div className="space-y-8">
      {/* Header com Navegação */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link 
            href="/admin/tenants"
            className="p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-50 transition-colors"
          >
            <ArrowLeft className="h-5 w-5 text-slate-600 dark:text-slate-400" />
          </Link>
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-3">
              {tenant.name}
              <span className={`text-xs px-2 py-0.5 rounded-full ${
                tenant.status === 'ACTIVE' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'
              }`}>
                {tenant.status === 'ACTIVE' ? 'Ativo' : 'Pendente'}
              </span>
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm">ID: {tenant.id}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {tenant.phone && (
            <a
              href={`https://wa.me/${tenant.phone.replace(/\D/g, '')}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-lg shadow-emerald-900/20 transition-all"
              title={`Enviar WhatsApp para ${tenant.phone}`}
            >
              <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
              WhatsApp
            </a>
          )}
          <ImpersonateButton tenantId={tenant.id} tenantName={tenant.name} />
          <ResendOrganicInviteButton
            tenantId={tenant.id}
            disabled={!canResendOrganicInvite}
            disabledReason="Só disponível quando o dono ainda não definiu senha (cadastro pela equipe)."
          />
          <TenantStatusToggle tenantId={tenant.id} currentStatus={tenant.status} />
          <Link 
            href={`https://${DOMAINS.MENU}/${tenant.slug}`} 
            target="_blank"
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-lg shadow-blue-900/20 transition-all"
          >
            <Globe size={18} />
            Ver Cardápio
          </Link>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Central de Suporte 360</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Operação ao vivo da loja para ação rápida do Admin Master
            </p>
          </div>
          <div className={`px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
            tenant.whatsappEnabled && tenant.whatsappBotActive
              ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
              : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
          }`}>
            WhatsApp {tenant.whatsappEnabled && tenant.whatsappBotActive ? 'Online' : 'Atenção'}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/70 dark:bg-slate-800/30">
            <p className="text-[10px] uppercase font-semibold text-slate-500">Faturamento Hoje</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white mt-1">{formatCurrency(todayRevenue)}</p>
            <p className="text-[11px] text-slate-500 mt-1">{todayRevenueStats._count} pedidos no dia</p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/70 dark:bg-slate-800/30">
            <p className="text-[10px] uppercase font-semibold text-slate-500">Fila Operacional</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white mt-1">{operationalPendingOrders} pedidos</p>
            <p className="text-[11px] text-slate-500 mt-1">Aguardando preparo/entrega</p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/70 dark:bg-slate-800/30">
            <p className="text-[10px] uppercase font-semibold text-slate-500">Atendimento WhatsApp</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white mt-1">{openConversationsCount} conversas</p>
            <p className="text-[11px] text-slate-500 mt-1">Com pendência de leitura/resposta</p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/70 dark:bg-slate-800/30">
            <p className="text-[10px] uppercase font-semibold text-slate-500">Saques Pendentes</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white mt-1">{formatCurrency(pendingWithdrawals._sum.amount || 0)}</p>
            <p className="text-[11px] text-slate-500 mt-1">{pendingWithdrawals._count} solicitações</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href={`/admin/orders?tenantId=${tenant.id}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            Ver pedidos da loja
          </Link>
          <Link
            href="/admin/withdrawals"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Wallet className="h-3.5 w-3.5" />
            Ver saques
          </Link>
          <Link
            href="/admin/subscriptions"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <CreditCard className="h-3.5 w-3.5" />
            Ver assinatura
          </Link>
          {subscriptionCloseToExpire ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
              <AlertTriangle className="h-3.5 w-3.5" />
              Assinatura próxima do vencimento
            </span>
          ) : null}
          {openConversationsCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
              <MessageCircle className="h-3.5 w-3.5" />
              Há conversas para acompanhar
            </span>
          ) : null}
        </div>

        <div className="mt-6 max-w-xl">
          <TenantPanelNotificationForm tenantId={tenant.id} tenantName={tenant.name} />
        </div>

        <div className="mt-6">
          <TenantUsersPasswordManager tenantId={tenant.id} users={tenantPanelUsers} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Coluna da Esquerda: Informações e Métricas */}
        <div className="lg:col-span-2 space-y-8">
          
          {/* Grid de Cards Financeiros */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="p-2 bg-green-50 dark:bg-green-900/20 rounded-lg w-fit mb-4">
                <TrendingUp className="h-6 w-6 text-green-600" />
              </div>
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Faturamento Bruto</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{formatCurrency(totalRevenue)}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg w-fit mb-4">
                <Wallet className="h-6 w-6 text-blue-600" />
              </div>
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Saldo Disponível</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{formatCurrency(tenant.balance || 0)}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="p-2 bg-purple-50 dark:bg-purple-900/20 rounded-lg w-fit mb-4">
                <ShoppingBag className="h-6 w-6 text-purple-600" />
              </div>
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Ticket Médio</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{formatCurrency(avgTicket)}</p>
            </div>
          </div>

          {/* Formulário de edição */}
          <TenantEditForm
            tenantId={tenant.id}
            initialName={tenant.name}
            initialEmail={tenant.email}
            initialPhone={tenant.phone ?? null}
            initialDocument={tenant.document ?? null}
            initialSlug={tenant.slug}
          />

          {/* Dados da Loja */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Store className="h-5 w-5 text-blue-500" /> Informações do Lojista
              </h2>
            </div>
            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div className="flex items-center gap-3 text-sm">
                  <Mail className="h-4 w-4 text-slate-400" />
                  <div>
                    <p className="text-slate-500 text-xs">E-mail</p>
                    <p className="font-medium text-slate-900 dark:text-white">{tenant.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <Phone className="h-4 w-4 text-slate-400" />
                  <div>
                    <p className="text-slate-500 text-xs">Telefone</p>
                    <p className="font-medium text-slate-900 dark:text-white">{tenant.phone || 'Não informado'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <FileText className="h-4 w-4 text-slate-400" />
                  <div>
                    <p className="text-slate-500 text-xs">Documento (CPF/CNPJ)</p>
                    <p className="font-medium text-slate-900 dark:text-white">{tenant.document || 'Não informado'}</p>
                  </div>
                </div>
              </div>
              <div className="space-y-4">
                <div className="flex items-center gap-3 text-sm">
                  <CreditCard className="h-4 w-4 text-slate-400" />
                  <div>
                    <p className="text-slate-500 text-xs">Pacote (tier)</p>
                    <p className="font-bold text-blue-600">
                      {tenant.subscriptionTier ? TIER_LABELS[tenant.subscriptionTier] : 'Legado (sem bloqueio)'}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Faturamento: {tenant.subscriptionPlan}
                      {tenant.subscriptionBillingCycle
                        ? ` · ${BILLING_CYCLE_LABELS[tenant.subscriptionBillingCycle]}`
                        : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-sm md:col-span-2">
                  <TenantSubscriptionActions
                    tenantId={tenant.id}
                    tenantName={tenant.name}
                    status={tenant.status}
                    currentPlan={tenant.subscriptionPlan}
                    currentTier={tenant.subscriptionTier}
                    currentBillingCycle={tenant.subscriptionBillingCycle}
                    currentExpiry={tenant.subscriptionEnds}
                  />
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <Calendar className="h-4 w-4 text-slate-400" />
                  <div>
                    <p className="text-slate-500 text-xs">Data de Cadastro</p>
                    <p className="font-medium text-slate-900 dark:text-white">{formatDate(tenant.createdAt)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <Clock className="h-4 w-4 text-slate-400" />
                  <div>
                    <p className="text-slate-500 text-xs">Vencimento Assinatura</p>
                    <p className="font-medium text-slate-900 dark:text-white">
                      {tenant.subscriptionEnds ? formatDate(tenant.subscriptionEnds) : 'Vitalício/Manual'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {hasOnboardingProfile ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="p-6 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Store className="h-5 w-5 text-sky-500" /> Perfil do cadastro
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Dados informados no onboarding — usados pelo time comercial e pelo sistema
                </p>
              </div>
              <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-slate-500 text-xs">Segmento</p>
                  <p className="font-medium text-slate-900 dark:text-white">
                    {onboardingSegmentLabel(tenant.businessType)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 text-xs">Faturamento mensal (informado)</p>
                  <p className="font-medium text-slate-900 dark:text-white">
                    {onboardingRevenueLabel(tenant.onboardingMonthlyRevenue)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 text-xs">Tamanho da equipe</p>
                  <p className="font-medium text-slate-900 dark:text-white">
                    {onboardingTeamSizeLabel(tenant.onboardingTeamSize)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 text-xs">Como conheceu a iDelivery</p>
                  <p className="font-medium text-slate-900 dark:text-white">
                    {onboardingHowHeardLabel(tenant.onboardingHowHeard)}
                  </p>
                </div>
                {tenant.onboardingReferralCode ? (
                  <div>
                    <p className="text-slate-500 text-xs">Código de indicação</p>
                    <p className="font-medium text-slate-900 dark:text-white">{tenant.onboardingReferralCode}</p>
                  </div>
                ) : null}
                {storeAddressLine ? (
                  <div className={tenant.onboardingReferralCode ? '' : 'md:col-span-2'}>
                    <p className="text-slate-500 text-xs">Endereço do estabelecimento</p>
                    <p className="font-medium text-slate-900 dark:text-white">{storeAddressLine}</p>
                  </div>
                ) : null}
                {tenant.onboardingSurveyCompletedAt ? (
                  <div className="md:col-span-2">
                    <p className="text-slate-500 text-xs">Onboarding concluído em</p>
                    <p className="font-medium text-slate-900 dark:text-white">
                      {formatDate(tenant.onboardingSurveyCompletedAt)}
                    </p>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Histórico de Assinatura */}
          {subscriptionHistory.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="p-6 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <History className="h-5 w-5 text-indigo-500" /> Histórico de Assinatura
                </h2>
              </div>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {subscriptionHistory.map((log) => {
                  const changes = ((log.changes ?? {}) as Record<string, unknown>)
                  const action = String(changes.action ?? log.action)
                  const after = (changes.after ?? null) as Record<string, unknown> | null
                  const label =
                    action === 'RENEW_30' ? '+30 dias'
                    : action === 'RENEW_90' ? '+90 dias'
                    : action === 'RENEW_CUSTOM' ? `+${after ? '?' : '?'} dias (custom)`
                    : action === 'SET_EXPIRY' ? `Data definida manualmente`
                    : action === 'CHANGE_PLAN' ? `Plano → ${after?.subscriptionPlan ?? '?'}`
                    : action === 'CHANGE_TIER' ? `Tier → ${after?.subscriptionTier ?? 'Legado'}`
                    : action === 'SUSPEND' ? 'Suspenso'
                    : action === 'REACTIVATE' ? 'Reativado'
                    : action

                  const colorClass =
                    action === 'SUSPEND' ? 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400'
                    : action === 'REACTIVATE' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                    : action === 'CHANGE_PLAN' ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400'
                    : 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'

                  return (
                    <li key={log.id} className="flex items-start gap-3 px-6 py-3">
                      <span className={`inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-bold whitespace-nowrap ${colorClass}`}>
                        {label}
                      </span>
                      <div className="flex-1 min-w-0">
                          {after?.subscriptionEnds != null && (
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            Vencimento: <span className="font-semibold">{formatDate(new Date(String(after?.subscriptionEnds)))}</span>
                          </p>
                        )}
                        <p className="text-[10px] text-slate-400 mt-0.5">{formatDate(log.createdAt)}</p>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}

          {/* Pedidos Recentes da Loja */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Últimos Pedidos</h2>
              <Link href={`/admin/orders?tenantId=${tenant.id}`} className="text-sm text-blue-600 hover:underline">Ver todos</Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50 dark:bg-slate-800/50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Pedido</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Cliente</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Valor</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {tenant.orders.map((order) => (
                    <tr key={order.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-slate-900 dark:text-white">
                        #{order.orderNumber}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600 dark:text-slate-400">
                        {order.customerName || 'Cliente'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-900 dark:text-white">
                        {formatCurrency(order.total)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="px-2 py-1 rounded-full text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                          {ORDER_STATUS_LABELS[order.status]}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Coluna da Direita: Métricas de Uso e Configurações */}
        <div className="space-y-8">
          {/* Métricas de Uso */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-6">Métricas de Uso</h2>
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-slate-100 dark:bg-slate-800 rounded-lg">
                    <Package className="h-5 w-5 text-slate-600" />
                  </div>
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Produtos</span>
                </div>
                <span className="font-bold text-slate-900 dark:text-white">{tenant._count.products}</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-slate-100 dark:bg-slate-800 rounded-lg">
                    <Users className="h-5 w-5 text-slate-600" />
                  </div>
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Clientes</span>
                </div>
                <span className="font-bold text-slate-900 dark:text-white">{tenant._count.users}</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-slate-100 dark:bg-slate-800 rounded-lg">
                    <ShoppingBag className="h-5 w-5 text-slate-600" />
                  </div>
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Total Pedidos</span>
                </div>
                <span className="font-bold text-slate-900 dark:text-white">{tenant._count.orders}</span>
              </div>
            </div>
          </div>

          {/* Configurações da Plataforma para este Tenant */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-6">Taxas Personalizadas</h2>
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-500 uppercase">Comissão da Plataforma (%)</label>
                <TenantCommissionEditor
                  tenantId={tenant.id}
                  defaultCommissionPercent={(tenant.platformCommission || 0.05) * 100}
                />
              </div>
              <div className="p-4 bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-800 rounded-xl">
                <p className="text-[10px] text-blue-700 dark:text-blue-400 leading-relaxed">
                  Ganhos estimados da plataforma com esta loja: <br/>
                  <span className="text-sm font-bold">{formatCurrency(platformCommission)}</span>
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Carteira do Lojista</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Ajuste manual do saldo do tenant (credito, debito ou definicao direta), com auditoria.
            </p>
            <TenantWalletEditor
              tenantId={tenant.id}
              tenantName={tenant.name}
              currentBalance={tenant.balance || 0}
            />
          </div>

          {/* Ações de Perigo */}
          <div className="bg-red-50 dark:bg-red-900/10 rounded-2xl border border-red-100 dark:border-red-900/30 p-6">
            <h2 className="text-lg font-bold text-red-700 dark:text-red-400 mb-4">Área Crítica</h2>
            <TenantDeleteButton
              tenantId={tenant.id}
              tenantSlug={tenant.slug}
              tenantName={tenant.name}
            />
            <p className="text-[10px] text-red-500 mt-2 text-center">Esta ação não pode ser desfeita.</p>
          </div>
        </div>
      </div>
    </div>
  )
}
