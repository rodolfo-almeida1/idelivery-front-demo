import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { requirePresencialEnabled } from '@/lib/presencial/presencial-api-access'

/** Estações de preparo disponíveis para o app garçom (filtradas por garcomCanSend). */
export async function GET(request: NextRequest) {
  const gate = await requirePresencialEnabled(request)
  if (!gate.ok) return gate.response

  const stations = await prisma.prepStation.findMany({
    where: {
      tenantId: gate.access.tenantId,
      isActive: true,
      garcomCanSend: true,
    },
    orderBy: { sortOrder: 'asc' },
    select: { slug: true, name: true, color: true, icon: true, kdsEnabled: true },
  })

  if (stations.length > 0) return NextResponse.json(stations)

  // Fallback: estações legadas baseadas nas flags do tenant
  const tenant = await prisma.tenant.findUnique({
    where: { id: gate.access.tenantId },
    select: {
      presencialEnviarCozinha: true,
      presencialBarEnabled: true,
      presencialGarcomEnviarCozinha: true,
      presencialGarcomEnviarBar: true,
    },
  })

  const fallback = []
  if (tenant?.presencialEnviarCozinha && tenant.presencialGarcomEnviarCozinha !== false) {
    fallback.push({ slug: 'kitchen', name: 'Cozinha', color: '#0ea5e9', icon: '🍳', kdsEnabled: true })
  }
  if (tenant?.presencialBarEnabled && tenant.presencialGarcomEnviarBar !== false) {
    fallback.push({ slug: 'bar', name: 'Bar / Copa', color: '#8b5cf6', icon: '🍹', kdsEnabled: true })
  }

  return NextResponse.json(fallback)
}
