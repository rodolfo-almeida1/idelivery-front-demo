import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'

/** API pública: retorna áreas de entrega por slug do tenant (para checkout do cliente) */
export async function GET(request: NextRequest) {
  try {
    const slug = request.nextUrl.searchParams.get('slug') || request.nextUrl.searchParams.get('tenantSlug')
    if (!slug) {
      return NextResponse.json({ error: 'Slug é obrigatório' }, { status: 400 })
    }

    const tenant = await prisma.tenant.findUnique({
      where: { slug },
      select: { id: true },
    })
    if (!tenant) {
      return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })
    }

    const zones = await prisma.deliveryZone.findMany({
      where: { tenantId: tenant.id, isActive: true },
      orderBy: { createdAt: 'asc' },
    })

    return NextResponse.json({
      areas: zones.map((z: any) => {
        const zoneType = String(z.type || 'NEIGHBORHOOD')
        const rawNeighborhoods = Array.isArray(z.neighborhoods) ? z.neighborhoods : []
        const zoneName = String(z.name || '').trim()
        const hasWholeCityInName = /\(toda a cidade\)/i.test(zoneName)

        /** CUSTOM guarda vértices lat,lng — não expor no checkout como nomes de bairro */
        let neighborhoods =
          zoneType === 'CUSTOM'
            ? zoneName
              ? [zoneName]
              : []
            : [...rawNeighborhoods]

        /** Legado: uma zona por bairro com nome só em `name` e array vazio — expõe como lista para o checkout. */
        if (neighborhoods.length === 0 && zoneName && !hasWholeCityInName) {
          neighborhoods = [zoneName]
        }

        const isWholeCity = rawNeighborhoods.length === 0 && hasWholeCityInName

        const city =
          z.city ||
          (isWholeCity && zoneName
            ? zoneName.replace(/\s*\([^)]*toda a cidade[^)]*\)\s*$/i, '').trim()
            : '') ||
          (typeof z.name === 'string' && z.name.includes(' - ')
            ? z.name.split(' - ')[0]?.trim() || ''
            : '')

        return {
          id: z.id,
          type: zoneType,
          name: z.name,
          city: city || '',
          state: z.state || '',
          neighborhoods,
          deliveryFee: z.price || 0,
          minOrderValue: z.minOrderValue,
          estimatedTime: z.estimatedTime,
        }
      }),
    })
  } catch (error) {
    console.error('Error fetching public delivery areas:', error)
    return NextResponse.json({ error: 'Erro ao buscar áreas de entrega' }, { status: 500 })
  }
}
