import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { fetchNeighborhoodNamesForCity, normalizeOsmNeighborhoodKey } from '@/lib/geo/osm-neighborhoods'
import { deliveryZoneBelongsToCity, normalizeDeliveryZoneKey } from '@/lib/tenant/delivery-zone-city'

type RowInput = {
  neighborhood?: string
  enabled?: boolean
  deliveryFee?: number
  minOrderValue?: number | null
  estimatedTime?: number | null
}

/** Substitui todas as zonas de um município por uma zona por bairro ativo (taxa/mínimo/tempo por linha). */
export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = (await request.json().catch(() => ({}))) as {
      city?: string
      state?: string
      wholeCity?: boolean
      deliveryFee?: number
      minOrderValue?: number | null
      estimatedTime?: number | null
      rows?: RowInput[]
    }

    const city = String(body.city || '').trim()
    const state = String(body.state || '').trim().toUpperCase()
    if (!city || !state || state.length !== 2) {
      return NextResponse.json({ error: 'Cidade e UF válidos são obrigatórios' }, { status: 400 })
    }

    const wholeCity = Boolean(body.wholeCity)
    const rows = Array.isArray(body.rows) ? body.rows : []
    const activeRows = rows
      .map((r) => ({
        neighborhood: String(r.neighborhood || '').trim(),
        enabled: Boolean(r.enabled),
        deliveryFee: Math.max(0, Number(r.deliveryFee) || 0),
        minOrderValue:
          r.minOrderValue === null || r.minOrderValue === undefined || Number.isNaN(Number(r.minOrderValue))
            ? null
            : Math.max(0, Number(r.minOrderValue)),
        estimatedTime:
          r.estimatedTime === null || r.estimatedTime === undefined || Number.isNaN(Number(r.estimatedTime))
            ? null
            : Math.max(0, Math.floor(Number(r.estimatedTime))),
      }))
      .filter((r) => r.neighborhood.length > 0)

    let osmList: string[] = []
    try {
      const osmRes = await fetchNeighborhoodNamesForCity(city, state)
      osmList = osmRes.neighborhoods || []
    } catch (osmErr) {
      console.warn(
        '[sync-city] Overpass/Nominatim indisponível ou timeout — salvando só com bairros do formulário:',
        osmErr
      )
    }
    const osmKeys = new Set(osmList.map((x) => normalizeOsmNeighborhoodKey(x)))
    const formKeys = new Set(
      rows
        .map((r) => normalizeDeliveryZoneKey(String(r.neighborhood || '')))
        .filter((k) => k.length > 0)
    )

    const existing = await prisma.deliveryZone.findMany({
      where: { tenantId },
      select: { id: true, city: true, state: true, name: true, neighborhoods: true },
    })

    const idsToDelete = existing
      .filter((z) =>
        deliveryZoneBelongsToCity(
          { city: z.city, state: z.state, name: z.name, neighborhoods: z.neighborhoods || [] },
          city,
          state,
          { osmNeighborhoodKeys: osmKeys, formNeighborhoodKeys: formKeys }
        )
      )
      .map((z) => z.id)

    const toCreate = activeRows.filter((r) => r.enabled)

    const wholeCityZone = wholeCity
      ? {
          deliveryFee: Math.max(0, Number(body.deliveryFee) || 0),
          minOrderValue:
            body.minOrderValue === null || body.minOrderValue === undefined || Number.isNaN(Number(body.minOrderValue))
              ? null
              : Math.max(0, Number(body.minOrderValue)),
          estimatedTime:
            body.estimatedTime === null || body.estimatedTime === undefined || Number.isNaN(Number(body.estimatedTime))
              ? null
              : Math.max(0, Math.floor(Number(body.estimatedTime))),
        }
      : null

    await prisma.$transaction(
      async (tx) => {
        if (idsToDelete.length > 0) {
          await tx.order.updateMany({
            where: { tenantId, deliveryZoneId: { in: idsToDelete } },
            data: { deliveryZoneId: null },
          })
          await tx.deliveryZone.deleteMany({
            where: { id: { in: idsToDelete } },
          })
        }
        if (wholeCityZone) {
          await tx.deliveryZone.create({
            data: {
              tenantId,
              name: `${city} (toda a cidade)`,
              type: 'NEIGHBORHOOD',
              city,
              state,
              neighborhoods: [],
              price: wholeCityZone.deliveryFee,
              minOrderValue: wholeCityZone.minOrderValue,
              estimatedTime: wholeCityZone.estimatedTime,
              isActive: true,
            },
          })
          return
        }
        for (const r of toCreate) {
          await tx.deliveryZone.create({
            data: {
              tenantId,
              name: `${city} - ${r.neighborhood}`,
              type: 'NEIGHBORHOOD',
              city,
              state,
              neighborhoods: [r.neighborhood],
              price: r.deliveryFee,
              minOrderValue: r.minOrderValue,
              estimatedTime: r.estimatedTime,
              isActive: true,
            },
          })
        }
      },
      { maxWait: 10_000, timeout: 60_000 }
    )

    return NextResponse.json({
      success: true,
      removed: idsToDelete.length,
      created: wholeCity ? 1 : toCreate.length,
      wholeCity,
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[POST /api/delivery-areas/sync-city]', e)
    return NextResponse.json(
      {
        error: 'Erro ao salvar bairros da cidade',
        detail: msg,
      },
      { status: 500 }
    )
  }
}
