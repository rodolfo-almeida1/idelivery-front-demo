import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma/client'
import { MesaMenuClient } from '@/components/presencial/MesaMenuClient'
import { loadPublicMenuCatalogForTenant } from '@/lib/menu/load-public-menu-catalog'
import type { Metadata } from 'next'

interface Props {
  params: { slug: string; mesaId: string }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tenant = await prisma.tenant.findUnique({
    where: { slug: params.slug },
    select: { name: true },
  })
  return {
    title: tenant ? `${tenant.name} — Mesa` : 'Cardápio na mesa',
  }
}

export default async function MesaOrderPage({ params }: Props) {
  const tenant = await prisma.tenant.findUnique({
    where: { slug: params.slug },
    select: {
      id: true,
      presencialEnabled: true,
      presencialQrExigeMesaAberta: true,
      presencialQrPermitePersonalizar: true,
    },
  })

  if (!tenant?.presencialEnabled) notFound()

  const mesa = await prisma.mesa.findFirst({
    where: { id: params.mesaId, tenantId: tenant.id },
    select: { id: true, name: true },
  })

  if (!mesa) notFound()

  const catalog = await loadPublicMenuCatalogForTenant(tenant.id, { channel: 'salao' })
  if (!catalog || catalog.categories.length === 0) notFound()

  return (
    <MesaMenuClient
      slug={params.slug}
      tenant={catalog.tenant}
      mesa={mesa}
      categories={catalog.categories}
      qrExigeMesaAberta={tenant.presencialQrExigeMesaAberta}
      qrPermitePersonalizar={tenant.presencialQrPermitePersonalizar}
    />
  )
}
