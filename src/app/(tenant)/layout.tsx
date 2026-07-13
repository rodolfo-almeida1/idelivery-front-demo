import { cookies } from 'next/headers'
import { UserRole } from '@prisma/client'
import { getCurrentSession } from '@/lib/auth/config'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma/client'
import { TenantLayoutClient } from './layout-client'
import { TenantProvider } from '@/contexts/TenantContext'
import { canAccessTenantArea } from '@/lib/auth/impersonation'
import { loadTenantAccessForUser } from '@/lib/auth/load-tenant-access'
import type { TenantScope } from '@/lib/auth/tenant-permissions'
import { isSubscriptionAccountBlocked } from '@/lib/tenant/blocking'
import { printersFromTenant } from '@/lib/print/printer-devices'
import { isTenantKitchenPanelEnabled } from '@/lib/tenant/kitchen-panel'
import { resolveEffectiveSubscriptionTier } from '@/lib/subscriptions/tenant-capabilities'
import {
  resolveCapabilitiesFromTier,
  toClientPlanCapabilities,
} from '@/lib/subscriptions/plan-capabilities'

export default async function TenantLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await getCurrentSession()
  const { allowed, tenantId } = await canAccessTenantArea()

  if (!allowed || !tenantId) {
    redirect('/login')
  }

  const sessionUserId = session?.user?.id
  const [
    tenant,
    announcements,
    recentOrdersCount,
    organicProvisionAcquisition,
    trialIntakeAcquisition,
    sessionUserFlags,
  ] = await Promise.all([
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
          slug: true,
          onboardingCompleted: true,
          presencialEnabled: true,
          presencialGarcomEnabled: true,
          presencialEnviarCozinha: true,
          presencialBarEnabled: true,
          name: true,
          logo: true,
          subscriptionPlan: true,
          subscriptionTier: true,
          subscriptionBillingCycle: true,
          subscriptionEnds: true,
          createdAt: true,
          status: true,
          businessType: true,
          kitchenEnabled: true,
          kitchenMode: true,
          printOnKitchen: true,
          printOnConfirm: true,
          printChannel: true,
          printDevices: true,
          printAssistantEnabled: true,
          thermalPrinterEnabled: true,
          thermalPrinterIP: true,
          thermalPaperWidth: true,
          kitchenThermalPrinterEnabled: true,
          kitchenThermalPrinterIP: true,
          isBlocked: true,
          blockedReason: true,
        },
      }),
      prisma.globalAnnouncement
        .findMany({
          where: { isActive: true },
          orderBy: { createdAt: 'desc' },
        })
        .catch((err) => {
          console.error(
            '[TenantLayout] Avisos globais indisponíveis — verifique migração global_announcements.activityFilter:',
            err
          )
          return []
        }),
      prisma.order.count({
        where: {
          tenantId,
          createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        },
      }),
      prisma.tenantAcquisition.findFirst({
        where: {
          tenantId,
          source: 'admin_master',
          medium: 'organic_provision',
        },
        select: { id: true },
      }),
      prisma.tenantAcquisition.findFirst({
        where: { tenantId, source: 'trial_intake' },
        select: { id: true },
      }),
      sessionUserId
        ? prisma.user.findUnique({
            where: { id: sessionUserId },
            select: {
              role: true,
              trialWelcomeBannerDismissedAt: true,
            },
          })
        : Promise.resolve(null),
    ])

  const needsOnboarding = !tenant?.onboardingCompleted
  const bypassOnboardingForOrganicProvision = organicProvisionAcquisition != null
  const bypassOnboardingForTrialIntake = trialIntakeAcquisition != null
  const cookieStore = await cookies()
  const isMasterImpersonatingTenant =
    session?.user?.role === 'SUPER_ADMIN' &&
    Boolean(cookieStore.get('admin_impersonating_tenant_id')?.value)

  // /onboarding está em app/onboarding/ (fora deste layout), então redirect aqui não causa loop
  // Admin master em impersonação monta o cardápio sem passar pelo onboarding do lojista.
  // Lojas criadas manualmente (organic_provision) já vêm configuradas — não exigem /onboarding.
  if (
    needsOnboarding &&
    !isMasterImpersonatingTenant &&
    !bypassOnboardingForOrganicProvision &&
    !bypassOnboardingForTrialIntake
  ) {
    redirect('/onboarding')
  }

  const now = new Date()
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000
  const isOrganicProvisionAwaitingFirstPassword =
    tenant?.subscriptionPlan === 'FREE' &&
    tenant.subscriptionEnds == null &&
    organicProvisionAcquisition != null

  // Inicia o período de 7 dias quando a loja começa uso real (onboarding concluído).
  if (
    tenant &&
    tenant.subscriptionPlan === 'FREE' &&
    tenant.subscriptionEnds == null &&
    tenant.onboardingCompleted &&
    !isOrganicProvisionAwaitingFirstPassword
  ) {
    const startedAt = new Date()
    const endsAt = new Date(startedAt.getTime() + sevenDaysMs)
    await prisma.tenant.update({
      where: { id: tenantId },
      data: { subscriptionEnds: endsAt },
    })
    tenant.subscriptionEnds = endsAt
  }

  const trialEndsAt =
    tenant?.subscriptionPlan === 'FREE'
      ? tenant.subscriptionEnds != null
        ? tenant.subscriptionEnds
        : isOrganicProvisionAwaitingFirstPassword
          ? null
          : new Date((tenant.createdAt?.getTime() || now.getTime()) + sevenDaysMs)
      : null
  const trialMsRemaining = trialEndsAt ? trialEndsAt.getTime() - now.getTime() : 0
  const trialDaysRemaining = trialEndsAt ? Math.max(0, Math.ceil(trialMsRemaining / (24 * 60 * 60 * 1000))) : 0
  const trialExpired = Boolean(trialEndsAt && trialMsRemaining <= 0)
  const subscriptionBlocked = tenant
    ? isSubscriptionAccountBlocked({
        status: tenant.status,
        isBlocked: Boolean(tenant.isBlocked),
        subscriptionPlan: tenant.subscriptionPlan,
        subscriptionEnds: tenant.subscriptionEnds,
        blockedReason: tenant.blockedReason,
      })
    : false

  const showMenuCopyPrompt =
    Boolean(sessionUserId) &&
    sessionUserFlags?.role === UserRole.TENANT_OWNER &&
    !isMasterImpersonatingTenant &&
    !subscriptionBlocked

  const showFreeTrialStartedWelcome =
    !isMasterImpersonatingTenant &&
    !subscriptionBlocked &&
    sessionUserFlags?.role === UserRole.TENANT_OWNER &&
    organicProvisionAcquisition != null &&
    tenant?.subscriptionPlan === 'FREE' &&
    tenant.subscriptionEnds != null &&
    sessionUserFlags.trialWelcomeBannerDismissedAt == null &&
    !trialExpired

  const isActive7d = recentOrdersCount > 0
  const filteredAnnouncements = announcements.filter((announcement: any) => {
    const planOk =
      !announcement.targetPlans || announcement.targetPlans.length === 0
        ? true
        : announcement.targetPlans.includes(tenant?.subscriptionPlan)

    const statusOk =
      !announcement.targetStatuses || announcement.targetStatuses.length === 0
        ? true
        : announcement.targetStatuses.includes(tenant?.status)

    const activity = announcement.activityFilter || 'ALL'
    const activityOk =
      activity === 'ALL'
        ? true
        : activity === 'ACTIVE_7D'
          ? isActive7d
          : !isActive7d

    return planOk && statusOk && activityOk
  })

  const effectiveTier = tenant
    ? resolveEffectiveSubscriptionTier({
        subscriptionTier: tenant.subscriptionTier,
        subscriptionPlan: tenant.subscriptionPlan,
        subscriptionEnds: tenant.subscriptionEnds,
      })
    : null
  const planCapabilities = toClientPlanCapabilities(
    resolveCapabilitiesFromTier(effectiveTier, tenant?.subscriptionBillingCycle ?? null)
  )

  let tenantScopes: TenantScope[] | 'all' = 'all'
  if (sessionUserId && tenantId && session?.user) {
    const access = await loadTenantAccessForUser(
      sessionUserId,
      tenantId,
      session.user.role ?? 'TENANT_STAFF',
      isMasterImpersonatingTenant
    )
    tenantScopes = access.scopes
  }

  return (
    <TenantProvider tenantId={tenantId}>
      <TenantLayoutClient
        planCapabilities={planCapabilities}
        needsOnboarding={needsOnboarding}
        announcements={filteredAnnouncements}
        tenantSlug={tenant?.slug ?? null}
        tenantId={tenantId}
        tenantLogo={tenant?.logo ?? null}
        presencialEnabled={tenant?.presencialEnabled ?? false}
        presencialGarcomEnabled={tenant?.presencialGarcomEnabled ?? false}
        kitchenEnabled={isTenantKitchenPanelEnabled({
          businessType: tenant?.businessType,
          kitchenEnabled: tenant?.kitchenEnabled,
          presencialEnviarCozinha: tenant?.presencialEnviarCozinha,
          presencialBarEnabled: tenant?.presencialBarEnabled,
        })}
        tenantScopes={tenantScopes}
        isImpersonating={isMasterImpersonatingTenant}
        accessBlocked={subscriptionBlocked}
        accessBlockedReason={tenant?.blockedReason ?? null}
        tenantName={tenant?.name}
        showFreeTrialStartedWelcome={showFreeTrialStartedWelcome}
        showMenuCopyPrompt={showMenuCopyPrompt}
        trialInfo={
          trialEndsAt
            ? {
                isTrialActive: !trialExpired,
                daysRemaining: trialDaysRemaining,
                trialEndsAt: trialEndsAt.toISOString(),
              }
            : null
        }
        printPrefs={{
          businessType: tenant?.businessType ?? null,
          kitchenEnabled: tenant?.kitchenEnabled ?? true,
          kitchenMode: tenant?.kitchenMode ?? 'dashboard',
          printOnKitchen: tenant?.printOnKitchen === true,
          printOnConfirm: tenant?.printOnConfirm === true,
          printChannel:
            tenant?.printChannel === 'mobile' ? 'mobile' : 'computer',
          printDevices: printersFromTenant(tenant ?? {}),
          printAssistantEnabled: tenant?.printAssistantEnabled === true,
          thermalPrinterEnabled: tenant?.thermalPrinterEnabled ?? false,
          thermalPrinterIP: tenant?.thermalPrinterIP ?? null,
          thermalPaperWidth: tenant?.thermalPaperWidth ?? 80,
          kitchenThermalPrinterEnabled: tenant?.kitchenThermalPrinterEnabled ?? false,
          kitchenThermalPrinterIP: tenant?.kitchenThermalPrinterIP ?? null,
        }}
      >
        {children}
      </TenantLayoutClient>
    </TenantProvider>
  )
}
