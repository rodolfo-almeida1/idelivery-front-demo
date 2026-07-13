import { NextRequest, NextResponse } from 'next/server'
import { requireTenantAccess } from '@/lib/auth/require-tenant-access'
import { prisma } from '@/lib/prisma/client'
import { isTenantKitchenPanelEnabled } from '@/lib/tenant/kitchen-panel'

/** Retorna as estações ativas do tenant para o painel KDS mostrar abas/filtros dinâmicos. */
export async function GET(request: NextRequest) {
  const gate = await requireTenantAccess(request, 'kitchen')
  if (!gate.ok) return gate.response
  const tenantId = gate.access.tenantId

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      businessType: true,
      kitchenEnabled: true,
      presencialEnviarCozinha: true,
      presencialBarEnabled: true,
    },
  })

  if (
    !tenant ||
    !isTenantKitchenPanelEnabled({
      businessType: tenant.businessType,
      kitchenEnabled: tenant.kitchenEnabled,
      presencialEnviarCozinha: tenant.presencialEnviarCozinha,
      presencialBarEnabled: tenant.presencialBarEnabled,
    })
  ) {
    return NextResponse.json({ error: 'KDS não ativo' }, { status: 403 })
  }

  const stations = await prisma.prepStation.findMany({
    where: { tenantId, isActive: true, kdsEnabled: true },
    orderBy: { sortOrder: 'asc' },
    select: { slug: true, name: true, color: true, icon: true },
  })

  // Se não há estações cadastradas, retorna as legadas habilitadas
  if (stations.length === 0) {
    const fallback = []
    if (tenant.presencialEnviarCozinha) {
      fallback.push({ slug: 'kitchen', name: 'Cozinha', color: '#0ea5e9', icon: '🍳' })
    }
    if (tenant.presencialBarEnabled) {
      fallback.push({ slug: 'bar', name: 'Bar / Copa', color: '#8b5cf6', icon: '🍹' })
    }
    return NextResponse.json(fallback)
  }

  return NextResponse.json(stations)
}
