import { Suspense } from 'react'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { resolveTenantFromRequest } from '@/lib/tenant/resolver'
import { resolveTenant } from '@/lib/tenant/middleware'
import { prisma } from '@/lib/prisma/client'
import { MenuClient } from '@/components/client/MenuClient'
import { Navigation } from '@/components/landing/Navigation'
import { HeroSection } from '@/components/landing/HeroSection'
import { FeaturesSection } from '@/components/landing/FeaturesSection'
import { StudioSection } from '@/components/landing/StudioSection'
import { BenefitsSection } from '@/components/landing/BenefitsSection'
import { PricingSection } from '@/components/landing/PricingSection'
import { TestimonialsSection } from '@/components/landing/TestimonialsSection'
import { CTASection } from '@/components/landing/CTASection'
import { Footer } from '@/components/landing/Footer'
import { LandingMetaPixel } from '@/components/landing/LandingMetaPixel'
import { LandingHashScroll } from '@/components/landing/LandingHashScroll'
import { DOMAINS } from '@/lib/constants/domains'
import { getAvailabilityStatus, shouldHideUnavailable } from '@/lib/menu/availability'
import { prepareProductForPublicMenu } from '@/lib/menu/complement-product-groups'
import { parseMenuComplementLibrary } from '@/lib/menu/menu-complement-library'
import { mapProductPublicFields } from '@/lib/menu/product-editor-meta'

function LandingContent() {
  return (
    <main className="min-h-screen bg-[#05080f] text-white antialiased">
      <LandingMetaPixel />
      <LandingHashScroll />
      <Navigation />
      <Suspense fallback={<div className="min-h-screen bg-[#05080f]" aria-hidden />}>
        <HeroSection />
      </Suspense>
      <FeaturesSection />
      <StudioSection />
      <BenefitsSection />
      <Suspense fallback={<div className="h-24 bg-[#05080f]" aria-hidden />}>
        <PricingSection />
      </Suspense>
      <TestimonialsSection />
      <CTASection />
      <Footer />
    </main>
  )
}

export default async function HomePage() {
  const headersList = await headers()
  const host = headersList.get('x-host') || headersList.get('host') || ''
  const pathname = headersList.get('x-pathname') || ''
  
  // Normaliza o host (remove porta se houver)
  const normalizedHost = host.split(':')[0]
  
  const appDomain = process.env.NEXT_PUBLIC_APP_DOMAIN || 'painel.idelivery.app'
  const menuDomain = DOMAINS.MENU
  const baseDomain = process.env.NEXT_PUBLIC_BASE_DOMAIN || 'idelivery.app'
  
  // painel.idelivery.app é área administrativa
  // O middleware já trata o redirecionamento, então se chegou aqui é porque não está na raiz
  // ou o middleware não conseguiu redirecionar (fallback)
  if (normalizedHost === appDomain || normalizedHost.startsWith('painel.')) {
    // Se está na raiz, tenta redirecionar (fallback caso middleware não tenha funcionado)
    if (pathname === '/' || pathname === '') {
      redirect('/login')
    }
    // Se não está na raiz, deixa o Next.js tratar (pode ser uma rota dinâmica como [slug])
    // Não retorna null para não interceptar rotas dinâmicas
  }

  // Se for idelivery.app (base domain) na raiz, mostra landing page (SSR para não travar em "Carregando...")
  if ((normalizedHost === baseDomain || normalizedHost === `www.${baseDomain}`) && (pathname === '/' || pathname === '')) {
    return <LandingContent />
  }

  // Padrão: menu.idelivery.app/{slug} ou idelivery.app/{slug}
  // NOTA: Esta lógica foi movida para [slug]/page.tsx para evitar conflitos de roteamento
  // A página raiz agora apenas trata a landing page e redirecionamentos

  // Verifica se é um subdomínio legado (compatibilidade)
  const tenantInfo = await resolveTenantFromRequest()
  
  if (tenantInfo && tenantInfo.isSubdomain) {
    // É um subdomínio legado - busca o tenant e mostra o cardápio
    const tenantId = await resolveTenant(tenantInfo.identifier, true)
    
    if (tenantId) {
      // Busca informações do tenant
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
          menuBackgroundImage: true,
          menuTheme: true,
          menuHeaderStyle: true,
          menuComplementLibrary: true,
        },
      })

      if (tenant) {
        const complementLibrary = parseMenuComplementLibrary(tenant.menuComplementLibrary)

        // Busca categorias e produtos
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
            pizzaMultiFlavorEnabled: true,
            pizzaMultiFlavorMaxSlots: true,
            pizzaMultiFlavorPricingMode: true,
            pizzaMultiFlavorRestrictToSameCategory: true,
            products: {
              where: {
                isActive: true,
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
                tags: true,
                isFeatured: true,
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
                variants: {
                  where: { isActive: true },
                  select: {
                    id: true,
                    name: true,
                    price: true,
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
                    kind: true,
                    groupKey: true,
                    isOutOfStock: true,
                  },
                },
              },
            },
          },
          orderBy: {
            order: 'asc',
          },
        })

        // Busca status de horários
        const operatingHours = await prisma.operatingHours.findMany({
          where: { tenantId: tenant.id },
        })

        const visibleCategories = categories
          .map((category) => {
            const categoryAvailability = getAvailabilityStatus(category)
            const products = category.products
              .map((product) => {
                const productAvailability = getAvailabilityStatus(product, category)
                if (shouldHideUnavailable(productAvailability)) return null
                const prepared = prepareProductForPublicMenu(product, complementLibrary)
                return {
                  ...prepared,
                  ...mapProductPublicFields(prepared),
                  availabilityUnavailable: !productAvailability.available,
                }
              })
              .filter((product): product is NonNullable<typeof product> => Boolean(product))
            if (products.length === 0) return null
            return { ...category, availabilityUnavailable: !categoryAvailability.available, products }
          })
          .filter((category): category is NonNullable<typeof category> => Boolean(category))

        // Retorna o cardápio do lojista
        return <MenuClient tenant={tenant} categories={visibleCategories} operatingHours={operatingHours} />
      }
    }
  }

  // Não é menu.idelivery.app ou não encontrou tenant - mostra landing page
  return <LandingContent />
}
