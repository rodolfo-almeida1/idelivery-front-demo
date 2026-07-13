import { chatCompletion } from '@/lib/ai/openai'
import { prisma } from '@/lib/prisma/client'

const MAX_PRODUCTS = 35

export type BulkAiProductPatch = {
  productId: string
  isBuildYourOwn?: boolean
  buildYourOwnRecheiosLabel?: string | null
  buildYourOwnMinRecheios?: number | null
  buildYourOwnMaxRecheiosIncluded?: number | null
  buildYourOwnPricePerExtraRecheio?: number | null
  buildYourOwnMaxExtrasIncluded?: number | null
  buildYourOwnPricePerExtraAdicional?: number | null
  buildYourOwnCustomGroups?: Array<Record<string, unknown>>
  variants?: Array<{ name: string; price?: number; group?: string | null }>
  extras?: Array<{
    name: string
    price?: number
    kind?: 'RECHEIO' | 'EXTRA' | 'GROUP' | null
    groupKey?: string | null
  }>
}

const SYSTEM_PROMPT = `Voce configura produtos de cardapio digital (iDelivery) em lote.

O lojista descreve em linguagem natural o que quer (adicionais, regras, tamanhos, sabores, bordas).
Voce retorna patches por productId listado no contexto.

Formato JSON (APENAS JSON):
{
  "summary": "resumo curto do que foi aplicado",
  "products": [
    {
      "productId": "uuid",
      "isBuildYourOwn": true,
      "buildYourOwnRecheiosLabel": "Sabores",
      "buildYourOwnMinRecheios": 1,
      "buildYourOwnMaxRecheiosIncluded": 2,
      "buildYourOwnPricePerExtraRecheio": 5,
      "buildYourOwnCustomGroups": [
        {
          "key": "adicionais",
          "name": "Adicionais",
          "minRequired": 0,
          "maxAllowed": 5,
          "maxIncluded": null,
          "pricePerExtra": null,
          "order": 0
        }
      ],
      "variants": [{ "name": "Grande", "price": 45, "group": "Tamanho" }],
      "extras": [
        { "name": "Bacon", "price": 3, "kind": "GROUP", "groupKey": "adicionais" },
        { "name": "Calabresa", "price": 0, "kind": "RECHEIO", "groupKey": null }
      ]
    }
  ]
}

Regras:
- So altere productIds fornecidos no contexto.
- extras.kind: RECHEIO (sabor/recheio), EXTRA (adicional avulso), GROUP (item de grupo em buildYourOwnCustomGroups).
- Cada extra GROUP deve ter groupKey igual ao key de um grupo em buildYourOwnCustomGroups.
- Nao invente productId. Se a instrucao nao couber em um produto, omita-o.
- Precos em numero (0 se gratis). Nomes em portugues.
- Para "mesma regra em todos selecionados", repita o patch em cada productId relevante.`

function parseJsonSafe(raw: string): unknown {
  const trimmed = raw.trim()
  const match = trimmed.match(/\{[\s\S]*\}/)
  try {
    return JSON.parse(match ? match[0] : trimmed)
  } catch {
    return null
  }
}

function slugKey(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'grupo'
}

export async function generateBulkAiProductPatches(input: {
  tenantId: string
  productIds: string[]
  instruction: string
}): Promise<{ summary: string; patches: BulkAiProductPatch[] }> {
  const ids = Array.from(new Set(input.productIds.map((id) => id.trim()).filter(Boolean))).slice(0, MAX_PRODUCTS)
  if (!ids.length) throw new Error('Selecione ao menos um produto.')
  const instruction = input.instruction.trim()
  if (instruction.length < 8) throw new Error('Descreva o que deseja configurar (mínimo 8 caracteres).')

  const products = await prisma.product.findMany({
    where: { tenantId: input.tenantId, id: { in: ids }, isActive: true },
    select: {
      id: true,
      name: true,
      price: true,
      isBuildYourOwn: true,
      category: { select: { name: true } },
      variants: { where: { isActive: true }, select: { name: true, price: true, variantGroup: true }, take: 12 },
      extras: { where: { isActive: true }, select: { name: true, price: true, kind: true, groupKey: true }, take: 24 },
      buildYourOwnCustomGroups: true,
    },
  })

  if (!products.length) throw new Error('Nenhum produto selecionado encontrado.')

  const catalog = products.map((p) => ({
    productId: p.id,
    name: p.name,
    category: p.category.name,
    price: p.price,
    isBuildYourOwn: p.isBuildYourOwn,
    variants: p.variants.map((v) => `${v.name}${v.variantGroup ? ` (${v.variantGroup})` : ''} R$${v.price}`),
    extras: p.extras.map((e) => `${e.name} [${e.kind || 'EXTRA'}] R$${e.price}`),
    groups: Array.isArray(p.buildYourOwnCustomGroups) ? p.buildYourOwnCustomGroups : [],
  }))

  const raw = await chatCompletion({
    model: process.env.MENU_IMPORT_TEXT_MODEL?.trim() || 'gpt-4o-mini',
    temperature: 0.15,
    maxTokens: 8000,
    tenantId: input.tenantId,
    usageFeature: 'products_bulk_ai_setup',
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      {
        role: 'user',
        content:
          `Instrucao do lojista:\n${instruction}\n\n` +
          `Produtos selecionados (${catalog.length}):\n${JSON.stringify(catalog, null, 2)}`,
      },
    ],
  })

  const parsed = parseJsonSafe(raw) as {
    summary?: string
    products?: BulkAiProductPatch[]
  } | null
  if (!parsed?.products?.length) {
    throw new Error('A IA não retornou configurações válidas. Tente ser mais específico (ex.: lista de adicionais com preços).')
  }

  const allowed = new Set(ids)
  const patches = parsed.products
    .filter((row) => row?.productId && allowed.has(row.productId))
    .map((row) => ({
      ...row,
      buildYourOwnCustomGroups: Array.isArray(row.buildYourOwnCustomGroups)
        ? row.buildYourOwnCustomGroups.map((g: Record<string, unknown>, i: number) => ({
            key: String(g.key || slugKey(String(g.name || `grupo-${i}`))),
            name: String(g.name || `Grupo ${i + 1}`),
            minRequired: Number(g.minRequired) || 0,
            maxAllowed: g.maxAllowed != null ? Number(g.maxAllowed) : null,
            maxIncluded: g.maxIncluded != null ? Number(g.maxIncluded) : null,
            pricePerExtra: g.pricePerExtra != null ? Number(g.pricePerExtra) : null,
            order: Number(g.order) ?? i,
          }))
        : undefined,
    }))

  return {
    summary: String(parsed.summary || `Configuração aplicada em ${patches.length} produto(s).`).slice(0, 500),
    patches,
  }
}

export async function applyBulkAiProductPatches(input: {
  tenantId: string
  patches: BulkAiProductPatch[]
}): Promise<{ updatedCount: number; extrasCreated: number; variantsCreated: number }> {
  let updatedCount = 0
  let extrasCreated = 0
  let variantsCreated = 0

  for (const patch of input.patches) {
    const product = await prisma.product.findFirst({
      where: { id: patch.productId, tenantId: input.tenantId },
      select: { id: true },
    })
    if (!product) continue

    const data: Record<string, unknown> = {}
    if (patch.isBuildYourOwn != null) data.isBuildYourOwn = patch.isBuildYourOwn
    if (patch.buildYourOwnRecheiosLabel !== undefined) data.buildYourOwnRecheiosLabel = patch.buildYourOwnRecheiosLabel
    if (patch.buildYourOwnMinRecheios != null) data.buildYourOwnMinRecheios = patch.buildYourOwnMinRecheios
    if (patch.buildYourOwnMaxRecheiosIncluded != null) data.buildYourOwnMaxRecheiosIncluded = patch.buildYourOwnMaxRecheiosIncluded
    if (patch.buildYourOwnPricePerExtraRecheio != null) data.buildYourOwnPricePerExtraRecheio = patch.buildYourOwnPricePerExtraRecheio
    if (patch.buildYourOwnMaxExtrasIncluded != null) data.buildYourOwnMaxExtrasIncluded = patch.buildYourOwnMaxExtrasIncluded
    if (patch.buildYourOwnPricePerExtraAdicional != null) data.buildYourOwnPricePerExtraAdicional = patch.buildYourOwnPricePerExtraAdicional
    if (patch.buildYourOwnCustomGroups) data.buildYourOwnCustomGroups = patch.buildYourOwnCustomGroups

    if (Object.keys(data).length > 0) {
      await prisma.product.update({ where: { id: product.id }, data: data as any })
      updatedCount += 1
    }

    if (Array.isArray(patch.variants)) {
      for (const v of patch.variants) {
        const name = String(v.name || '').trim()
        if (!name) continue
        const exists = await prisma.productVariant.findFirst({
          where: { productId: product.id, name, variantGroup: v.group || null },
        })
        if (!exists) {
          await prisma.productVariant.create({
            data: {
              productId: product.id,
              name,
              price: Number(v.price) || 0,
              variantGroup: v.group || null,
            },
          })
          variantsCreated += 1
        }
      }
    }

    if (Array.isArray(patch.extras)) {
      for (const e of patch.extras) {
        const name = String(e.name || '').trim()
        if (!name) continue
        const kind = e.kind === 'RECHEIO' || e.kind === 'GROUP' ? e.kind : 'EXTRA'
        const groupKey = e.groupKey ? String(e.groupKey).trim() : null
        const exists = await prisma.productExtra.findFirst({
          where: { productId: product.id, name, kind, groupKey },
        })
        if (!exists) {
          await prisma.productExtra.create({
            data: {
              productId: product.id,
              name,
              price: Number(e.price) || 0,
              kind,
              groupKey,
            },
          })
          extrasCreated += 1
        }
      }
    }
  }

  return { updatedCount, extrasCreated, variantsCreated }
}
