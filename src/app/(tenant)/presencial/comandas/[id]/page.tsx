import { getEffectiveTenantIdForLayout } from '@/lib/auth/impersonation'
import { redirect, notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma/client'
import { ComandaDetailClient } from '@/components/presencial/ComandaDetailClient'
import { SalaoSubnav } from '@/components/presencial/SalaoSubnav'
import { getAvailabilityStatus } from '@/lib/menu/availability'

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function PresencialComandaDetailPage({ params }: PageProps) {
  const tenantId = await getEffectiveTenantIdForLayout()
  if (!tenantId) redirect('/login')

  const { id } = await params

  const comanda = await prisma.comanda.findFirst({
    where: { id, tenantId },
    include: {
      mesa: { select: { id: true, name: true, status: true } },
      items: {
        include: {
          product: {
            select: { id: true, name: true, image: true },
          },
        },
        orderBy: { createdAt: 'asc' },
      },
    },
  })

  if (!comanda) notFound()

  const comandaJson = JSON.parse(JSON.stringify(comanda))

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      presencialEnviarCozinha: true,
      presencialImprimirComanda: true,
    },
  })

  const categories = await prisma.category.findMany({
    where: { tenantId, isActive: true },
    orderBy: { order: 'asc' },
    select: {
      id: true,
      name: true,
      availabilityEnabled: true,
      availabilitySchedule: true,
      availabilityMode: true,
      products: {
        where: { isActive: true, menuVisibility: { in: ['BOTH', 'SALAO'] } },
        orderBy: { order: 'asc' },
        select: {
          id: true,
          name: true,
          price: true,
          image: true,
          availabilityEnabled: true,
          availabilitySchedule: true,
          availabilityMode: true,
        },
      },
    },
  })

  const availableCategories = categories
    .map((category) => {
      const products = category.products.filter((product) => getAvailabilityStatus(product, category).available)
      return products.length ? { ...category, products } : null
    })
    .filter((category): category is NonNullable<typeof category> => Boolean(category))

  return (
    <div className="w-full p-4 md:p-6">
      <div className="mb-4">
        <SalaoSubnav />
      </div>
      <ComandaDetailClient
        initialComanda={comandaJson}
        categories={availableCategories}
        presencialEnviarCozinha={tenant?.presencialEnviarCozinha ?? false}
        presencialImprimirComanda={tenant?.presencialImprimirComanda ?? false}
      />
    </div>
  )
}
