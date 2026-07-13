import { Suspense } from 'react'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { isMenuHost } from '@/lib/constants/domains'
import { prisma } from '@/lib/prisma/client'
import { resolveTenant } from '@/lib/tenant/middleware'
import { resolveTenantFromRequest } from '@/lib/tenant/resolver'
import { MenuClient } from '@/components/client/MenuClient'
import { TenantStatus } from '@prisma/client'
import { checkOperatingHours } from '@/lib/utils/operating-hours'
import { isStoreOperationallyPaused, isSubscriptionAccountBlocked } from '@/lib/tenant/blocking'
import { formatStoreAddressLine } from '@/lib/tenant/format-store-address'
import { getAvailabilityStatus, shouldHideUnavailable } from '@/lib/menu/availability'
import { prepareProductForPublicMenu } from '@/lib/menu/complement-product-groups'
import { parseMenuComplementLibrary } from '@/lib/menu/menu-complement-library'
import { mapProductPublicFields } from '@/lib/menu/product-editor-meta'
import { isProductAvailableByRecipe } from '@/lib/inventory/stock-service'

export const dynamic = 'force-dynamic'
export const dynamicParams = true
export const revalidate = 0

interface PageProps {
  params: {
    slug: string
  }
}

// ─── OG metadata dinâmico por loja ───────────────────────────────────────────
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = params
  const tenantId = await resolveTenant(slug, false)
  if (!tenantId) return {}

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { name: true, logo: true, slug: true },
  })
  if (!tenant) return {}

  const title = `${tenant.name} — Cardápio`
  const description = `Veja o cardápio completo de ${tenant.name} e faça seu pedido online.`
  const logoUrl = tenant.logo && tenant.logo.startsWith('http') ? tenant.logo : null

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      ...(logoUrl
        ? { images: [{ url: logoUrl, width: 512, height: 512, alt: tenant.name }] }
        : {}),
    },
    twitter: {
      card: 'summary',
      title,
      description,
      ...(logoUrl ? { images: [logoUrl] } : {}),
    },
  }
}

export default async function MenuPage({ params }: PageProps) {
  const { slug } = params
  
  console.log(`[MenuPage] Iniciando resolução para slug: ${slug}`)

  // Primeiro tenta pelo slug dos params (sempre disponível e mais confiável)
  let tenantId: string | null = await resolveTenant(slug, false)
  console.log(`[MenuPage] Resultado resolveTenant para slug "${slug}": ${tenantId || 'não encontrado'}`)

  // Se não encontrou pelo slug, tenta por subdomínio (se disponível)
  if (!tenantId) {
    const tenantInfo = await resolveTenantFromRequest()
    if (tenantInfo) {
      tenantId = await resolveTenant(tenantInfo.identifier, tenantInfo.isSubdomain)
    }
  }

  if (!tenantId) {
    const host = (headers().get('x-host') || headers().get('host') || '').split(':')[0]
    if (isMenuHost(host)) {
      redirect(`/loja-nao-encontrada?tentativa=${encodeURIComponent(slug)}`)
    }
    console.error(`[MenuPage] Tenant não encontrado para slug: ${slug}`)
    notFound()
  }

  // Busca informações do tenant (incluindo status, configurações de entrega e fidelidade)
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      id: true,
      name: true,
      slug: true,
      logo: true,
      primaryColor: true,
      secondaryColor: true,
      minOrderValue: true,
      defaultEstimatedDeliveryMinutes: true,
      defaultEstimatedPickupMinutes: true,
      menuBackgroundImage: true,
      menuTheme: true,
      menuHeaderStyle: true,
      menuHeaderShowStoreName: true,
      menuHeaderBackgroundImage: true,
      menuHeaderBackgroundImageMobile: true,
      storeStreet: true,
      storeNumber: true,
      storeComplement: true,
      storeNeighborhood: true,
      storeCity: true,
      storeState: true,
      storeZipCode: true,
      menuShowStoreAddress: true,
      menuHideZeroPrices: true,
      menuShowProductImages: true,
      menuWelcomePopupSettings: true,
      salgateriaPartyOrderingEnabled: true,
      salgateriaRetailLabel: true,
      salgateriaPartyLabel: true,
      salgateriaChoiceTitle: true,
      salgateriaChoiceSubtitle: true,
      salgateriaRetailDescription: true,
      salgateriaPartyDescription: true,
      salgateriaRetailImage: true,
      salgateriaPartyImage: true,
      salgateriaPartyMinUnits: true,
      salgateriaFestaMinQuantity: true,
      salgateriaFestaQuantityStep: true,
      salgateriaPartyOutsideHoursEnabled: true,
      salgateriaClosedHoursMinUnitsEnabled: true,
      salgateriaWholesaleWizardEnabled: true,
      salgateriaPartyPartialPaymentEnabled: true,
      salgateriaContactCardEnabled: true,
      salgateriaContactPhone: true,
      salgateriaContactLabel: true,
      salgateriaContactDescription: true,
      salgateriaContactAction: true,
      salgateriaContactWindows: true,
      buttonColor: true,
      businessType: true,
      pizzaCategoryMixSurchargeRules: true,
      menuComplementLibrary: true,
      status: true,
      isBlocked: true,
      storePaused: true,
      blockedReason: true,
      subscriptionPlan: true,
      subscriptionEnds: true,
      loyaltyProgram: {
        select: { pointsPerReal: true },
      },
    },
  })

  if (!tenant) {
    notFound()
  }

  // Busca áreas de entrega para tempo estimado e localização
  const deliveryZones = await prisma.deliveryZone.findMany({
    where: { tenantId, isActive: true },
    select: { name: true, neighborhoods: true, estimatedTime: true },
    orderBy: { createdAt: 'asc' },
    take: 20,
  })

  // Monta tempo de entrega conforme config do lojista
  const estimatedTimes = deliveryZones
    .map((z) => z.estimatedTime)
    .filter((t): t is number => t != null)
  const defaultMin = tenant.defaultEstimatedDeliveryMinutes ?? null
  const minTime = estimatedTimes.length > 0 ? Math.min(...estimatedTimes) : defaultMin ?? null
  const maxTime = estimatedTimes.length > 0 ? Math.max(...estimatedTimes) : defaultMin ?? null
  const pickupMinutes =
    tenant.defaultEstimatedPickupMinutes != null && tenant.defaultEstimatedPickupMinutes > 0
      ? tenant.defaultEstimatedPickupMinutes
      : defaultMin

  // Endereço no cardápio: só dados da loja (cadastro em Perfil), nunca zona de entrega
  const locationLabel =
    tenant.menuShowStoreAddress === true ? formatStoreAddressLine(tenant) : null

  const tenantWithConfig = {
    ...tenant,
    estimatedDeliveryMin: minTime,
    estimatedDeliveryMax: maxTime,
    estimatedPickupMinutes: pickupMinutes,
    locationLabel,
  }

  console.log(`[MenuPage] Dados do Tenant carregados do DB:`, {
    id: tenant.id,
    name: tenant.name,
    menuTheme: tenant.menuTheme,
    buttonColor: tenant.buttonColor,
    primaryColor: tenant.primaryColor,
    secondaryColor: tenant.secondaryColor
  })

  // Verifica se a loja está pausada/bloqueada sem expor motivo financeiro ao cliente final.
  const isPaused =
    isStoreOperationallyPaused(tenant) ||
    tenant.status !== TenantStatus.ACTIVE ||
    isSubscriptionAccountBlocked({
      status: tenant.status,
      isBlocked: Boolean(tenant.isBlocked),
      blockedReason: tenant.blockedReason,
      subscriptionPlan: tenant.subscriptionPlan,
      subscriptionEnds: tenant.subscriptionEnds,
    })
  if (isPaused) {
    const isManualPause = isStoreOperationallyPaused(tenant)
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 px-4">
        <div className="max-w-lg rounded-2xl border border-amber-500/40 bg-slate-900 p-6 text-center">
          <h1 className="text-xl font-bold text-amber-300">Cardápio temporariamente indisponível</h1>
          <p className="mt-2 text-sm text-slate-300">
            {isManualPause
              ? 'Esta loja está pausada no momento e voltará a atender em breve.'
              : 'Esta loja está indisponível no momento e voltará a atender em breve.'}
          </p>
        </div>
      </div>
    )
  }

  const complementLibrary = parseMenuComplementLibrary(tenant.menuComplementLibrary)
  const bulkPricingGroups = await prisma.bulkPricingGroup.findMany({
    where: { tenantId: tenant.id },
    select: {
      id: true,
      name: true,
      mixFlavors: true,
      quantityPriceTiers: true,
      quantityFlavorLimits: true,
    },
    orderBy: { createdAt: 'asc' },
  })

  // Busca categorias e produtos da loja ativa
  const categories = await prisma.category.findMany({
    where: {
      tenantId: tenant.id,
      isActive: true,
    },
    select: {
      id: true,
      name: true,
      description: true,
      image: true,
      order: true,
      isActive: true,
      availabilityEnabled: true,
      availabilitySchedule: true,
      availabilityMode: true,
      salesChannel: true,
      pizzaMultiFlavorEnabled: true,
      pizzaMultiFlavorMaxSlots: true,
      pizzaMultiFlavorPricingMode: true,
      pizzaMultiFlavorRestrictToSameCategory: true,
      menuTemplateKey: true,
      defaultOptionGroups: true,
      products: {
        where: {
          isActive: true,
          menuVisibility: { in: ['BOTH', 'DELIVERY'] },
          OR: [
            { trackStock: false },
            { AND: [{ trackStock: true }, { stockQty: { gt: 0 } }] },
            { stockQty: null },
          ],
        },
        orderBy: {
          order: 'asc',
        },
        select: {
          id: true,
          name: true,
          description: true,
          image: true,
          price: true,
          comparePrice: true,
          discountPercent: true,
          catalogDiscountType: true,
          discountFixedAmount: true,
          tags: true,
          isFeatured: true,
          salesChannel: true,
          partyUnitCount: true,
          availabilityEnabled: true,
          availabilitySchedule: true,
          availabilityMode: true,
          isBuildYourOwn: true,
          autoScrollGroups: true,
          buildYourOwnRecheiosLabel: true,
          buildYourOwnBasePrice: true,
          buildYourOwnMinRecheios: true,
          buildYourOwnMaxRecheiosIncluded: true,
          buildYourOwnPricePerExtraRecheio: true,
          buildYourOwnMaxExtrasIncluded: true,
          buildYourOwnPricePerExtraAdicional: true,
          buildYourOwnCustomGroups: true,
          trackStock: true,
          stockQty: true,
          recipeItems: {
            select: {
              quantity: true,
              ingredient: {
                select: {
                  id: true,
                  name: true,
                  unit: true,
                  trackStock: true,
                  stockQty: true,
                },
              },
            },
          },
          variants: {
            where: { isActive: true },
            select: {
              id: true,
              name: true,
              price: true,
              variantGroup: true,
              bulkPricingGroupId: true,
              bulkPricingGroup: {
                select: {
                  id: true,
                  mixFlavors: true,
                  quantityPriceTiers: true,
                  quantityFlavorLimits: true,
                },
              },
            },
          },
          extras: {
            where: {
              isActive: true,
              isOutOfStock: false,
            },
            select: {
              id: true,
              name: true,
              price: true,
              maxQuantity: true,
              kind: true,
              groupKey: true,
              isOutOfStock: true,
              chargeEvenIfIncluded: true,
            },
          },
        },
      },
    },
    orderBy: {
      order: 'asc',
    },
  })

  // Busca status de horários e se está aberto/fechado
  const operatingHours = await prisma.operatingHours.findMany({
    where: { tenantId: tenant.id },
  })
  const operatingStatus = await checkOperatingHours(tenant.id)

  // Busca avaliações públicas para exibir no cardápio
  // Calcula média geral de avaliações da loja
  const reviewsData = await prisma.review.findMany({
    where: { tenantId: tenant.id },
    select: {
      rating: true,
    },
    take: 100,
  })

  const averageRating = reviewsData.length > 0
    ? reviewsData.reduce((sum, r) => sum + r.rating, 0) / reviewsData.length
    : 0

  // Adiciona avaliações aos produtos (por enquanto, média geral da loja)
  // TODO: Implementar cálculo por produto quando houver relação direta
  const categoriesWithReviews = categories
    .map((category) => {
      const categoryAvailability = getAvailabilityStatus(category)

      const products = category.products
        .map((product) => {
          const productAvailability = getAvailabilityStatus(product, category)
          if (shouldHideUnavailable(productAvailability)) return null
          if (
            !isProductAvailableByRecipe({
              id: product.id,
              name: product.name,
              trackStock: product.trackStock,
              stockQty: product.stockQty,
              recipeItems: product.recipeItems,
            })
          ) {
            return null
          }
          const prepared = prepareProductForPublicMenu(product, complementLibrary)
          return {
            ...prepared,
            ...mapProductPublicFields(prepared),
            availabilityUnavailable: !productAvailability.available,
            averageRating: averageRating,
            totalReviews: reviewsData.length,
          }
        })
        .filter((product): product is NonNullable<typeof product> => Boolean(product))

      if (products.length === 0) return null
      return {
        ...category,
        availabilityUnavailable: !categoryAvailability.available,
        products,
      }
    })
    .filter((category): category is NonNullable<typeof category> => Boolean(category))

  const now = new Date()
  const activeCampaigns = await prisma.promotion.findMany({
    where: {
      tenantId: tenant.id,
      isActive: true,
      startDate: { lte: now },
      endDate: { gte: now },
    },
    select: { productIds: true },
  })
  const campaignPromotionProductIds = [...new Set(activeCampaigns.flatMap((c) => c.productIds))]

  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-gray-50">Carregando cardápio…</div>}>
      <MenuClient
        tenant={tenantWithConfig}
        categories={categoriesWithReviews}
        operatingHours={operatingHours}
        operatingStatus={operatingStatus}
        isPaused={isPaused}
        campaignPromotionProductIds={campaignPromotionProductIds}
        bulkPricingGroups={bulkPricingGroups}
      />
    </Suspense>
  )
}

