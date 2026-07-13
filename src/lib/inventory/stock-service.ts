import type { Prisma } from '@prisma/client'
import { formatIngredientQty } from '@/lib/inventory/ingredient-units'

export type StockOrderLine = {
  productId: string
  quantity: number
}

type AggregatedLine = {
  productId: string
  quantity: number
}

type ProductStockRow = {
  id: string
  name: string
  trackStock: boolean
  stockQty: number | null
  recipeItems: Array<{
    quantity: number
    ingredient: {
      id: string
      name: string
      unit: string
      trackStock: boolean
      stockQty: number
    }
  }>
}

function aggregateLines(items: StockOrderLine[]): AggregatedLine[] {
  const map = new Map<string, number>()
  for (const item of items) {
    const qty = Math.max(1, Math.floor(Number(item.quantity || 1)))
    map.set(item.productId, (map.get(item.productId) ?? 0) + qty)
  }
  return [...map.entries()].map(([productId, quantity]) => ({ productId, quantity }))
}

async function loadProductsForStock(
  tx: Prisma.TransactionClient,
  tenantId: string,
  productIds: string[]
): Promise<Map<string, ProductStockRow>> {
  if (productIds.length === 0) return new Map()
  const products = await tx.product.findMany({
    where: { tenantId, id: { in: productIds } },
    select: {
      id: true,
      name: true,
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
    },
  })
  return new Map(products.map((p) => [p.id, p]))
}

function computeIngredientNeeds(
  products: Map<string, ProductStockRow>,
  lines: AggregatedLine[]
): Map<string, { ingredientId: string; name: string; unit: string; trackStock: boolean; needed: number; available: number }> {
  const needs = new Map<
    string,
    { ingredientId: string; name: string; unit: string; trackStock: boolean; needed: number; available: number }
  >()

  for (const line of lines) {
    const product = products.get(line.productId)
    if (!product) continue
    for (const recipe of product.recipeItems) {
      const ing = recipe.ingredient
      const delta = recipe.quantity * line.quantity
      if (delta <= 0) continue
      const existing = needs.get(ing.id)
      if (existing) {
        existing.needed += delta
      } else {
        needs.set(ing.id, {
          ingredientId: ing.id,
          name: ing.name,
          unit: ing.unit,
          trackStock: ing.trackStock,
          needed: delta,
          available: ing.stockQty,
        })
      }
    }
  }
  return needs
}

/** Valida estoque de produto e insumos antes de aceitar o pedido. */
export async function validateStockForOrderLines(
  tx: Prisma.TransactionClient,
  tenantId: string,
  items: StockOrderLine[]
): Promise<{ ok: true } | { ok: false; error: string }> {
  const lines = aggregateLines(items)
  if (lines.length === 0) return { ok: true }

  const products = await loadProductsForStock(
    tx,
    tenantId,
    lines.map((l) => l.productId)
  )

  for (const line of lines) {
    const product = products.get(line.productId)
    if (!product) continue
    if (product.trackStock) {
      const available = product.stockQty ?? 0
      if (available < line.quantity) {
        if (available <= 0) {
          return { ok: false, error: `O produto "${product.name}" está sem estoque no momento.` }
        }
        return {
          ok: false,
          error: `O produto "${product.name}" tem apenas ${available} unidade(s) em estoque.`,
        }
      }
    }
  }

  const ingredientNeeds = computeIngredientNeeds(products, lines)
  for (const need of ingredientNeeds.values()) {
    if (!need.trackStock) continue
    if (need.available + 1e-9 < need.needed) {
      return {
        ok: false,
        error: `Estoque insuficiente de "${need.name}" (${formatIngredientQty(need.available, need.unit)} disponível, ${formatIngredientQty(need.needed, need.unit)} necessário).`,
      }
    }
  }

  return { ok: true }
}

/** Verifica se o produto pode ser vendido com base na ficha técnica (1 unidade). */
export function isProductAvailableByRecipe(
  product: ProductStockRow,
  quantity = 1
): boolean {
  if (product.trackStock && (product.stockQty ?? 0) < quantity) return false
  for (const recipe of product.recipeItems) {
    const ing = recipe.ingredient
    if (!ing.trackStock) continue
    const needed = recipe.quantity * quantity
    if (ing.stockQty + 1e-9 < needed) return false
  }
  return true
}

/** Baixa estoque de produtos e insumos; marca o pedido como processado. */
export async function deductStockForOrder(
  tx: Prisma.TransactionClient,
  params: { tenantId: string; orderId: string; items: StockOrderLine[] }
): Promise<void> {
  const { tenantId, orderId, items } = params
  const lines = aggregateLines(items)
  if (lines.length === 0) return

  const order = await tx.order.findFirst({
    where: { id: orderId, tenantId },
    select: { stockDeducted: true },
  })
  if (!order || order.stockDeducted) return

  const products = await loadProductsForStock(
    tx,
    tenantId,
    lines.map((l) => l.productId)
  )

  for (const line of lines) {
    const product = products.get(line.productId)
    if (!product?.trackStock) continue
    const updated = await tx.product.update({
      where: { id: product.id },
      data: { stockQty: { decrement: line.quantity } },
      select: { stockQty: true },
    })
    const balanceAfter = Math.max(0, updated.stockQty ?? 0)
    if ((updated.stockQty ?? 0) < 0) {
      await tx.product.update({
        where: { id: product.id },
        data: { stockQty: 0 },
      })
    }
    await tx.stockMovement.create({
      data: {
        tenantId,
        orderId,
        productId: product.id,
        kind: 'SALE',
        quantityDelta: -line.quantity,
        balanceAfter,
        notes: `Pedido ${orderId}`,
      },
    })
  }

  const ingredientNeeds = computeIngredientNeeds(products, lines)
  for (const need of ingredientNeeds.values()) {
    if (!need.trackStock || need.needed <= 0) continue
    const updated = await tx.ingredient.update({
      where: { id: need.ingredientId },
      data: { stockQty: { decrement: need.needed } },
      select: { stockQty: true },
    })
    let balanceAfter = updated.stockQty
    if (balanceAfter < 0) {
      await tx.ingredient.update({
        where: { id: need.ingredientId },
        data: { stockQty: 0 },
      })
      balanceAfter = 0
    }
    await tx.stockMovement.create({
      data: {
        tenantId,
        orderId,
        ingredientId: need.ingredientId,
        kind: 'SALE',
        quantityDelta: -need.needed,
        balanceAfter,
        notes: `Pedido ${orderId}`,
      },
    })
  }

  await tx.order.update({
    where: { id: orderId },
    data: { stockDeducted: true },
  })
}

/** Restaura estoque quando um pedido é cancelado. */
export async function restoreStockForOrder(
  tx: Prisma.TransactionClient,
  params: { tenantId: string; orderId: string }
): Promise<void> {
  const { tenantId, orderId } = params

  const order = await tx.order.findFirst({
    where: { id: orderId, tenantId },
    select: {
      stockDeducted: true,
      items: { select: { productId: true, quantity: true } },
    },
  })
  if (!order?.stockDeducted) return

  const lines = aggregateLines(
    order.items.map((i) => ({ productId: i.productId, quantity: i.quantity }))
  )

  const products = await loadProductsForStock(
    tx,
    tenantId,
    lines.map((l) => l.productId)
  )

  for (const line of lines) {
    const product = products.get(line.productId)
    if (!product?.trackStock) continue
    const updated = await tx.product.update({
      where: { id: product.id },
      data: { stockQty: { increment: line.quantity } },
      select: { stockQty: true },
    })
    await tx.stockMovement.create({
      data: {
        tenantId,
        orderId,
        productId: product.id,
        kind: 'SALE_REVERSAL',
        quantityDelta: line.quantity,
        balanceAfter: updated.stockQty ?? 0,
        notes: `Cancelamento pedido ${orderId}`,
      },
    })
  }

  const ingredientNeeds = computeIngredientNeeds(products, lines)
  for (const need of ingredientNeeds.values()) {
    if (!need.trackStock || need.needed <= 0) continue
    const updated = await tx.ingredient.update({
      where: { id: need.ingredientId },
      data: { stockQty: { increment: need.needed } },
      select: { stockQty: true },
    })
    await tx.stockMovement.create({
      data: {
        tenantId,
        orderId,
        ingredientId: need.ingredientId,
        kind: 'SALE_REVERSAL',
        quantityDelta: need.needed,
        balanceAfter: updated.stockQty,
        notes: `Cancelamento pedido ${orderId}`,
      },
    })
  }

  await tx.order.update({
    where: { id: orderId },
    data: { stockDeducted: false },
  })
}
