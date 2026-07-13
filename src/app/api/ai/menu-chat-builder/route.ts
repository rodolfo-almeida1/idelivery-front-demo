import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { chatCompletion } from '@/lib/ai/openai'
type PlanExtra = {
  name: string
  price?: number
  kind?: 'RECHEIO' | 'EXTRA' | 'GROUP'
  groupKey?: string
  groupName?: string
  isOutOfStock?: boolean
}

type PlanVariant = {
  name: string
  price?: number
  group?: string
}

type PlanCustomGroupItem = {
  name: string
  price?: number
  isOutOfStock?: boolean
}

type PlanCustomGroup = {
  key?: string
  name: string
  minRequired?: number | null
  maxIncluded?: number | null
  pricePerExtra?: number | null
  items?: PlanCustomGroupItem[]
}

type PlanProduct = {
  name: string
  description?: string
  price?: number
  image?: string
  isBuildYourOwn?: boolean
  buildYourOwnRecheiosLabel?: string | null
  buildYourOwnBasePrice?: number | null
  buildYourOwnMinRecheios?: number | null
  buildYourOwnMaxRecheiosIncluded?: number | null
  buildYourOwnPricePerExtraRecheio?: number | null
  buildYourOwnMaxExtrasIncluded?: number | null
  buildYourOwnPricePerExtraAdicional?: number | null
  variants?: PlanVariant[]
  extras?: PlanExtra[]
  buildYourOwnCustomGroups?: PlanCustomGroup[]
}

type PlanCategory = {
  name: string
  description?: string
  products: PlanProduct[]
}

type MenuPlan = {
  summary?: string
  categories: PlanCategory[]
}

function extractJsonObject(text: string): any {
  const trimmed = text.trim()
  try {
    return JSON.parse(trimmed)
  } catch {
    const start = trimmed.indexOf('{')
    const end = trimmed.lastIndexOf('}')
    if (start >= 0 && end > start) {
      const jsonSlice = trimmed.slice(start, end + 1)
      return JSON.parse(jsonSlice)
    }
    throw new Error('Resposta da IA sem JSON válido.')
  }
}

function toNumber(value: unknown): number | null {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function isBeverageProduct(name: string, categoryName: string): boolean {
  const combined = normalizeForMatch(`${name} ${categoryName}`)
  return (
    /\bbebida\b|\brefrigerante\b|\brefrig\b|\bagua\b|\bcha\b|\bcafe\b|\bcerveja\b|\bdrink\b|\bsoda\b|\bsuco\b|\bvitamina\b/.test(
      combined
    ) || /\bbebidas\b/.test(normalizeForMatch(categoryName))
  )
}

function sanitizePlan(raw: any): MenuPlan {
  const categoriesRaw = Array.isArray(raw?.categories) ? raw.categories : []
  const categories: PlanCategory[] = categoriesRaw
    .map((cat: any) => {
      const categoryName = String(cat?.name || '').trim()
      const productsRaw = Array.isArray(cat?.products) ? cat.products : []
      const products: PlanProduct[] = productsRaw
        .map((product: any) => {
          const isBuildYourOwn = Boolean(product?.isBuildYourOwn)
          const customGroupsRaw = Array.isArray(product?.buildYourOwnCustomGroups) ? product.buildYourOwnCustomGroups : []
          const customGroups: PlanCustomGroup[] = customGroupsRaw
            .map((group: any) => {
              const name = String(group?.name || '').trim()
              if (!name) return null
              const itemsRaw = Array.isArray(group?.items) ? group.items : []
              return {
                key: String(group?.key || '').trim() || slugify(name),
                name,
                minRequired: toNumber(group?.minRequired),
                maxIncluded: toNumber(group?.maxIncluded),
                pricePerExtra: toNumber(group?.pricePerExtra),
                items: itemsRaw
                  .map((item: any) => {
                    const itemName = String(item?.name || '').trim()
                    if (!itemName) return null
                    return {
                      name: itemName,
                      price: toNumber(item?.price) ?? 0,
                      isOutOfStock: Boolean(item?.isOutOfStock),
                    } satisfies PlanCustomGroupItem
                  })
                  .filter(Boolean) as PlanCustomGroupItem[],
              } satisfies PlanCustomGroup
            })
            .filter(Boolean) as PlanCustomGroup[]

          const extrasRaw = Array.isArray(product?.extras) ? product.extras : []
          const extras: PlanExtra[] = extrasRaw
            .map((extra: any) => {
              const name = String(extra?.name || '').trim()
              if (!name) return null
              const kind: 'RECHEIO' | 'EXTRA' | 'GROUP' =
                extra?.kind === 'RECHEIO' || extra?.kind === 'GROUP' ? extra.kind : 'EXTRA'
              return {
                name,
                kind,
                groupKey: kind === 'GROUP' ? String(extra?.groupKey || '').trim() || undefined : undefined,
                groupName: kind === 'GROUP' ? String(extra?.groupName || '').trim() || undefined : undefined,
                price: toNumber(extra?.price) ?? 0,
                isOutOfStock: Boolean(extra?.isOutOfStock),
              } satisfies PlanExtra
            })
            .filter(Boolean) as PlanExtra[]

          const variantsRaw = Array.isArray(product?.variants) ? product.variants : []
          const variants: PlanVariant[] = variantsRaw
            .map((variant: any) => {
              const name = String(variant?.name || '').trim()
              if (!name) return null
              return {
                name,
                price: toNumber(variant?.price) ?? 0,
                group: String(variant?.group || '').trim() || undefined,
              } satisfies PlanVariant
            })
            .filter(Boolean) as PlanVariant[]

          const name = String(product?.name || '').trim()
          if (!name) return null

          const basePrice = toNumber(product?.buildYourOwnBasePrice)
          const finalIsBuildYourOwn = isBuildYourOwn || customGroups.length > 0
          const beverageProduct = isBeverageProduct(name, categoryName)
          const forceSimpleProduct = beverageProduct
          const safeIsBuildYourOwn = forceSimpleProduct ? false : finalIsBuildYourOwn
          const safeExtras = forceSimpleProduct ? [] : extras
          const safeCustomGroups = forceSimpleProduct ? [] : customGroups

          return {
            name,
            description: String(product?.description || '').trim() || undefined,
            image: String(product?.image || '').trim() || undefined,
            price: toNumber(product?.price) ?? (safeIsBuildYourOwn ? 0 : 0),
            isBuildYourOwn: safeIsBuildYourOwn,
            buildYourOwnRecheiosLabel: safeIsBuildYourOwn
              ? String(product?.buildYourOwnRecheiosLabel || '').trim() || null
              : null,
            buildYourOwnBasePrice: safeIsBuildYourOwn ? basePrice ?? null : null,
            buildYourOwnMinRecheios: safeIsBuildYourOwn ? toNumber(product?.buildYourOwnMinRecheios) : null,
            buildYourOwnMaxRecheiosIncluded: safeIsBuildYourOwn
              ? toNumber(product?.buildYourOwnMaxRecheiosIncluded)
              : null,
            buildYourOwnPricePerExtraRecheio: safeIsBuildYourOwn
              ? toNumber(product?.buildYourOwnPricePerExtraRecheio)
              : null,
            buildYourOwnMaxExtrasIncluded: safeIsBuildYourOwn ? toNumber(product?.buildYourOwnMaxExtrasIncluded) : null,
            buildYourOwnPricePerExtraAdicional: safeIsBuildYourOwn
              ? toNumber(product?.buildYourOwnPricePerExtraAdicional)
              : null,
            variants,
            extras: safeExtras,
            buildYourOwnCustomGroups: safeCustomGroups,
          } satisfies PlanProduct
        })
        .filter(Boolean) as PlanProduct[]

      if (!categoryName || products.length === 0) return null

      return {
        name: categoryName,
        description: String(cat?.description || '').trim() || undefined,
        products,
      } satisfies PlanCategory
    })
    .filter(Boolean) as PlanCategory[]

  return {
    summary: String(raw?.summary || '').trim() || undefined,
    categories,
  }
}

async function generatePlan(tenantId: string, prompt: string) {
  const existingCategories = await prisma.category.findMany({
    where: { tenantId, isActive: true },
    select: { name: true },
    orderBy: { order: 'asc' },
  })
  const existingProducts = await prisma.product.findMany({
    where: { tenantId },
    select: { name: true, isBuildYourOwn: true },
    take: 120,
    orderBy: { createdAt: 'desc' },
  })

  const systemPrompt = `Você é um especialista em cardápio para delivery no Brasil.
Converta o pedido do lojista em um JSON ESTRITAMENTE válido para criação de categorias e produtos.

Regras importantes:
- Retorne apenas JSON, sem markdown.
- Preserve linguagem natural do usuário nos nomes.
- Se o usuário pedir "montar do seu jeito", marque isBuildYourOwn=true SOMENTE para itens de comida montável (hambúrguer, tapioca, pizza personalizada, açaí montável, pratos com escolhas de recheios/complementos).
- Para bebidas simples (refrigerante, água, cerveja, café, chá e similares), NÃO use isBuildYourOwn, NÃO crie adicionais/recheios/complementos.
- Para sucos/vitaminas: não usar isBuildYourOwn; quando fizer sentido, use apenas variação de base (ex.: Água, Leite) em variants.
- Para casos "X complementos / Y saladas / Z carnes", use buildYourOwnCustomGroups com grupos separados.
- Em cada grupo: minRequired, maxIncluded e pricePerExtra (null quando não houver excedente).
- Se houver itens de grupo, inclua também os itens em buildYourOwnCustomGroups[].items.
- Evite inventar valores absurdos.

Formato obrigatório:
{
  "summary": "resumo curto",
  "categories": [
    {
      "name": "Categoria",
      "description": "opcional",
      "products": [
        {
          "name": "Produto",
          "description": "opcional",
          "price": 0,
          "isBuildYourOwn": false,
          "buildYourOwnRecheiosLabel": null,
          "buildYourOwnBasePrice": null,
          "buildYourOwnMinRecheios": null,
          "buildYourOwnMaxRecheiosIncluded": null,
          "buildYourOwnPricePerExtraRecheio": null,
          "buildYourOwnMaxExtrasIncluded": null,
          "buildYourOwnPricePerExtraAdicional": null,
          "variants": [{"name":"...", "price":0, "group":"opcional"}],
          "extras": [{"name":"...", "price":0, "kind":"EXTRA"}],
          "buildYourOwnCustomGroups": [
            {
              "key": "complementos",
              "name": "Complementos",
              "minRequired": 0,
              "maxIncluded": 5,
              "pricePerExtra": null,
              "items": [{"name":"Arroz","price":0}]
            }
          ]
        }
      ]
    }
  ]
}`

  const userPrompt = `Pedido do lojista:
${prompt}

Categorias já existentes:
${existingCategories.map((c) => `- ${c.name}`).join('\n') || '- nenhuma'}

Produtos já existentes (amostra):
${existingProducts.map((p) => `- ${p.name}${p.isBuildYourOwn ? ' (montar)' : ''}`).join('\n') || '- nenhum'}

Gere uma estrutura pronta para criação no sistema.`

  const rawResponse = await chatCompletion({
    temperature: 0.3,
    maxTokens: 3500,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    tenantId,
    usageFeature: 'menu_chat_builder_generate',
  })

  const parsed = extractJsonObject(rawResponse)
  const plan = sanitizePlan(parsed)
  if (!plan.categories.length) {
    throw new Error('A IA não retornou categorias/produtos válidos.')
  }
  return plan
}

async function applyPlan(tenantId: string, plan: MenuPlan) {
  const created = {
    categories: 0,
    products: 0,
    variants: 0,
    extras: 0,
  }
  const createdProducts: Array<{
    id: string
    name: string
    categoryName: string
    image: string | null
  }> = []

  await prisma.$transaction(async (tx) => {
    for (const category of plan.categories) {
      const existingCategory = await tx.category.findFirst({
        where: {
          tenantId,
          name: { equals: category.name.trim(), mode: 'insensitive' },
        },
      })

      let categoryId = existingCategory?.id
      if (!categoryId) {
        const maxOrder = await tx.category.findFirst({
          where: { tenantId },
          orderBy: { order: 'desc' },
          select: { order: true },
        })
        const createdCategory = await tx.category.create({
          data: {
            tenantId,
            name: category.name.trim(),
            description: category.description?.trim() || null,
            isActive: true,
            order: (maxOrder?.order ?? 0) + 1,
          },
        })
        categoryId = createdCategory.id
        created.categories += 1
      }

      for (const product of category.products) {
        const customGroups = (product.buildYourOwnCustomGroups || []).map((group, index) => ({
          key: (group.key || slugify(group.name || `grupo-${index + 1}`) || `grupo-${index + 1}`).slice(0, 60),
          name: group.name,
          minRequired: toNumber(group.minRequired),
          maxIncluded: toNumber(group.maxIncluded),
          pricePerExtra: toNumber(group.pricePerExtra),
          order: index,
        }))

        const createdProduct = await tx.product.create({
          data: {
            tenantId,
            categoryId,
            name: product.name.trim(),
            description: product.description?.trim() || null,
            image: product.image?.trim() || null,
            price: product.isBuildYourOwn ? 0 : Number(product.price || 0),
            isActive: true,
            isFeatured: false,
            isBuildYourOwn: Boolean(product.isBuildYourOwn),
            autoScrollGroups: false,
            buildYourOwnRecheiosLabel: product.buildYourOwnRecheiosLabel?.trim() || null,
            buildYourOwnBasePrice: toNumber(product.buildYourOwnBasePrice),
            buildYourOwnMinRecheios: toNumber(product.buildYourOwnMinRecheios),
            buildYourOwnMaxRecheiosIncluded: toNumber(product.buildYourOwnMaxRecheiosIncluded),
            buildYourOwnPricePerExtraRecheio: toNumber(product.buildYourOwnPricePerExtraRecheio),
            buildYourOwnMaxExtrasIncluded: toNumber(product.buildYourOwnMaxExtrasIncluded),
            buildYourOwnPricePerExtraAdicional: toNumber(product.buildYourOwnPricePerExtraAdicional),
            buildYourOwnCustomGroups: customGroups,
          },
        })
        created.products += 1
        createdProducts.push({
          id: createdProduct.id,
          name: createdProduct.name,
          categoryName: category.name.trim(),
          image: createdProduct.image,
        })

        for (const variant of product.variants || []) {
          if (!variant.name?.trim()) continue
          await tx.productVariant.create({
            data: {
              productId: createdProduct.id,
              name: variant.name.trim(),
              price: Number(variant.price || 0),
              variantGroup: variant.group?.trim() || null,
            },
          })
          created.variants += 1
        }

        for (const extra of product.extras || []) {
          if (!extra.name?.trim()) continue
          const kind = extra.kind === 'RECHEIO' || extra.kind === 'GROUP' ? extra.kind : 'EXTRA'
          await tx.productExtra.create({
            data: {
              productId: createdProduct.id,
              name: extra.name.trim(),
              price: Number(extra.price || 0),
              kind,
              groupKey: kind === 'GROUP' ? (extra.groupKey?.trim() || slugify(extra.groupName || '') || null) : null,
              isOutOfStock: Boolean(extra.isOutOfStock),
            },
          })
          created.extras += 1
        }

        for (const group of product.buildYourOwnCustomGroups || []) {
          const resolvedGroupKey = (group.key?.trim() || slugify(group.name || '') || '').slice(0, 60)
          if (!resolvedGroupKey) continue
          for (const item of group.items || []) {
            if (!item.name?.trim()) continue
            await tx.productExtra.create({
              data: {
                productId: createdProduct.id,
                name: item.name.trim(),
                price: Number(item.price || 0),
                kind: 'GROUP',
                groupKey: resolvedGroupKey,
                isOutOfStock: Boolean(item.isOutOfStock),
              },
            })
            created.extras += 1
          }
        }
      }
    }
  })

  return {
    ...created,
    productsList: createdProducts,
  }
}

async function simulatePlan(tenantId: string, plan: MenuPlan) {
  const categoryNames = plan.categories.map((c) => c.name.trim()).filter(Boolean)
  const productNames = plan.categories
    .flatMap((c) => c.products.map((p) => p.name.trim()))
    .filter(Boolean)

  const [existingCategories, existingProducts] = await Promise.all([
    prisma.category.findMany({
      where: { tenantId },
      select: { name: true },
    }),
    prisma.product.findMany({
      where: { tenantId },
      select: { name: true },
    }),
  ])

  const existingCategorySet = new Set(existingCategories.map((c) => c.name.trim().toLowerCase()))
  const existingProductSet = new Set(existingProducts.map((p) => p.name.trim().toLowerCase()))

  const totals = {
    categories: categoryNames.length,
    products: productNames.length,
    variants: plan.categories.reduce((sum, c) => sum + c.products.reduce((s, p) => s + (p.variants?.length || 0), 0), 0),
    extras: plan.categories.reduce((sum, c) => {
      return (
        sum +
        c.products.reduce((s, p) => {
          const extrasCount = p.extras?.length || 0
          const groupItemsCount = (p.buildYourOwnCustomGroups || []).reduce((gSum, g) => gSum + (g.items?.length || 0), 0)
          return s + extrasCount + groupItemsCount
        }, 0)
      )
    }, 0),
  }

  const matchedCategories = categoryNames.filter((name) => existingCategorySet.has(name.toLowerCase())).length
  const matchedProducts = productNames.filter((name) => existingProductSet.has(name.toLowerCase())).length

  const warnings: string[] = []
  if (matchedCategories > 0) {
    warnings.push(`${matchedCategories} categoria(s) já existem e serão reutilizadas.`)
  }
  if (matchedProducts > 0) {
    warnings.push(`${matchedProducts} produto(s) já existem com o mesmo nome; a criação adicionará novos itens mesmo assim.`)
  }

  return {
    willCreate: {
      categories: totals.categories - matchedCategories,
      products: totals.products,
      variants: totals.variants,
      extras: totals.extras,
    },
    matchedExisting: {
      categories: matchedCategories,
      products: matchedProducts,
    },
    warnings,
  }
}

async function getMenuContext(tenantId: string) {
  const [categoryCount, productCount, sampleCategories] = await Promise.all([
    prisma.category.count({ where: { tenantId, isActive: true } }),
    prisma.product.count({ where: { tenantId } }),
    prisma.category.findMany({
      where: { tenantId, isActive: true },
      select: { name: true },
      orderBy: { order: 'asc' },
      take: 5,
    }),
  ])

  return {
    hasExistingMenu: categoryCount > 0 || productCount > 0,
    categoryCount,
    productCount,
    sampleCategories: sampleCategories.map((item) => item.name),
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const action = String(body?.action || 'generate')

    if (action === 'context') {
      const context = await getMenuContext(tenantId)
      return NextResponse.json({ context })
    }

    if (action === 'generate') {
      const prompt = String(body?.prompt || '').trim()
      if (prompt.length < 12) {
        return NextResponse.json(
          { error: 'Descreva um pouco mais para a IA montar o cardápio (mínimo 12 caracteres).' },
          { status: 400 }
        )
      }
      const plan = await generatePlan(tenantId, prompt)
      return NextResponse.json({
        message: 'Plano criado com sucesso pela IA.',
        plan,
      })
    }

    if (action === 'apply') {
      const plan = sanitizePlan(body?.plan || {})
      if (!plan.categories.length) {
        return NextResponse.json({ error: 'Plano inválido para salvar.' }, { status: 400 })
      }
      const created = await applyPlan(tenantId, plan)
      return NextResponse.json({
        message: 'Cardápio criado com sucesso.',
        created,
      })
    }

    if (action === 'simulate') {
      const plan = sanitizePlan(body?.plan || {})
      if (!plan.categories.length) {
        return NextResponse.json({ error: 'Plano inválido para simular.' }, { status: 400 })
      }
      const simulation = await simulatePlan(tenantId, plan)
      return NextResponse.json({
        message: 'Simulação concluída sem salvar.',
        simulation,
      })
    }

    return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 })
  } catch (error: any) {
    console.error('Erro no menu-chat-builder:', error)
    return NextResponse.json(
      { error: error?.message || 'Erro ao processar assistente de cardápio.' },
      { status: 500 }
    )
  }
}

