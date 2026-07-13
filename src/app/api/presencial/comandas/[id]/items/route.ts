import { NextRequest, NextResponse } from 'next/server'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { requirePresencialComandasApi } from '@/lib/presencial/presencial-api-access'
import { getAvailabilityStatus } from '@/lib/menu/availability'
import { getProductStockWarning } from '@/lib/presencial/product-stock-warning'
import { recalcComandaTotals } from '@/lib/presencial/recalc-comanda-totals'
import {
  buildSalaoComandaLine,
  type SalaoComandaProduct,
} from '@/lib/presencial/salao-comanda-item-build'
import { productVisibleOnSalaoMenu, PRISMA_PRODUCT_MENU_SALAO } from '@/lib/menu/menu-catalog-visibility'
import { resolveSalaoPrepDestination, resolvePrepStationSlug } from '@/lib/presencial/resolve-prep-destination'
import { recordTenantPanelAttentionSignal } from '@/lib/tenant/panel-attention-signal'
import { buildSalaoStaffAttentionSummary } from '@/lib/presencial/salao-staff-attention'

type ItemInput = {
  productId: string
  quantity: number
  notes?: string | null
  variantIds?: string[]
  extraIds?: string[]
}

function normalizeQuantity(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) return null
  if (value < 1 || value > 99) return null
  return value
}

function normalizeNotes(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (!text) return null
  return text.slice(0, 300)
}

function normalizeIdList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    .map((id) => id.trim())
}

function normalizeItemInputs(body: Record<string, unknown>): ItemInput[] | null {
  const rawItems = Array.isArray(body.items) ? body.items : [body]
  if (rawItems.length < 1 || rawItems.length > 80) return null

  const out: ItemInput[] = []
  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') return null
    const r = raw as Record<string, unknown>
    const productId = typeof r.productId === 'string' ? r.productId.trim() : ''
    const quantity = normalizeQuantity(r.quantity)
    if (!productId || quantity == null) return null
    const variantIds = normalizeIdList(r.variantIds)
    const extraIds = normalizeIdList(r.extraIds)
    if (variantIds.length > 40 || extraIds.length > 80) return null
    out.push({
      productId,
      quantity,
      notes: normalizeNotes(r.notes),
      variantIds: variantIds.length ? variantIds : undefined,
      extraIds: extraIds.length ? extraIds : undefined,
    })
  }
  return out
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requirePresencialComandasApi(request)
    if (!gate.ok) return gate.response

    const { id: comandaId } = await params
    const comanda = await prisma.comanda.findFirst({
      where: { id: comandaId, tenantId: gate.access.tenantId },
    })
    if (!comanda) {
      return NextResponse.json({ error: 'Comanda não encontrada' }, { status: 404 })
    }
    if (comanda.status === 'CLOSED') {
      return NextResponse.json(
        { error: 'Não é possível adicionar itens em comanda fechada' },
        { status: 400 }
      )
    }

    const body = await request.json().catch(() => ({}))
    const normalizedItems = normalizeItemInputs(body)
    if (!normalizedItems) {
      return NextResponse.json(
        { error: 'Informe productId e quantity inteiro entre 1 e 99' },
        { status: 400 }
      )
    }

    const addedByWaiterId = gate.access.kind === 'waiter' ? gate.access.waiterId : null

    const result = await prisma.$transaction(async (tx) => {
      const freshComanda = await tx.comanda.findFirst({
        where: { id: comandaId, tenantId: gate.access.tenantId, status: 'OPEN' },
        select: { id: true, discount: true },
      })
      if (!freshComanda) throw new Error('COMANDA_NOT_OPEN')

      const productIds = [...new Set(normalizedItems.map((item) => item.productId))]
      const products = await tx.product.findMany({
        where: { id: { in: productIds }, tenantId: gate.access.tenantId, isActive: true },
        select: {
          id: true,
          name: true,
          price: true,
          menuVisibility: true,
          isBuildYourOwn: true,
          buildYourOwnBasePrice: true,
          buildYourOwnMinRecheios: true,
          buildYourOwnMaxRecheiosIncluded: true,
          buildYourOwnPricePerExtraRecheio: true,
          buildYourOwnMaxExtrasIncluded: true,
          buildYourOwnPricePerExtraAdicional: true,
          buildYourOwnCustomGroups: true,
          availabilityEnabled: true,
          availabilitySchedule: true,
          availabilityMode: true,
          trackStock: true,
          stockQty: true,
          variants: {
            where: { isActive: true },
            select: { id: true, name: true, price: true, variantGroup: true },
          },
          extras: {
            where: { isActive: true },
            select: {
              id: true,
              name: true,
              price: true,
              kind: true,
              groupKey: true,
              maxQuantity: true,
              isOutOfStock: true,
              chargeEvenIfIncluded: true,
            },
          },
          salaoPrepDestination: true,
          prepStationSlug: true,
          category: {
            select: {
              availabilityEnabled: true,
              availabilitySchedule: true,
              availabilityMode: true,
              salaoPrepDestination: true,
              salaoAutoSendKitchen: true,
              prepStationSlug: true,
            },
          },
        },
      })
      const productById = new Map(products.map((product) => [product.id, product]))
      const missing = productIds.find((id) => !productById.has(id))
      if (missing) throw new Error('PRODUCT_NOT_FOUND')

      const created = []
      const stockWarnings: string[] = []
      for (const inputItem of normalizedItems) {
        const product = productById.get(inputItem.productId)!
        if (!productVisibleOnSalaoMenu(product.menuVisibility)) {
          throw new Error('PRODUCT_NOT_FOUND')
        }
        if (!getAvailabilityStatus(product, product.category).available) {
          throw new Error(`PRODUCT_SCHEDULE_UNAVAILABLE:${product.name}`)
        }
        const warn = getProductStockWarning(product)
        if (warn) stockWarnings.push(warn)

        const salaoProduct: SalaoComandaProduct = {
          id: product.id,
          name: product.name,
          price: product.price,
          isBuildYourOwn: product.isBuildYourOwn ?? false,
          buildYourOwnBasePrice: product.buildYourOwnBasePrice,
          buildYourOwnMinRecheios: product.buildYourOwnMinRecheios,
          buildYourOwnMaxRecheiosIncluded: product.buildYourOwnMaxRecheiosIncluded,
          buildYourOwnPricePerExtraRecheio: product.buildYourOwnPricePerExtraRecheio,
          buildYourOwnMaxExtrasIncluded: product.buildYourOwnMaxExtrasIncluded,
          buildYourOwnPricePerExtraAdicional: product.buildYourOwnPricePerExtraAdicional,
          buildYourOwnCustomGroups: product.buildYourOwnCustomGroups,
          variants: product.variants,
          extras: product.extras,
        }

        let built: { unitPrice: number; totalPrice: number; notes: string | null }
        try {
          built = buildSalaoComandaLine(salaoProduct, {
            quantity: inputItem.quantity,
            variantIds: inputItem.variantIds,
            extraIds: inputItem.extraIds,
            notes: inputItem.notes,
          })
        } catch (e) {
          throw new Error(
            `ITEM_BUILD:${e instanceof Error ? e.message : 'Seleção inválida'}`
          )
        }

        const prepDestination = resolveSalaoPrepDestination(product)
        const prepStationSlug = resolvePrepStationSlug(product)

        created.push(
          await tx.comandaItem.create({
            data: {
              comandaId,
              productId: product.id,
              quantity: inputItem.quantity,
              unitPrice: built.unitPrice,
              totalPrice: built.totalPrice,
              notes: built.notes,
              addedByWaiterId,
              prepDestination,
              prepStationSlug,
            },
            include: {
              product: { select: { id: true, name: true, image: true } },
            },
          })
        )
      }

      const totals = await recalcComandaTotals(tx, comandaId)
      return {
        item: created[0] ?? null,
        items: created,
        comanda: { subtotal: totals.subtotal, discount: freshComanda.discount, total: totals.total },
        stockWarning: stockWarnings.length ? stockWarnings.join(' · ') : null,
      }
    })

    const itemNames = result.items
      .map((i) => `${i.quantity}x ${i.product?.name ?? 'Item'}`)
      .join(', ')
    const mesaRow = await prisma.comanda.findFirst({
      where: { id: comandaId, tenantId: gate.access.tenantId },
      select: { mesa: { select: { name: true } } },
    })
    let waiterName: string | null = null
    if (addedByWaiterId) {
      const w = await prisma.presencialWaiter.findUnique({
        where: { id: addedByWaiterId },
        select: { name: true },
      })
      waiterName = w?.name ?? null
    }

    void recordTenantPanelAttentionSignal({
      tenantId: gate.access.tenantId,
      kind: 'salao_staff_order',
      orderId: comandaId,
      summary: buildSalaoStaffAttentionSummary({
        mesaName: mesaRow?.mesa?.name ?? null,
        comandaId,
        itemsText: itemNames,
        waiterName,
      }),
    })

    return NextResponse.json(result)
  } catch (error) {
    if (error instanceof Error && error.message === 'COMANDA_NOT_OPEN') {
      return NextResponse.json({ error: 'Comanda não encontrada ou fechada' }, { status: 404 })
    }
    if (error instanceof Error && error.message === 'PRODUCT_NOT_FOUND') {
      return NextResponse.json({ error: 'Produto não encontrado ou inativo' }, { status: 400 })
    }
    if (error instanceof Error && error.message.startsWith('PRODUCT_SCHEDULE_UNAVAILABLE:')) {
      const name = error.message.split(':').slice(1).join(':') || 'Produto'
      return NextResponse.json({ error: `${name} está fora do horário disponível agora` }, { status: 400 })
    }
    if (error instanceof Error && error.message.startsWith('ITEM_BUILD:')) {
      const msg = error.message.split(':').slice(1).join(':') || 'Seleção inválida'
      return NextResponse.json({ error: msg }, { status: 400 })
    }
    console.error('Error adding comanda item:', error)
    return NextResponse.json({ error: 'Erro ao adicionar item' }, { status: 500 })
  }
}
