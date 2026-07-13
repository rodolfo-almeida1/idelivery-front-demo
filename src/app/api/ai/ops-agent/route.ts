import { createHash, createHmac, randomUUID } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { AuditAction } from '@prisma/client'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { chatCompletion } from '@/lib/ai/openai'
import { prisma } from '@/lib/prisma/client'
import { createAuditLog } from '@/lib/utils/audit'

type OpsAction =
  | {
      type: 'set_product_active'
      productSelectors: string[]
      isActive: boolean
      reason?: string
    }
  | {
      type: 'set_extra_out_of_stock'
      extraSelectors: string[]
      productSelectors?: string[]
      isOutOfStock: boolean
      reason?: string
    }
  | {
      type: 'remove_extra_from_products'
      extraSelectors: string[]
      productSelectors: string[]
      reason?: string
    }
  | {
      type: 'clone_daily_meal'
      baseProductSelector?: string
      newProductName?: string
      targetCategorySelector?: string
      itemNames: string[]
      disableBaseProduct?: boolean
      reason?: string
    }
  | {
      type: 'set_juice_bases'
      productSelectors: string[]
      bases: Array<'AGUA' | 'LEITE'>
      priceByBase?: Record<string, number>
      reason?: string
    }
  | {
      type: 'delete_products'
      productSelectors: string[]
      reason?: string
    }
  | {
      type: 'create_product'
      name: string
      categorySelector?: string
      price?: number
      description?: string
      isBuildYourOwn?: boolean
      itemLabel?: string
      itemNames?: string[]
      minItemsRequired?: number
      maxItemsIncluded?: number
      pricePerExtraItem?: number
      reason?: string
    }

type OpsPlan = {
  operationId: string
  intent: string
  summary: string
  actions: OpsAction[]
  confirmationText: string
  operationIntentToken: string
  expiresAt: string
}

type ResolvedProduct = {
  id: string
  name: string
  categoryId: string
  categoryName: string
  isActive: boolean
  isBuildYourOwn: boolean
  description: string | null
}

type PreviewResult = {
  impactSummary: string
  warnings: string[]
  ambiguities: string[]
  affectedProducts: string[]
  plannedCreates: string[]
  suggestedQuestions: string[]
  actionsDigest: string
  resolved: {
    productsBySelector: Record<string, ResolvedProduct[]>
    extrasBySelector: Record<string, Array<{ id: string; name: string; productId: string; productName: string }>>
  }
}

type CatalogProduct = {
  id: string
  name: string
  isActive: boolean
  isBuildYourOwn: boolean
  description: string | null
  buildYourOwnRecheiosLabel: string | null
  buildYourOwnBasePrice: number | null
  buildYourOwnMinRecheios: number | null
  buildYourOwnMaxRecheiosIncluded: number | null
  buildYourOwnPricePerExtraRecheio: number | null
  buildYourOwnMaxExtrasIncluded: number | null
  buildYourOwnPricePerExtraAdicional: number | null
  buildYourOwnCustomGroups: any
  categoryId: string
  category: { id: string; name: string }
  variants: Array<{ id: string; name: string; variantGroup: string | null; price: number; isActive: boolean }>
  extras: Array<{ id: string; name: string; kind: string | null; isOutOfStock: boolean; isActive: boolean; price: number }>
}

const TOKEN_TTL_MS = 15 * 60 * 1000
const UNDO_WINDOW_MS = 30 * 60 * 1000
const OPS_TOKEN_SECRET = process.env.OPS_AGENT_TOKEN_SECRET || process.env.NEXTAUTH_SECRET || 'ops-agent-secret'

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function parsePtNumber(raw: string): number | null {
  const cleaned = raw.replace(/\s+/g, '').replace(/\./g, '').replace(',', '.')
  const parsed = Number(cleaned)
  return Number.isFinite(parsed) ? parsed : null
}

function extractCreateHints(command: string) {
  const normalized = normalize(command)

  const maxFromChoose = command.match(/(?:escolher|escolha|escolhe)\s+(\d+)/i)?.[1]
  const maxFromAte = command.match(/(?:ate|até)\s+(\d+)\s+(?:recheios?|itens?|sabores?)/i)?.[1]
  const maxItemsIncluded = Number(maxFromChoose || maxFromAte || 0) || undefined

  const extraMatch = command.match(
    /(?:acrescimo|acréscimo|adicional|extra)[^0-9r$]{0,30}(?:r\$\s*)?(\d+(?:[.,]\d+)?)/i
  )
  const pricePerExtraItem = extraMatch?.[1] ? parsePtNumber(extraMatch[1]) ?? undefined : undefined

  const explicitBaseMatch = command.match(
    /(?:valor|preco|preço|custa|custar|valor base|preco base|preço base)[^0-9r$]{0,20}(?:r\$\s*)?(\d+(?:[.,]\d+)?)/i
  )
  const explicitBasePrice = explicitBaseMatch?.[1] ? parsePtNumber(explicitBaseMatch[1]) : null
  const hasExplicitBasePrice = explicitBasePrice != null

  const mentionsBuild = /\b(montar|montavel|montável|monte)\b/.test(normalized)

  return {
    maxItemsIncluded,
    pricePerExtraItem,
    explicitBasePrice,
    hasExplicitBasePrice,
    mentionsBuild,
  }
}

function applyCreateHints(action: Extract<OpsAction, { type: 'create_product' }>, command: string) {
  const hints = extractCreateHints(command)
  const itemNames = Array.isArray(action.itemNames) ? action.itemNames : []
  const inferredMax = hints.maxItemsIncluded || action.maxItemsIncluded || (itemNames.length > 0 ? itemNames.length : 1)

  const shouldBeBuild = Boolean(action.isBuildYourOwn || hints.mentionsBuild || itemNames.length > 0)
  const nextPrice =
    hints.hasExplicitBasePrice
      ? Number(hints.explicitBasePrice)
      : undefined

  return {
    ...action,
    isBuildYourOwn: shouldBeBuild,
    maxItemsIncluded: shouldBeBuild ? Math.max(1, Number(inferredMax || 1)) : undefined,
    minItemsRequired: shouldBeBuild ? Math.max(1, Number(action.minItemsRequired || 1)) : undefined,
    pricePerExtraItem:
      shouldBeBuild
        ? Number(
            hints.pricePerExtraItem ??
              action.pricePerExtraItem ??
              0
          )
        : undefined,
    // Nunca inventar preço base: só aceitar se veio explícito no comando.
    price: shouldBeBuild ? nextPrice : action.price,
  }
}

function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map((item) => stableStringify(item)).join(',')}]`
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))
  return `{${entries.map(([key, val]) => `${JSON.stringify(key)}:${stableStringify(val)}`).join(',')}}`
}

function signOperationToken(payload: Record<string, unknown>): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const signature = createHmac('sha256', OPS_TOKEN_SECRET).update(encoded).digest('base64url')
  return `${encoded}.${signature}`
}

function verifyOperationToken(token: string): Record<string, any> | null {
  const [encoded, signature] = token.split('.')
  if (!encoded || !signature) return null
  const expected = createHmac('sha256', OPS_TOKEN_SECRET).update(encoded).digest('base64url')
  if (expected !== signature) return null
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
    return payload
  } catch {
    return null
  }
}

async function ensureOpsPermission(request: NextRequest) {
  const { session, tenantId } = await getSessionWithTenant(request)
  if (!session?.user || !tenantId) {
    return { error: 'Não autorizado', status: 401 as const }
  }
  if (session.user.role === 'TENANT_OWNER') {
    return { tenantId, userId: session.user.id, role: 'OWNER' as const }
  }
  if (session.user.role !== 'TENANT_STAFF') {
    return { error: 'Sem permissão para executar agente operacional.', status: 403 as const }
  }
  const staff = await prisma.staff.findFirst({
    where: {
      tenantId,
      userId: session.user.id,
      isActive: true,
      role: 'MANAGER',
    },
    select: { id: true },
  })
  if (!staff) {
    return { error: 'Sem permissão para executar agente operacional.', status: 403 as const }
  }
  return { tenantId, userId: session.user.id, role: 'MANAGER' as const }
}

async function loadCatalog(tenantId: string) {
  const [categories, products] = await Promise.all([
    prisma.category.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, name: true },
      orderBy: { order: 'asc' },
    }),
    prisma.product.findMany({
      where: { tenantId },
      include: {
        category: { select: { id: true, name: true } },
        variants: { where: { isActive: true } },
        extras: { where: { isActive: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 300,
    }),
  ])
  return { categories, products: products as CatalogProduct[] }
}

function parseHeuristic(command: string): Omit<OpsPlan, 'operationId' | 'operationIntentToken' | 'expiresAt'> {
  const lower = normalize(command)
  const actions: OpsAction[] = []

  if (/\b(crie|criar|adicione|adicionar)\b/.test(lower) && /\bproduto\b/.test(lower)) {
    const hints = extractCreateHints(command)
    const nameMatch = command.match(/produto\s+(.+?)(?:\s+do tipo|\s+com|\s+na categoria|$)/i)
    const inferredName = (nameMatch?.[1] || '').trim()
    const recheiosBlock = command.match(/(?:com|recheios?|itens?)\s+(.+?)(?:\s+cliente|\s+escolh|$)/i)?.[1] || ''
    const itemNames = recheiosBlock
      .split(/,| e /i)
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 30)
    const maxItemsIncluded = Number(command.match(/escolher\s+(\d+)/i)?.[1] || 0) || undefined

    actions.push({
      type: 'create_product',
      name: inferredName || command.trim(),
      categorySelector: /\btapioca\b/i.test(command) ? 'tapioca' : undefined,
      isBuildYourOwn: /montar|monte|montavel|montável/i.test(command),
      itemLabel: /recheio/i.test(command) ? 'Recheios' : 'Opções',
      itemNames,
      minItemsRequired: itemNames.length > 0 ? 1 : undefined,
      maxItemsIncluded: hints.maxItemsIncluded || maxItemsIncluded,
      pricePerExtraItem: hints.pricePerExtraItem,
      price: hints.hasExplicitBasePrice ? Number(hints.explicitBasePrice) : undefined,
      reason: 'Criação de produto solicitada pelo lojista',
    })
  }

  if (/^.*\b(apagar|apague|excluir|exclua|deletar|delete|remover produto)\b.*$/i.test(command)) {
    const productPart =
      command
        .replace(/\b(apagar|apague|excluir|exclua|deletar|delete|remover produto)\b/gi, '')
        .replace(/\bdo cardapio\b|\bdo cardápio\b|\bda loja\b/gi, '')
        .trim() || command.trim()
    actions.push({
      type: 'delete_products',
      productSelectors: [productPart],
      reason: 'Exclusão de produto solicitada pelo lojista',
    })
  }

  const missingMatch = command.match(/(.+?)\s+esta?\s+em\s+falta/i)
  if (missingMatch?.[1]) {
    actions.push({
      type: 'set_product_active',
      productSelectors: [missingMatch[1].trim()],
      isActive: false,
      reason: 'Produto em falta',
    })
  }

  const removeFromTargets = command.match(/retire\s+(.+?)\s+da\s+(.+)/i)
  if (removeFromTargets?.[1] && removeFromTargets?.[2]) {
    const extraName = removeFromTargets[1].trim()
    const targets = removeFromTargets[2]
      .split(/,| e /i)
      .map((item) => item.trim())
      .filter(Boolean)
    actions.push({
      type: 'remove_extra_from_products',
      extraSelectors: [extraName],
      productSelectors: targets,
      reason: 'Remover item de produtos alvo',
    })
  }

  if (/marmita.*hoje|marmita de hoje|cardapio de hoje|cardapio do dia/i.test(command)) {
    const itemsBlock = command.split(/sao|são|itens|:|com/i).slice(1).join(' ')
    const items = itemsBlock
      .split(/,|;|\n/)
      .map((item) => item.trim())
      .filter((item) => item.length > 1)
      .slice(0, 20)
    actions.push({
      type: 'clone_daily_meal',
      baseProductSelector: 'marmita',
      newProductName: 'Marmita do dia',
      itemNames: items,
      disableBaseProduct: /ontem indisponivel|ontem indisponível|de ontem indisponivel|de ontem indisponível/i.test(command),
      reason: 'Atualizar marmita diária',
    })
  }

  if (/suco/i.test(command) && /agua|água|leite/i.test(command)) {
    actions.push({
      type: 'set_juice_bases',
      productSelectors: ['suco'],
      bases: [
        /agua|água/i.test(command) ? 'AGUA' : null,
        /leite/i.test(command) ? 'LEITE' : null,
      ].filter(Boolean) as Array<'AGUA' | 'LEITE'>,
      reason: 'Configurar bases de suco',
    })
  }

  if (!actions.length) {
    actions.push({
      type: 'set_product_active',
      productSelectors: [command.trim()],
      isActive: true,
      reason: 'Comando genérico para validação assistida',
    })
  }

  const summary = `Plano com ${actions.length} ação(ões) operacional(is) detectada(s).`
  const lines = actions.map((action, index) => `${index + 1}) ${describeAction(action)}`)
  const confirmationText = ['Entendi assim:', ...lines, '', 'Se estiver correto, confirme para aplicar.'].join('\n')

  return {
    intent: actions[0]?.type || 'general_ops',
    summary,
    actions,
    confirmationText,
  }
}

function describeAction(action: OpsAction) {
  if (action.type === 'create_product') {
    const mode = action.isBuildYourOwn ? 'montável' : 'simples'
    const items = Array.isArray(action.itemNames) && action.itemNames.length ? ` com itens: ${action.itemNames.join(', ')}` : ''
    const basePrice =
      typeof action.price === 'number' && Number.isFinite(action.price) ? ` | valor base: R$ ${action.price.toFixed(2)}` : ''
    const extraRule =
      action.isBuildYourOwn && action.maxItemsIncluded
        ? ` | até ${action.maxItemsIncluded} incluído(s), extra +R$ ${(action.pricePerExtraItem ?? 0).toFixed(2)}`
        : ''
    return `Criar produto ${mode}: ${action.name}${items}${basePrice}${extraRule}`
  }
  if (action.type === 'delete_products') {
    return `Excluir produto(s): ${action.productSelectors.join(', ')}`
  }
  if (action.type === 'set_product_active') {
    return `${action.isActive ? 'Disponibilizar' : 'Indisponibilizar'}: ${action.productSelectors.join(', ')}`
  }
  if (action.type === 'set_extra_out_of_stock') {
    return `${action.isOutOfStock ? 'Marcar em falta' : 'Marcar disponível'} extra(s): ${action.extraSelectors.join(', ')}`
  }
  if (action.type === 'remove_extra_from_products') {
    return `Remover ${action.extraSelectors.join(', ')} de ${action.productSelectors.join(', ')}`
  }
  if (action.type === 'clone_daily_meal') {
    return `Atualizar marmita do dia com itens: ${action.itemNames.join(', ')}`
  }
  return `Ajustar suco(s) ${action.productSelectors.join(', ')} com bases ${action.bases.join('/')}`
}

function buildConfirmationText(actions: OpsAction[]) {
  const lines = actions.map((action, index) => `${index + 1}) ${describeAction(action)}`)
  return ['Entendi assim (ainda não apliquei):', ...lines, '', 'Se estiver correto, confirme para aplicar.'].join('\n')
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
}

function sanitizeOpsActions(rawActions: unknown[], command: string): OpsAction[] {
  const fallbackSelector = command.trim()
  const sanitized: OpsAction[] = []

  for (const raw of rawActions) {
    if (!raw || typeof raw !== 'object') continue
    const action = raw as any
    const type = String(action.type || '').trim()

    if (type === 'delete_products') {
      const productSelectors = toStringArray(action.productSelectors)
      sanitized.push({
        type: 'delete_products',
        productSelectors: productSelectors.length ? productSelectors : [fallbackSelector],
        reason: typeof action.reason === 'string' ? action.reason : undefined,
      })
      continue
    }

    if (type === 'create_product') {
      const itemNames = toStringArray(action.itemNames)
      const name = typeof action.name === 'string' ? action.name.trim() : ''
      if (!name) continue
      sanitized.push({
        type: 'create_product',
        name,
        categorySelector:
          typeof action.categorySelector === 'string' ? action.categorySelector.trim() || undefined : undefined,
        price:
          typeof action.price === 'number' && Number.isFinite(action.price) ? Number(action.price) : undefined,
        description: typeof action.description === 'string' ? action.description.trim() || undefined : undefined,
        isBuildYourOwn: Boolean(action.isBuildYourOwn),
        itemLabel: typeof action.itemLabel === 'string' ? action.itemLabel.trim() || undefined : undefined,
        itemNames,
        minItemsRequired:
          typeof action.minItemsRequired === 'number' && Number.isFinite(action.minItemsRequired)
            ? Number(action.minItemsRequired)
            : undefined,
        maxItemsIncluded:
          typeof action.maxItemsIncluded === 'number' && Number.isFinite(action.maxItemsIncluded)
            ? Number(action.maxItemsIncluded)
            : undefined,
        pricePerExtraItem:
          typeof action.pricePerExtraItem === 'number' && Number.isFinite(action.pricePerExtraItem)
            ? Number(action.pricePerExtraItem)
            : undefined,
        reason: typeof action.reason === 'string' ? action.reason : undefined,
      })
      continue
    }

    if (type === 'set_product_active') {
      const productSelectors = toStringArray(action.productSelectors)
      if (!productSelectors.length && !fallbackSelector) continue
      sanitized.push({
        type: 'set_product_active',
        productSelectors: productSelectors.length ? productSelectors : [fallbackSelector],
        isActive: Boolean(action.isActive),
        reason: typeof action.reason === 'string' ? action.reason : undefined,
      })
      continue
    }

    if (type === 'set_extra_out_of_stock') {
      const extraSelectors = toStringArray(action.extraSelectors)
      if (!extraSelectors.length) continue
      const productSelectors = toStringArray(action.productSelectors)
      sanitized.push({
        type: 'set_extra_out_of_stock',
        extraSelectors,
        productSelectors: productSelectors.length ? productSelectors : undefined,
        isOutOfStock: Boolean(action.isOutOfStock),
        reason: typeof action.reason === 'string' ? action.reason : undefined,
      })
      continue
    }

    if (type === 'remove_extra_from_products') {
      const extraSelectors = toStringArray(action.extraSelectors)
      const productSelectors = toStringArray(action.productSelectors)
      if (!extraSelectors.length || !productSelectors.length) continue
      sanitized.push({
        type: 'remove_extra_from_products',
        extraSelectors,
        productSelectors,
        reason: typeof action.reason === 'string' ? action.reason : undefined,
      })
      continue
    }

    if (type === 'clone_daily_meal') {
      sanitized.push({
        type: 'clone_daily_meal',
        baseProductSelector:
          typeof action.baseProductSelector === 'string' ? action.baseProductSelector.trim() || undefined : undefined,
        newProductName: typeof action.newProductName === 'string' ? action.newProductName.trim() || undefined : undefined,
        targetCategorySelector:
          typeof action.targetCategorySelector === 'string'
            ? action.targetCategorySelector.trim() || undefined
            : undefined,
        itemNames: toStringArray(action.itemNames),
        disableBaseProduct: Boolean(action.disableBaseProduct),
        reason: typeof action.reason === 'string' ? action.reason : undefined,
      })
      continue
    }

    if (type === 'set_juice_bases') {
      const productSelectors = toStringArray(action.productSelectors)
      const rawBases = Array.isArray(action.bases) ? action.bases : []
      const bases = rawBases
        .map((base: unknown) => String(base || '').toUpperCase())
        .filter((base: string): base is 'AGUA' | 'LEITE' => base === 'AGUA' || base === 'LEITE')
      if (!productSelectors.length) continue
      sanitized.push({
        type: 'set_juice_bases',
        productSelectors,
        bases,
        priceByBase: action.priceByBase && typeof action.priceByBase === 'object' ? action.priceByBase : undefined,
        reason: typeof action.reason === 'string' ? action.reason : undefined,
      })
    }
  }

  return sanitized
}

function coerceActionsByCommand(command: string, actions: OpsAction[]): OpsAction[] {
  const normalized = normalize(command)
  const wantsDelete = /\b(apagar|apague|excluir|exclua|deletar|delete)\b/.test(normalized)
  const wantsCreate = /\b(crie|criar|adicione|adicionar)\b/.test(normalized) && /\bproduto\b/.test(normalized)

  if (wantsDelete) {
    const deleteActions = actions.filter((action) => action.type === 'delete_products')
    if (deleteActions.length > 0) return deleteActions

    const selectors = actions
      .filter((action): action is Extract<OpsAction, { type: 'set_product_active' }> => action.type === 'set_product_active')
      .flatMap((action) => action.productSelectors)
    if (selectors.length > 0) {
      return [
        {
          type: 'delete_products',
          productSelectors: selectors,
          reason: 'Exclusão solicitada no comando',
        },
      ]
    }

    return [
      {
        type: 'delete_products',
        productSelectors: [command.trim()],
        reason: 'Exclusão solicitada no comando',
      },
    ]
  }

  if (wantsCreate) {
    const createActions = actions.filter((action) => action.type === 'create_product')
    if (createActions.length > 0) return createActions

    const inferredName =
      command.match(/produto\s+(.+?)(?:\s+do tipo|\s+com|\s+na categoria|$)/i)?.[1]?.trim() || command.trim()
    return [
      {
        type: 'create_product',
        name: inferredName,
        isBuildYourOwn: /montar|montavel|montável/i.test(command),
        reason: 'Criação solicitada no comando',
      },
    ]
  }

  return actions
}

async function parseWithAi(command: string, tenantId: string, catalog: Awaited<ReturnType<typeof loadCatalog>>) {
  const systemPrompt = `Você é um agente operacional de cardápio para delivery.
Converta o comando do lojista em JSON estrito.

Regras:
- Só use estes tipos de ação: set_product_active, set_extra_out_of_stock, remove_extra_from_products, clone_daily_meal, set_juice_bases, delete_products, create_product.
- Se o comando indicar apagar/excluir/deletar produto, use SEMPRE delete_products (nunca set_product_active).
- Se o comando pedir criar/adicionar novo produto, use create_product com os campos disponíveis.
- Produtos montáveis podem receber ações de recheios/adicionais.
- Bebidas simples (refrigerante, água, cerveja, café, chá) não devem receber montagem/adicionais.
- Suco/vitamina pode receber somente bases Água/Leite via set_juice_bases.
- Se houver ambiguidade, mantenha selectors textuais para resolução posterior (não invente IDs).

Formato obrigatório:
{
  "intent": "string",
  "summary": "string curta",
  "actions": [
    {
      "type": "create_product",
      "name": "Tapioca Salgada",
      "categorySelector": "Tapiocas",
      "price": 10,
      "isBuildYourOwn": true,
      "itemLabel": "Recheios",
      "itemNames": ["Frango", "Queijo"],
      "minItemsRequired": 1,
      "maxItemsIncluded": 2,
      "pricePerExtraItem": 0,
      "reason": "..."
    }
  ],
  "confirmationText": "texto estruturado e organizado para confirmação"
}`

  const catalogHint = [
    `Categorias: ${catalog.categories.map((c) => c.name).slice(0, 20).join(', ') || 'nenhuma'}`,
    `Produtos: ${catalog.products.map((p) => p.name).slice(0, 80).join(', ') || 'nenhum'}`,
  ].join('\n')

  const userPrompt = `Comando: ${command}\n\nContexto do cardápio:\n${catalogHint}`

  const response = await chatCompletion({
    tenantId,
    usageFeature: 'ops_agent_parse',
    temperature: 0.1,
    maxTokens: 1400,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  })

  const start = response.indexOf('{')
  const end = response.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('Resposta IA inválida')
  const parsed = JSON.parse(response.slice(start, end + 1))
  if (!Array.isArray(parsed?.actions) || parsed.actions.length === 0) {
    throw new Error('Plano sem ações válidas')
  }
  return {
    intent: String(parsed.intent || 'general_ops'),
    summary: String(parsed.summary || 'Plano operacional gerado'),
    confirmationText: String(parsed.confirmationText || ''),
    actions: parsed.actions as OpsAction[],
  }
}

function findProductsBySelector(products: CatalogProduct[], selector: string): ResolvedProduct[] {
  const key = normalize(selector)
  if (!key) return []
  return products
    .filter((product) => {
      const name = normalize(product.name)
      return name.includes(key) || key.includes(name)
    })
    .map((product) => ({
      id: product.id,
      name: product.name,
      categoryId: product.categoryId,
      categoryName: product.category.name,
      isActive: product.isActive,
      isBuildYourOwn: product.isBuildYourOwn,
      description: product.description,
    }))
}

function findCategoryBySelector(categories: Array<{ id: string; name: string }>, selector?: string) {
  if (!selector) return null
  const key = normalize(selector)
  if (!key) return null
  const exact = categories.find((category) => normalize(category.name) === key)
  if (exact) return exact
  return categories.find((category) => normalize(category.name).includes(key) || key.includes(normalize(category.name))) || null
}

function findExtrasBySelector(
  products: CatalogProduct[],
  selector: string,
  productIdsFilter?: Set<string>
) {
  const key = normalize(selector)
  const result: Array<{ id: string; name: string; productId: string; productName: string }> = []
  for (const product of products) {
    if (productIdsFilter && !productIdsFilter.has(product.id)) continue
    for (const extra of product.extras) {
      const name = normalize(extra.name)
      if (name.includes(key) || key.includes(name)) {
        result.push({
          id: extra.id,
          name: extra.name,
          productId: product.id,
          productName: product.name,
        })
      }
    }
  }
  return result
}

function buildPreview(plan: OpsPlan, catalog: Awaited<ReturnType<typeof loadCatalog>>): PreviewResult {
  const warnings: string[] = []
  const ambiguities: string[] = []
  const affectedProductMap = new Map<string, string>()
  const plannedCreates: string[] = []
  const suggestedQuestions: string[] = []
  const productsBySelector: Record<string, ResolvedProduct[]> = {}
  const extrasBySelector: Record<string, Array<{ id: string; name: string; productId: string; productName: string }>> = {}

  for (const action of plan.actions) {
    if (action.type === 'create_product') {
      const productName = action.name?.trim()
      if (!productName) {
        ambiguities.push('Faltou o nome do produto para criação.')
        continue
      }
      plannedCreates.push(productName)
      const category =
        findCategoryBySelector(catalog.categories, action.categorySelector) ||
        (normalize(productName).includes('tapioca')
          ? findCategoryBySelector(catalog.categories, 'tapioca')
          : null) ||
        catalog.categories[0] ||
        null
      if (!category) {
        ambiguities.push(`Não encontrei categoria ativa para criar "${productName}".`)
      }
      if (action.isBuildYourOwn && (!Array.isArray(action.itemNames) || action.itemNames.length === 0)) {
        warnings.push(`"${productName}" está como montável, mas sem itens/recheios informados.`)
      }
      if (action.isBuildYourOwn && (action.price == null || Number.isNaN(Number(action.price)))) {
        warnings.push(`"${productName}" será criado sem valor base definido (R$ 0,00).`)
      }
      continue
    }

    if (action.type === 'delete_products') {
      for (const selector of action.productSelectors) {
        const resolved = findProductsBySelector(catalog.products, selector)
        productsBySelector[`delete:${selector}`] = resolved
        if (resolved.length === 0) {
          ambiguities.push(`Não encontrei produto para excluir com "${selector}".`)
        } else if (resolved.length > 3) {
          ambiguities.push(`"${selector}" encontrou ${resolved.length} produtos para exclusão.`)
          suggestedQuestions.push(`Quais produtos exatamente devo excluir para "${selector}"?`)
        }
        resolved.forEach((product) => affectedProductMap.set(product.id, product.name))
      }
      continue
    }

    if (action.type === 'set_product_active') {
      for (const selector of action.productSelectors) {
        const resolved = findProductsBySelector(catalog.products, selector)
        productsBySelector[selector] = resolved
        if (resolved.length === 0) {
          ambiguities.push(`Não encontrei produto para "${selector}".`)
        } else if (resolved.length > 6) {
          ambiguities.push(`"${selector}" retornou muitos produtos (${resolved.length}).`)
          suggestedQuestions.push(`Qual produto exato para "${selector}"?`)
        }
        resolved.forEach((product) => affectedProductMap.set(product.id, product.name))
      }
      continue
    }

    if (action.type === 'remove_extra_from_products' || action.type === 'set_extra_out_of_stock') {
      const filterProducts = new Set<string>()
      const selectors = action.type === 'remove_extra_from_products' ? action.productSelectors : action.productSelectors || []
      for (const selector of selectors) {
        const resolvedProducts = findProductsBySelector(catalog.products, selector)
        productsBySelector[`product:${selector}`] = resolvedProducts
        resolvedProducts.forEach((product) => {
          filterProducts.add(product.id)
          affectedProductMap.set(product.id, product.name)
        })
      }
      const extraSelectors = action.extraSelectors
      for (const selector of extraSelectors) {
        const resolvedExtras = findExtrasBySelector(
          catalog.products,
          selector,
          filterProducts.size ? filterProducts : undefined
        )
        extrasBySelector[selector] = resolvedExtras
        if (resolvedExtras.length === 0) {
          ambiguities.push(`Não encontrei extra/recheio para "${selector}".`)
        }
        if (resolvedExtras.length > 10) {
          ambiguities.push(`"${selector}" retornou muitos extras (${resolvedExtras.length}).`)
        }
      }
      continue
    }

    if (action.type === 'clone_daily_meal') {
      const baseCandidates = action.baseProductSelector
        ? findProductsBySelector(catalog.products, action.baseProductSelector)
        : catalog.products.filter((item) => normalize(item.name).includes('marmita')).slice(0, 5).map((item) => ({
            id: item.id,
            name: item.name,
            categoryId: item.categoryId,
            categoryName: item.category.name,
            isActive: item.isActive,
            isBuildYourOwn: item.isBuildYourOwn,
            description: item.description,
          }))
      productsBySelector[`base:${action.baseProductSelector || 'marmita'}`] = baseCandidates
      if (!baseCandidates.length) {
        ambiguities.push('Não encontrei produto base para clonar a marmita do dia.')
      } else if (baseCandidates.length > 3) {
        ambiguities.push(`Encontrei ${baseCandidates.length} produtos base possíveis para marmita.`)
        suggestedQuestions.push('Qual produto base devo usar como modelo da marmita do dia?')
      }
      if (!action.itemNames.length) {
        warnings.push('Nenhum item do dia foi informado para a nova marmita.')
      }
      baseCandidates.forEach((product) => affectedProductMap.set(product.id, product.name))
      continue
    }

    if (action.type === 'set_juice_bases') {
      for (const selector of action.productSelectors) {
        const resolved = findProductsBySelector(catalog.products, selector)
        productsBySelector[`juice:${selector}`] = resolved
        if (!resolved.length) ambiguities.push(`Não encontrei suco para "${selector}".`)
        resolved.forEach((product) => affectedProductMap.set(product.id, product.name))
      }
      if (!action.bases.length) {
        ambiguities.push('Nenhuma base de suco informada (Água/Leite).')
      }
    }
  }

  const affectedProducts = Array.from(affectedProductMap.values())
  const impactCount = affectedProducts.length + plannedCreates.length
  const impactSummary =
    impactCount > 0
      ? `A operação deve impactar ${impactCount} produto(s).`
      : 'A operação ainda não encontrou produtos suficientes para aplicar.'

  return {
    impactSummary,
    warnings,
    ambiguities,
    affectedProducts,
    plannedCreates,
    suggestedQuestions,
    actionsDigest: sha256(stableStringify(plan.actions)),
    resolved: {
      productsBySelector,
      extrasBySelector,
    },
  }
}

async function applyPlan(
  tenantId: string,
  plan: OpsPlan,
  preview: PreviewResult
) {
  const reportLines: string[] = []
  const changedProducts = new Set<string>()
  const deletedProducts = new Set<string>()
  const beforeProducts = await prisma.product.findMany({
    where: {
      tenantId,
      id: {
        in: Object.values(preview.resolved.productsBySelector)
          .flat()
          .map((item) => item.id),
      },
    },
    include: {
      variants: true,
      extras: true,
      category: { select: { id: true, name: true } },
    },
  })
  const beforeById = new Map(beforeProducts.map((item) => [item.id, item]))
  const createdProductIds: string[] = []

  await prisma.$transaction(async (tx) => {
    for (const action of plan.actions) {
      if (action.type === 'create_product') {
        const name = action.name?.trim()
        if (!name) continue

        const categories = await tx.category.findMany({
          where: { tenantId, isActive: true },
          select: { id: true, name: true },
          orderBy: { order: 'asc' },
        })
        const category =
          findCategoryBySelector(categories, action.categorySelector) ||
          (normalize(name).includes('tapioca') ? findCategoryBySelector(categories, 'tapioca') : null) ||
          categories[0] ||
          null
        if (!category) {
          reportLines.push(`Não foi possível criar "${name}" porque não há categoria ativa.`)
          continue
        }

        const product = await tx.product.create({
          data: {
            tenantId,
            categoryId: category.id,
            name,
            description: action.description?.trim() || null,
            price: Number(action.price ?? 0),
            isActive: true,
            isBuildYourOwn: Boolean(action.isBuildYourOwn),
            buildYourOwnRecheiosLabel: action.isBuildYourOwn ? action.itemLabel?.trim() || 'Recheios' : null,
            buildYourOwnBasePrice: action.isBuildYourOwn ? Number(action.price ?? 0) : null,
            buildYourOwnMinRecheios: action.isBuildYourOwn ? Number(action.minItemsRequired || 1) : null,
            buildYourOwnMaxRecheiosIncluded: action.isBuildYourOwn
              ? Number(action.maxItemsIncluded || Math.max(1, action.itemNames?.length || 1))
              : null,
            buildYourOwnPricePerExtraRecheio: action.isBuildYourOwn ? Number(action.pricePerExtraItem || 0) : null,
            buildYourOwnCustomGroups:
              action.isBuildYourOwn && Array.isArray(action.itemNames) && action.itemNames.length
                ? [
                    {
                      key: 'itens-principais',
                      name: action.itemLabel?.trim() || 'Recheios',
                      minRequired: Number(action.minItemsRequired || 1),
                      maxIncluded: Number(action.maxItemsIncluded || Math.max(1, action.itemNames.length)),
                      pricePerExtra: Number(action.pricePerExtraItem || 0),
                      items: action.itemNames.map((item) => ({ name: item, price: 0 })),
                    },
                  ]
                : [],
          },
        })
        changedProducts.add(product.id)
        createdProductIds.push(product.id)

        if (action.isBuildYourOwn && Array.isArray(action.itemNames) && action.itemNames.length > 0) {
          for (const itemName of action.itemNames) {
            await tx.productExtra.create({
              data: {
                productId: product.id,
                name: itemName,
                price: 0,
                kind: 'GROUP',
                groupKey: 'itens-principais',
                isOutOfStock: false,
              },
            })
          }
        }

        reportLines.push(`Produto criado: "${product.name}".`)
        continue
      }

      if (action.type === 'delete_products') {
        const targets = action.productSelectors.flatMap(
          (selector) => preview.resolved.productsBySelector[`delete:${selector}`] || []
        )
        const productIds = targets.map((item) => item.id)
        if (!productIds.length) continue
        for (const productId of productIds) {
          await tx.product.deleteMany({
            where: { tenantId, id: productId },
          })
          deletedProducts.add(productId)
        }
        reportLines.push(`Excluídos ${productIds.length} produto(s).`)
        continue
      }

      if (action.type === 'set_product_active') {
        const productIds = action.productSelectors
          .flatMap((selector) => preview.resolved.productsBySelector[selector] || [])
          .map((item) => item.id)
        if (!productIds.length) continue
        await tx.product.updateMany({
          where: { tenantId, id: { in: productIds } },
          data: { isActive: action.isActive },
        })
        productIds.forEach((id) => changedProducts.add(id))
        reportLines.push(
          `${action.isActive ? 'Disponibilizados' : 'Indisponibilizados'} ${productIds.length} produto(s).`
        )
        continue
      }

      if (action.type === 'set_extra_out_of_stock') {
        const extraIds = action.extraSelectors
          .flatMap((selector) => preview.resolved.extrasBySelector[selector] || [])
          .map((item) => item.id)
        if (!extraIds.length) continue
        await tx.productExtra.updateMany({
          where: { id: { in: extraIds } },
          data: { isOutOfStock: action.isOutOfStock },
        })
        const relatedProducts = action.extraSelectors.flatMap(
          (selector) => preview.resolved.extrasBySelector[selector] || []
        )
        relatedProducts.forEach((entry) => changedProducts.add(entry.productId))
        reportLines.push(
          `${action.isOutOfStock ? 'Marcados em falta' : 'Marcados disponíveis'} ${extraIds.length} extra(s).`
        )
        continue
      }

      if (action.type === 'remove_extra_from_products') {
        const extraIds = action.extraSelectors
          .flatMap((selector) => preview.resolved.extrasBySelector[selector] || [])
          .map((item) => item.id)
        if (!extraIds.length) continue
        await tx.productExtra.updateMany({
          where: { id: { in: extraIds } },
          data: { isActive: false },
        })
        const relatedProducts = action.extraSelectors.flatMap(
          (selector) => preview.resolved.extrasBySelector[selector] || []
        )
        relatedProducts.forEach((entry) => changedProducts.add(entry.productId))
        reportLines.push(`Removidos ${extraIds.length} extra(s)/recheio(s) dos produtos alvo.`)
        continue
      }

      if (action.type === 'set_juice_bases') {
        const productIds = action.productSelectors
          .flatMap((selector) => preview.resolved.productsBySelector[`juice:${selector}`] || [])
          .map((item) => item.id)
        for (const productId of productIds) {
          await tx.product.update({
            where: { id: productId },
            data: {
              isBuildYourOwn: false,
              buildYourOwnRecheiosLabel: null,
              buildYourOwnBasePrice: null,
              buildYourOwnMinRecheios: null,
              buildYourOwnMaxRecheiosIncluded: null,
              buildYourOwnPricePerExtraRecheio: null,
              buildYourOwnMaxExtrasIncluded: null,
              buildYourOwnPricePerExtraAdicional: null,
              buildYourOwnCustomGroups: [],
            },
          })
          await tx.productVariant.updateMany({
            where: { productId, variantGroup: 'Base do suco' },
            data: { isActive: false },
          })
          for (const base of action.bases) {
            const variantName = base === 'AGUA' ? 'Água' : 'Leite'
            const variantPrice = Number(action.priceByBase?.[base] || 0)
            const existing = await tx.productVariant.findFirst({
              where: { productId, name: { equals: variantName, mode: 'insensitive' } },
              select: { id: true },
            })
            if (existing) {
              await tx.productVariant.update({
                where: { id: existing.id },
                data: {
                  isActive: true,
                  variantGroup: 'Base do suco',
                  price: variantPrice,
                },
              })
            } else {
              await tx.productVariant.create({
                data: {
                  productId,
                  name: variantName,
                  variantGroup: 'Base do suco',
                  price: variantPrice,
                },
              })
            }
          }
          changedProducts.add(productId)
        }
        reportLines.push(`Configuração de bases aplicada em ${productIds.length} suco(s).`)
        continue
      }

      if (action.type === 'clone_daily_meal') {
        const baseCandidates =
          preview.resolved.productsBySelector[`base:${action.baseProductSelector || 'marmita'}`] || []
        const baseId = baseCandidates[0]?.id
        if (!baseId) continue
        const baseProduct = await tx.product.findUnique({
          where: { id: baseId },
          include: { variants: true, extras: true },
        })
        if (!baseProduct) continue
        const clonedName = (action.newProductName || `${baseProduct.name} - Hoje`).trim()
        const cloned = await tx.product.create({
          data: {
            tenantId,
            categoryId: baseProduct.categoryId,
            name: clonedName,
            description: action.itemNames.length
              ? `Itens do dia: ${action.itemNames.join(', ')}`
              : baseProduct.description,
            image: baseProduct.image,
            price: baseProduct.price,
            comparePrice: baseProduct.comparePrice,
            trackStock: baseProduct.trackStock,
            stockQty: baseProduct.stockQty,
            lowStockThreshold: baseProduct.lowStockThreshold,
            isActive: true,
            isFeatured: baseProduct.isFeatured,
            order: baseProduct.order,
            tags: baseProduct.tags,
            isBuildYourOwn: baseProduct.isBuildYourOwn,
            autoScrollGroups: baseProduct.autoScrollGroups,
            buildYourOwnRecheiosLabel: baseProduct.buildYourOwnRecheiosLabel,
            buildYourOwnBasePrice: baseProduct.buildYourOwnBasePrice,
            buildYourOwnMinRecheios: baseProduct.buildYourOwnMinRecheios,
            buildYourOwnMaxRecheiosIncluded: baseProduct.buildYourOwnMaxRecheiosIncluded,
            buildYourOwnPricePerExtraRecheio: baseProduct.buildYourOwnPricePerExtraRecheio,
            buildYourOwnMaxExtrasIncluded: baseProduct.buildYourOwnMaxExtrasIncluded,
            buildYourOwnPricePerExtraAdicional: baseProduct.buildYourOwnPricePerExtraAdicional,
            buildYourOwnCustomGroups: Array.isArray(baseProduct.buildYourOwnCustomGroups)
              ? baseProduct.buildYourOwnCustomGroups
              : [],
          },
        })
        createdProductIds.push(cloned.id)
        changedProducts.add(cloned.id)

        for (const variant of baseProduct.variants.filter((item) => item.isActive)) {
          await tx.productVariant.create({
            data: {
              productId: cloned.id,
              name: variant.name,
              variantGroup: variant.variantGroup,
              price: variant.price,
            },
          })
        }

        if (action.itemNames.length > 0 && cloned.isBuildYourOwn) {
          const groupKey = 'itens-do-dia'
          await tx.product.update({
            where: { id: cloned.id },
            data: {
              buildYourOwnCustomGroups: [
                {
                  key: groupKey,
                  name: 'Itens do dia',
                  minRequired: 1,
                  maxIncluded: action.itemNames.length,
                  pricePerExtra: null,
                  items: action.itemNames.map((item) => ({ name: item, price: 0 })),
                },
              ],
            },
          })
          for (const item of action.itemNames) {
            await tx.productExtra.create({
              data: {
                productId: cloned.id,
                name: item,
                price: 0,
                kind: 'GROUP',
                groupKey,
                isOutOfStock: false,
              },
            })
          }
        } else {
          for (const extra of baseProduct.extras.filter((item) => item.isActive)) {
            await tx.productExtra.create({
              data: {
                productId: cloned.id,
                name: extra.name,
                price: extra.price,
                kind: extra.kind,
                groupKey: extra.groupKey,
                isOutOfStock: extra.isOutOfStock,
              },
            })
          }
        }

        if (action.disableBaseProduct) {
          await tx.product.update({
            where: { id: baseProduct.id },
            data: { isActive: false },
          })
          changedProducts.add(baseProduct.id)
        }
        reportLines.push(`Nova marmita criada: "${cloned.name}".`)
      }
    }
  })

  const afterProducts = await prisma.product.findMany({
    where: {
      tenantId,
      id: { in: Array.from(changedProducts).filter((id) => !deletedProducts.has(id)) },
    },
    include: {
      variants: true,
      extras: true,
      category: { select: { id: true, name: true } },
    },
  })

  return {
    report: {
      summary:
        reportLines.length > 0
          ? reportLines.join(' ')
          : 'Nenhuma alteração aplicável foi executada.',
      changedProducts: afterProducts.map((product) => product.name),
      changedProductIds: afterProducts.map((product) => product.id),
      deletedProducts: beforeProducts
        .filter((product) => deletedProducts.has(product.id))
        .map((product) => product.name),
      deletedProductIds: Array.from(deletedProducts),
    },
    snapshots: {
      beforeProducts: beforeProducts.map((product) => ({
        ...product,
        buildYourOwnCustomGroups: product.buildYourOwnCustomGroups,
      })),
      afterProducts: afterProducts.map((product) => ({
        ...product,
        buildYourOwnCustomGroups: product.buildYourOwnCustomGroups,
      })),
      createdProductIds,
    },
  }
}

async function undoExecution(tenantId: string, operationId: string) {
  const executionLog = await prisma.auditLog.findFirst({
    where: {
      tenantId,
      entityType: 'OPS_AGENT_EXECUTION',
      entityId: operationId,
    },
    orderBy: { createdAt: 'desc' },
  })
  if (!executionLog) {
    throw new Error('Operação não encontrada para desfazer.')
  }
  const alreadyUndone = await prisma.auditLog.findFirst({
    where: {
      tenantId,
      entityType: 'OPS_AGENT_UNDO',
      entityId: operationId,
    },
  })
  if (alreadyUndone) {
    throw new Error('Esta operação já foi desfeita.')
  }
  const changes = (executionLog.changes || {}) as any
  const undoUntil = Number(changes?.undoUntil || 0)
  if (!undoUntil || Date.now() > undoUntil) {
    throw new Error('Janela de desfazer expirada para esta operação.')
  }

  const snapshots = (changes?.snapshots || {}) as any
  const beforeProducts = Array.isArray(snapshots.beforeProducts) ? snapshots.beforeProducts : []
  const createdProductIds = Array.isArray(snapshots.createdProductIds) ? snapshots.createdProductIds : []

  await prisma.$transaction(async (tx) => {
    for (const createdId of createdProductIds) {
      await tx.product.updateMany({
        where: { tenantId, id: createdId },
        data: { isActive: false },
      })
    }
    for (const product of beforeProducts) {
      const restored = await tx.product.updateMany({
        where: { tenantId, id: product.id },
        data: {
          isActive: Boolean(product.isActive),
          name: product.name,
          description: product.description ?? null,
          image: product.image ?? null,
          price: Number(product.price || 0),
          comparePrice: product.comparePrice ?? null,
          trackStock: Boolean(product.trackStock),
          stockQty: product.stockQty ?? null,
          lowStockThreshold: product.lowStockThreshold ?? null,
          isFeatured: Boolean(product.isFeatured),
          isBuildYourOwn: Boolean(product.isBuildYourOwn),
          autoScrollGroups: Boolean(product.autoScrollGroups),
          buildYourOwnRecheiosLabel: product.buildYourOwnRecheiosLabel ?? null,
          buildYourOwnBasePrice: product.buildYourOwnBasePrice ?? null,
          buildYourOwnMinRecheios: product.buildYourOwnMinRecheios ?? null,
          buildYourOwnMaxRecheiosIncluded: product.buildYourOwnMaxRecheiosIncluded ?? null,
          buildYourOwnPricePerExtraRecheio: product.buildYourOwnPricePerExtraRecheio ?? null,
          buildYourOwnMaxExtrasIncluded: product.buildYourOwnMaxExtrasIncluded ?? null,
          buildYourOwnPricePerExtraAdicional: product.buildYourOwnPricePerExtraAdicional ?? null,
          buildYourOwnCustomGroups: product.buildYourOwnCustomGroups ?? [],
          order: Number(product.order || 0),
          tags: Array.isArray(product.tags) ? product.tags : [],
        },
      })
      if (restored.count === 0) {
        await tx.product.create({
          data: {
            id: product.id,
            tenantId,
            categoryId: product.categoryId,
            name: product.name,
            description: product.description ?? null,
            image: product.image ?? null,
            price: Number(product.price || 0),
            comparePrice: product.comparePrice ?? null,
            trackStock: Boolean(product.trackStock),
            stockQty: product.stockQty ?? null,
            lowStockThreshold: product.lowStockThreshold ?? null,
            isActive: Boolean(product.isActive),
            isFeatured: Boolean(product.isFeatured),
            isBuildYourOwn: Boolean(product.isBuildYourOwn),
            autoScrollGroups: Boolean(product.autoScrollGroups),
            buildYourOwnRecheiosLabel: product.buildYourOwnRecheiosLabel ?? null,
            buildYourOwnBasePrice: product.buildYourOwnBasePrice ?? null,
            buildYourOwnMinRecheios: product.buildYourOwnMinRecheios ?? null,
            buildYourOwnMaxRecheiosIncluded: product.buildYourOwnMaxRecheiosIncluded ?? null,
            buildYourOwnPricePerExtraRecheio: product.buildYourOwnPricePerExtraRecheio ?? null,
            buildYourOwnMaxExtrasIncluded: product.buildYourOwnMaxExtrasIncluded ?? null,
            buildYourOwnPricePerExtraAdicional: product.buildYourOwnPricePerExtraAdicional ?? null,
            buildYourOwnCustomGroups: product.buildYourOwnCustomGroups ?? [],
            order: Number(product.order || 0),
            tags: Array.isArray(product.tags) ? product.tags : [],
          },
        })
      }

      const extras = Array.isArray(product.extras) ? product.extras : []
      for (const extra of extras) {
        await tx.productExtra.upsert({
          where: { id: extra.id },
          update: {
            productId: product.id,
            name: extra.name,
            maxQuantity: extra.maxQuantity ?? null,
            isActive: Boolean(extra.isActive),
            isOutOfStock: Boolean(extra.isOutOfStock),
            kind: extra.kind ?? null,
            groupKey: extra.groupKey ?? null,
            price: Number(extra.price || 0),
          },
          create: {
            id: extra.id,
            productId: product.id,
            name: extra.name,
            maxQuantity: extra.maxQuantity ?? null,
            isActive: Boolean(extra.isActive),
            isOutOfStock: Boolean(extra.isOutOfStock),
            kind: extra.kind ?? null,
            groupKey: extra.groupKey ?? null,
            price: Number(extra.price || 0),
          },
        })
      }

      const variants = Array.isArray(product.variants) ? product.variants : []
      for (const variant of variants) {
        await tx.productVariant.upsert({
          where: { id: variant.id },
          update: {
            productId: product.id,
            name: variant.name,
            isActive: Boolean(variant.isActive),
            variantGroup: variant.variantGroup ?? null,
            price: Number(variant.price || 0),
          },
          create: {
            id: variant.id,
            productId: product.id,
            name: variant.name,
            isActive: Boolean(variant.isActive),
            variantGroup: variant.variantGroup ?? null,
            price: Number(variant.price || 0),
          },
        })
      }
    }
  })

  return {
    summary: 'Operação desfeita com sucesso. O cardápio retornou ao estado anterior.',
  }
}

export async function POST(request: NextRequest) {
  const auth = await ensureOpsPermission(request)
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  try {
    const body = await request.json().catch(() => ({}))
    const action = String(body?.action || '').trim()
    const tenantId = auth.tenantId
    const userId = auth.userId

    if (action === 'parse') {
      const command = String(body?.command || '').trim()
      if (command.length < 6) {
        return NextResponse.json({ error: 'Descreva melhor a ação operacional (mínimo 6 caracteres).' }, { status: 400 })
      }
      const catalog = await loadCatalog(tenantId)
      let parsed: Omit<OpsPlan, 'operationId' | 'operationIntentToken' | 'expiresAt'>
      try {
        parsed = await parseWithAi(command, tenantId, catalog)
      } catch {
        parsed = parseHeuristic(command)
      }
      const sanitizedActions = sanitizeOpsActions(parsed.actions as unknown[], command)
      parsed = {
        ...parsed,
        actions: coerceActionsByCommand(command, sanitizedActions),
      }
      parsed = {
        ...parsed,
        actions: parsed.actions.map((action) =>
          action.type === 'create_product' ? applyCreateHints(action, command) : action
        ),
      }
      if (!parsed.actions.length) {
        parsed = parseHeuristic(command)
      }
      const normalizedActions = JSON.parse(JSON.stringify(parsed.actions)) as OpsAction[]

      const operationId = randomUUID()
      const expiresAt = Date.now() + TOKEN_TTL_MS
      const actionsDigest = sha256(stableStringify(normalizedActions))
      const operationIntentToken = signOperationToken({
        operationId,
        tenantId,
        userId,
        actionsDigest,
        expiresAt,
      })
      const plan: OpsPlan = {
        operationId,
        intent: parsed.intent,
        summary: parsed.summary,
        actions: normalizedActions,
        confirmationText: buildConfirmationText(normalizedActions),
        operationIntentToken,
        expiresAt: new Date(expiresAt).toISOString(),
      }
      return NextResponse.json({ ok: true, plan })
    }

    if (action === 'preview') {
      const plan = body?.plan as OpsPlan
      if (!plan || !Array.isArray(plan.actions) || plan.actions.length === 0) {
        return NextResponse.json({ error: 'Plano inválido para prévia.' }, { status: 400 })
      }
      const catalog = await loadCatalog(tenantId)
      const preview = buildPreview(plan, catalog)
      return NextResponse.json({ ok: true, preview })
    }

    if (action === 'execute') {
      const plan = body?.plan as OpsPlan
      const operationIntentToken = String(body?.operationIntentToken || '')
      const idempotencyKey = String(body?.idempotencyKey || '').trim() || `ops-${plan?.operationId || randomUUID()}`
      if (!plan || !Array.isArray(plan.actions) || plan.actions.length === 0) {
        return NextResponse.json({ error: 'Plano inválido para execução.' }, { status: 400 })
      }
      const tokenPayload = verifyOperationToken(operationIntentToken)
      if (!tokenPayload) {
        return NextResponse.json({ error: 'Token de confirmação inválido.' }, { status: 400 })
      }
      if (tokenPayload.tenantId !== tenantId || tokenPayload.userId !== userId) {
        return NextResponse.json({ error: 'Token de confirmação não pertence ao usuário atual.' }, { status: 403 })
      }
      if (Number(tokenPayload.expiresAt || 0) < Date.now()) {
        return NextResponse.json({ error: 'Token de confirmação expirado.' }, { status: 400 })
      }
      const digest = sha256(stableStringify(plan.actions))
      if (tokenPayload.actionsDigest !== digest) {
        return NextResponse.json({ error: 'Plano alterado após confirmação. Gere nova prévia.' }, { status: 400 })
      }

      const marker = await prisma.auditLog.findFirst({
        where: { tenantId, entityType: 'OPS_AGENT_IDEMPOTENCY', entityId: idempotencyKey },
      })
      if (marker) {
        const markerChanges = (marker.changes || {}) as any
        return NextResponse.json({
          ok: true,
          operationId: markerChanges.operationId,
          report: markerChanges.report || { summary: 'Operação já executada anteriormente.', changedProducts: [] },
          idempotent: true,
        })
      }

      const catalog = await loadCatalog(tenantId)
      const preview = buildPreview(plan, catalog)
      if (preview.ambiguities.length > 0) {
        return NextResponse.json(
          {
            error: 'Existem ambiguidades que precisam de confirmação antes da execução.',
            preview,
          },
          { status: 409 }
        )
      }

      const applied = await applyPlan(tenantId, plan, preview)
      const operationId = plan.operationId || randomUUID()
      const undoUntil = Date.now() + UNDO_WINDOW_MS

      await createAuditLog({
        action: AuditAction.UPDATE,
        entityType: 'OPS_AGENT_EXECUTION',
        entityId: operationId,
        tenantId,
        userId,
        changes: {
          intent: plan.intent,
          idempotencyKey,
          actions: plan.actions,
          preview: {
            impactSummary: preview.impactSummary,
            warnings: preview.warnings,
            affectedProducts: preview.affectedProducts,
          },
          report: applied.report,
          snapshots: applied.snapshots,
          undoUntil,
          operationId,
        },
        notes: 'Execução do agente operacional diário',
      })

      await createAuditLog({
        action: AuditAction.UPDATE,
        entityType: 'OPS_AGENT_IDEMPOTENCY',
        entityId: idempotencyKey,
        tenantId,
        userId,
        changes: {
          operationId,
          report: applied.report,
        },
      })

      console.info('[ops-agent][execute]', {
        operationId,
        tenantId,
        userId,
        actions: plan.actions.length,
        affectedProducts: applied.report.changedProducts.length,
      })

      return NextResponse.json({
        ok: true,
        operationId,
        canUndoUntil: new Date(undoUntil).toISOString(),
        report: applied.report,
      })
    }

    if (action === 'undo') {
      const operationId = String(body?.operationId || '').trim()
      if (!operationId) {
        return NextResponse.json({ error: 'operationId é obrigatório para desfazer.' }, { status: 400 })
      }
      const report = await undoExecution(tenantId, operationId)
      await createAuditLog({
        action: AuditAction.UPDATE,
        entityType: 'OPS_AGENT_UNDO',
        entityId: operationId,
        tenantId,
        userId,
        changes: { operationId, report },
        notes: 'Desfazer operação do agente operacional diário',
      })
      console.info('[ops-agent][undo]', { operationId, tenantId, userId })
      return NextResponse.json({ ok: true, report })
    }

    return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 })
  } catch (error: any) {
    console.error('[ops-agent] error:', error)
    return NextResponse.json(
      { error: error?.message || 'Erro ao processar agente operacional.' },
      { status: 500 }
    )
  }
}

