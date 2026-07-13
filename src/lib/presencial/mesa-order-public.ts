import { prisma } from '@/lib/prisma/client'

export async function resolveMesaOrderPublicContext(slug: string, mesaId: string) {
  const tenant = await prisma.tenant.findFirst({
    where: { slug: slug.trim() },
    select: { id: true, presencialEnabled: true, name: true },
  })
  if (!tenant?.presencialEnabled) return null

  const mesa = await prisma.mesa.findFirst({
    where: { id: mesaId.trim(), tenantId: tenant.id },
    select: { id: true, name: true, status: true },
  })
  if (!mesa) return null

  return { tenant, mesa }
}
