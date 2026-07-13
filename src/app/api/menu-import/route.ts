import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { chatCompletion } from '@/lib/ai/openai'
import { applyNormalizedMenuToTenant } from '@/lib/menu-import/apply-menu-to-tenant'
import { ensurePdfjsNodePolyfills } from '@/lib/pdf/ensure-pdfjs-node-polyfills'
import {
  fetchAnotaMenuPayload,
  normalizeAnotaPayload,
} from '@/lib/menu-import/anota-catalog'
import {
  extractIfoodMerchantId,
  fetchIfoodMenuPayload,
  isIfoodMenuUrl,
  normalizeIfoodPayload,
} from '@/lib/menu-import/ifood-catalog'
import { fetchCerionShopMenu, isCerionShopUrl } from '@/lib/menu-import/cerion-catalog'
import type { NormalizedMenu } from '@/lib/menu-import/types'
import { cleanMenu } from '@/lib/menu-import/clean-menu'
import { normalizeMenuImageUrl } from '@/lib/menu-import/product-image'

/** Vision + normalização podem levar 1–3 min; evita corte do proxy/Next. */
export const maxDuration = 300

type ImportMethod = 'API' | 'FILE' | 'AI_SCRAPING'

const AI_MENU_SCHEMA_PROMPT = `Voce e especialista em cardapios de delivery no Brasil. Converta o material (texto ou layout) para JSON valido neste formato exato:
{
  "categories": [
    {
      "name": "string",
      "description": "opcional",
      "products": [
        {
          "name": "string",
          "description": "opcional",
          "price": 0,
          "image": "opcional URL",
          "isActive": true,
          "isBuildYourOwn": false,
          "buildYourOwnRecheiosLabel": "opcional",
          "buildYourOwnBasePrice": 0,
          "buildYourOwnMinRecheios": 0,
          "buildYourOwnMaxRecheiosIncluded": 0,
          "buildYourOwnPricePerExtraRecheio": 0,
          "buildYourOwnMaxExtrasIncluded": 0,
          "buildYourOwnPricePerExtraAdicional": 0,
          "buildYourOwnCustomGroups": [
            { "key": "string", "name": "string", "minRequired": 0, "maxAllowed": null, "maxIncluded": null, "pricePerExtra": null, "order": 0 }
          ],
          "variants": [{ "name": "string", "price": 0, "group": "Tamanho ou outro grupo" }],
          "extras": [{ "name": "string", "price": 0, "kind": "RECHEIO|EXTRA|GROUP", "groupKey": "opcional" }]
        }
      ]
    }
  ]
}

Regras:
- Retorne APENAS JSON puro, sem markdown, sem texto fora do JSON.
- Precos em numero (0 se ausente). Aceite valores tipo 29,90 no texto de entrada.
- Preserve nomes de categorias e ordem quando fizer sentido (Pizzas, Esfihas, Bebidas, etc.).
- Tamanhos de pizza (P, M, G, GG, Broto, Media, Grande, Familia, etc.): use "variants" com o mesmo produto base e "group": "Tamanho"; cada variant com seu preco.
- Produtos com complementos/adicionais pagos (ex: hamburgueres com ingredientes extras): "isBuildYourOwn": true; cada grupo de complementos em "buildYourOwnCustomGroups" com "key" unico (slug do nome, ex: "ingredientes-extras"); itens do grupo em "extras" com "kind": "GROUP" e "groupKey" = key do grupo.
- "Monte sua pizza", "escolha N sabores", lista de sabores com precos: "isBuildYourOwn": true; sabores em "extras" com "kind": "RECHEIO". Bordas, catupiry, ingredientes adicionais: "EXTRA" ou "GROUP" conforme o cardapio.
- Complementos, adicionais, observacoes com preco: "extras".
- "kind" RECHEIO = recheio/sabor; EXTRA = adicional avulso; GROUP = grupo opcional (ex: bordas, ingredientes) alinhado a buildYourOwnCustomGroups.
- IMPORTANTE para buildYourOwnCustomGroups: "maxAllowed" = maximo de itens que o cliente pode selecionar neste grupo (limite de selecao); "maxIncluded" = quantos itens sao gratuitos/inclusos no preco base (quase sempre null para grupos pagos — so use quando o cardapio diz explicitamente "X inclusos"). Para grupos onde cada item tem preco proprio e nenhum e gratuito: maxIncluded: null, pricePerExtra: null.
- Limite: no maximo 300 produtos no total; se passar, condense itens repetitivos ou menos importantes.
- Sem categorias explicitas: uma categoria "Geral".
- Nao invente itens que nao aparecem no material.
- OBRIGATORIO quando o cardapio mostrar: preencha "variants" (tamanhos), "extras" e "buildYourOwnCustomGroups" com adicionais, bordas, sabores e regras visiveis (min/max de escolhas). Hamburgueres/lanches com lista de adicionais pagos = isBuildYourOwn true + grupos + extras com kind GROUP.
- Pizzas com sabores/bordas: isBuildYourOwn true, sabores em extras kind RECHEIO, bordas em GROUP com groupKey.`

function isImageMenuFile(fileName: string, fileMimeType: string): boolean {
  const mime = (fileMimeType || '').toLowerCase()
  const name = (fileName || '').toLowerCase()
  if (mime.startsWith('image/')) return true
  return /\.(png|jpe?g|webp|gif)$/i.test(name)
}

function bufferLooksLikePdf(buf: Buffer): boolean {
  return buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-'
}

function parseJsonSafe(input: string): any | null {
  try {
    return JSON.parse(input)
  } catch {
    const match = input.match(/\{[\s\S]*\}/)
    if (!match) return null
    try {
      return JSON.parse(match[0])
    } catch {
      return null
    }
  }
}

function normalizePrice(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, value)
  if (typeof value === 'string') {
    const cleaned = value.replace(/[^\d,.-]/g, '').replace(',', '.')
    const parsed = Number(cleaned)
    if (Number.isFinite(parsed)) return Math.max(0, parsed)
  }
  return 0
}

function detectDelimiter(headerLine: string): string {
  const comma = (headerLine.match(/,/g) || []).length
  const semicolon = (headerLine.match(/;/g) || []).length
  const tab = (headerLine.match(/\t/g) || []).length
  if (semicolon >= comma && semicolon >= tab) return ';'
  if (tab >= comma && tab >= semicolon) return '\t'
  return ','
}

function parseCsvLike(content: string): NormalizedMenu {
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  if (lines.length === 0) return { categories: [] }

  const delimiter = detectDelimiter(lines[0])
  const headers = lines[0].split(delimiter).map((h) => h.trim().toLowerCase())

  const categoryIdx = headers.findIndex((h) => ['categoria', 'category'].includes(h))
  const productIdx = headers.findIndex((h) => ['produto', 'product', 'nome'].includes(h))
  const descriptionIdx = headers.findIndex((h) => ['descricao', 'descrição', 'description'].includes(h))
  const priceIdx = headers.findIndex((h) => ['preco', 'preço', 'price', 'valor'].includes(h))
  const imageIdx = headers.findIndex((h) => ['imagem', 'image', 'foto'].includes(h))

  const byCategory = new Map<string, NormalizedMenu['categories'][0]>()
  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split(delimiter).map((c) => c.trim())
    const categoryName = (categoryIdx >= 0 ? cols[categoryIdx] : '') || 'Geral'
    const productName = (productIdx >= 0 ? cols[productIdx] : '').trim()
    if (!productName) continue

    if (!byCategory.has(categoryName)) {
      byCategory.set(categoryName, { name: categoryName, products: [] })
    }

    byCategory.get(categoryName)!.products.push({
      name: productName,
      description: descriptionIdx >= 0 ? cols[descriptionIdx] : '',
      price: priceIdx >= 0 ? normalizePrice(cols[priceIdx]) : 0,
      image: imageIdx >= 0 ? normalizeMenuImageUrl(cols[imageIdx]) : undefined,
      isActive: true,
    })
  }

  return { categories: Array.from(byCategory.values()) }
}

async function normalizeWithAI(rawSource: string, tenantId?: string): Promise<NormalizedMenu> {
  const text = rawSource.slice(0, 120000)
  const model =
    process.env.MENU_IMPORT_TEXT_MODEL?.trim() ||
    process.env.OPENAI_MENU_IMPORT_MODEL?.trim() ||
    'gpt-4o-mini'
  const maxTextEnv = Number(process.env.MENU_IMPORT_TEXT_MAX_TOKENS)
  const maxTextTokens =
    Number.isFinite(maxTextEnv) && maxTextEnv > 0 ? Math.min(16384, maxTextEnv) : 6000
  const response = await chatCompletion({
    model,
    temperature: 0.1,
    maxTokens: maxTextTokens,
    messages: [
      { role: 'system', content: AI_MENU_SCHEMA_PROMPT },
      { role: 'user', content: text },
    ],
    tenantId,
    usageFeature: 'menu_import_normalize',
  })
  const parsed = parseJsonSafe(response)
  if (!parsed?.categories || !Array.isArray(parsed.categories)) {
    throw new Error('Não foi possível normalizar o cardápio com IA.')
  }
  return parsed as NormalizedMenu
}

async function normalizeWithVisionFromMenuImage(
  base64: string,
  mimeType: string,
  tenantId?: string,
  extraInstructions?: string
): Promise<NormalizedMenu> {
  const model =
    process.env.MENU_IMPORT_VISION_MODEL?.trim() ||
    process.env.OPENAI_VISION_MODEL?.trim() ||
    'gpt-4o'
  const safeMime = /^image\/(png|jpe?g|webp|gif)$/i.test(mimeType) ? mimeType : 'image/png'
  const dataUrl = `data:${safeMime};base64,${base64}`
  const maxVisionEnv = Number(process.env.MENU_IMPORT_VISION_MAX_TOKENS)
  const maxVisionTokens =
    Number.isFinite(maxVisionEnv) && maxVisionEnv > 0 ? Math.min(16384, maxVisionEnv) : 8192
  const visionDetail = (process.env.MENU_IMPORT_VISION_DETAIL || 'auto').trim() as 'low' | 'high' | 'auto'
  const userText =
    'Extraia o cardapio completo desta imagem. Se houver varias colunas ou secoes, preserve a estrutura em categorias. ' +
    'Inclua TODOS os adicionais, tamanhos, sabores, bordas e regras de escolha visiveis (extras + buildYourOwnCustomGroups).'
  const instructionBlock =
    extraInstructions?.trim() ?
      `\n\nInstrucoes do lojista para esta importacao:\n${extraInstructions.trim().slice(0, 4000)}`
    : ''

  const response = await chatCompletion({
    model,
    temperature: 0.05,
    maxTokens: maxVisionTokens,
    messages: [
      {
        role: 'system',
        content: `${AI_MENU_SCHEMA_PROMPT}\n\nVoce recebera uma IMAGEM de cardapio (foto, captura ou pagina escaneada). Leia todo o texto visivel e extraia categorias, precos, tamanhos, adicionais e regras.`,
      },
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: userText + instructionBlock,
          },
          { type: 'image_url', image_url: { url: dataUrl, detail: visionDetail } },
        ],
      },
    ],
    tenantId,
    usageFeature: 'menu_import_vision',
  })
  const parsed = parseJsonSafe(response)
  if (!parsed?.categories || !Array.isArray(parsed.categories)) {
    throw new Error('Não foi possível interpretar o cardápio na imagem com IA.')
  }
  return parsed as NormalizedMenu
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function extractJsonBlocksFromHtml(html: string): string[] {
  const blocks: string[] = []
  const scriptRegex = /<script[^>]*>([\s\S]*?)<\/script>/gi
  let match: RegExpExecArray | null

  while ((match = scriptRegex.exec(html)) !== null) {
    const content = (match[1] || '').trim()
    if (!content) continue

    const direct = parseJsonSafe(content)
    if (direct) {
      blocks.push(JSON.stringify(direct))
      continue
    }

    const objectMatch = content.match(/\{[\s\S]*\}/)
    if (objectMatch) {
      const parsed = parseJsonSafe(objectMatch[0])
      if (parsed) blocks.push(JSON.stringify(parsed))
    }
  }

  return blocks
}

function extractCandidateUrlsFromHtml(html: string, sourceUrl: string): string[] {
  const found = new Set<string>()
  const base = new URL(sourceUrl)

  const pushCandidate = (raw: string) => {
    if (!raw) return
    const cleaned = raw
      .trim()
      .replace(/^['"]|['"]$/g, '')
      .replace(/\\u002F/g, '/')
      .replace(/\\\//g, '/')
      .replace(/&amp;/g, '&')

    if (!cleaned) return

    try {
      const abs = cleaned.startsWith('http')
        ? new URL(cleaned)
        : cleaned.startsWith('//')
        ? new URL(`https:${cleaned}`)
        : new URL(cleaned, base)

      if (!['http:', 'https:'].includes(abs.protocol)) return
      if (abs.host !== base.host) return

      const urlString = abs.toString()
      const path = abs.pathname.toLowerCase()
      const hasInterestingPath =
        path.endsWith('.json') ||
        /\/(api|cardapio|cardapio-digital|menu|catalog|produto|products|store|loja)\b/.test(path)

      if (hasInterestingPath) {
        found.add(urlString)
      }
    } catch {
      // Ignora candidatos inválidos.
    }
  }

  const quotedUrlRegex = /["'](https?:\/\/[^"']+|\/\/[^"']+|\/[^"']+)["']/g
  let match: RegExpExecArray | null
  while ((match = quotedUrlRegex.exec(html)) !== null) {
    pushCandidate(match[1] || '')
  }

  return Array.from(found).slice(0, 20)
}

async function fetchInstaDeliveryMenuPayload(sourceUrl: string): Promise<string | null> {
  try {
    const parsed = new URL(sourceUrl)
    const host = parsed.hostname.toLowerCase()
    if (!host.includes('instadelivery.com.br')) return null

    const slug = parsed.pathname.replace(/^\//, '').split('/')[0]?.trim()
    if (!slug) return null

    const commonHeaders: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (compatible; iDeliveryImporter/1.0)',
      Accept: 'application/json,*/*',
      Referer: sourceUrl,
    }

    // Tentativas de endpoints conhecidos do InstaDelivery
    const candidates = [
      `https://instadelivery.com.br/api/store/${slug}`,
      `https://instadelivery.com.br/api/stores/${slug}`,
      `https://instadelivery.com.br/api/menu/${slug}`,
      `https://instadelivery.com.br/api/catalog/${slug}`,
      `https://instadelivery.com.br/api/v1/stores/${slug}/menu`,
      `https://instadelivery.com.br/api/v1/catalog/${slug}`,
      `https://api.instadelivery.com.br/stores/${slug}`,
      `https://api.instadelivery.com.br/store/${slug}`,
      `https://api.instadelivery.com.br/catalog/${slug}`,
      `https://api.instadelivery.com.br/v1/stores/${slug}/menu`,
    ]

    for (const url of candidates) {
      try {
        const res = await fetch(url, { headers: commonHeaders, cache: 'no-store' })
        if (!res.ok) continue
        const text = await res.text()
        if (text && text.trim().length > 50) return text
      } catch {
        // Tenta próximo
      }
    }

    // Fallback: tenta o HTML com accept text/html e extrai dados
    const htmlRes = await fetch(sourceUrl, {
      headers: {
        ...commonHeaders,
        Accept: 'text/html,application/xhtml+xml,*/*',
        'Accept-Language': 'pt-BR,pt;q=0.9',
      },
      cache: 'no-store',
    })
    if (!htmlRes.ok) return null
    const html = await htmlRes.text()
    // Procura por dados JSON embutidos no HTML (Next.js __NEXT_DATA__ ou similar)
    const nextDataMatch = html.match(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)
    if (nextDataMatch?.[1]) return nextDataMatch[1]
    const nuxtMatch = html.match(/window\.__NUXT__\s*=\s*(\{[\s\S]*?\});/)
    if (nuxtMatch?.[1]) return nuxtMatch[1]
    return null
  } catch {
    return null
  }
}

// Sinaliza que uma URL é do Saipos (SPA sem scraping possível)
const SAIPOS_UNSUPPORTED = '__SAIPOS_UNSUPPORTED__'

async function fetchSaiposMenuPayload(sourceUrl: string): Promise<string | null> {
  try {
    const parsed = new URL(sourceUrl)
    const host = parsed.hostname.toLowerCase()
    if (!host.endsWith('.saipos.com') && !host.includes('saipos.com')) return null

    const browserHeaders: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      Accept: 'application/json, */*',
      'Accept-Language': 'pt-BR,pt;q=0.9',
      Referer: sourceUrl,
      Origin: `https://${host}`,
    }

    // API real do Saipos: busca dados da loja pelo domain_name
    const filter = encodeURIComponent(
      JSON.stringify({ domain_name: host, no_cache: Date.now(), is_table_module: false })
    )
    const storeRes = await fetch(
      `https://delivery-api.saipos.com/v1/stores?filter=${filter}`,
      { headers: browserHeaders, cache: 'no-store' }
    )

    if (storeRes.ok) {
      const storeData = await storeRes.json()
      const store = Array.isArray(storeData) ? storeData[0] : null
      if (store) {
        const idStore: number = store.id_store
        const tradeName: string = store.trade_name || store.store_name || ''
        const categoriesRaw: string = typeof store.categories === 'string' ? store.categories : ''

        // Tenta buscar itens — requer auth mas vale tentar
        if (idStore) {
          const itemsFilter = encodeURIComponent(
            JSON.stringify({ include: ['category_item', 'choices'] })
          )
          try {
            const itemsRes = await fetch(
              `https://delivery-api.saipos.com/v1/stores/${idStore}/items?filter=${itemsFilter}`,
              { headers: browserHeaders, cache: 'no-store' }
            )
            if (itemsRes.ok) {
              const items = await itemsRes.json()
              if (Array.isArray(items) && items.length > 0) {
                return JSON.stringify({ store: { id: idStore, name: tradeName }, items })
              }
            }
          } catch {
            // items requer auth; continua
          }
        }

        // Sem itens disponíveis — retorna dados parciais para ajudar o AI
        if (categoriesRaw) {
          const categoryNames = categoriesRaw
            .split('**')
            .map((s: string) => s.split('##')[1])
            .filter(Boolean)
          return JSON.stringify({
            store: { id: idStore, name: tradeName },
            categoriesOnly: categoryNames,
            note: 'Saipos delivery site — items require authentication. Only category names available.',
          })
        }
      }
    }

    // Saipos é uma SPA Angular; sem dados de API, não é possível scraping
    return SAIPOS_UNSUPPORTED
  } catch {
    return SAIPOS_UNSUPPORTED
  }
}

async function normalizeWithAIFallback(
  sources: string[],
  tenantId?: string
): Promise<NormalizedMenu | null> {
  for (const source of sources) {
    if (!source || !source.trim()) continue
    try {
      const normalized = await normalizeWithAI(source, tenantId)
      const cleaned = cleanMenu(normalized)
      if (cleaned.categories.length > 0) return cleaned
    } catch {
      // Tenta próxima fonte candidata.
    }
  }
  return null
}

function normalizeSourceUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  if (trimmed.startsWith('//')) return `https:${trimmed}`
  return `https://${trimmed}`
}

function isValidUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const method = body?.method as ImportMethod
    const overwriteExisting = Boolean(body?.overwriteExisting)
    const previewOnly = Boolean(body?.previewOnly)
    const simulateOnly = Boolean(body?.simulateOnly)
    const preparedMenu = body?.preparedMenu as NormalizedMenu | undefined

    if (!method || !['API', 'FILE', 'AI_SCRAPING'].includes(method)) {
      return NextResponse.json({ error: 'Método de importação inválido.' }, { status: 400 })
    }

    let normalizedMenu: NormalizedMenu | null = null

    if (preparedMenu?.categories && Array.isArray(preparedMenu.categories)) {
      normalizedMenu = preparedMenu
    }

    if (!normalizedMenu && method === 'FILE') {
      const fileContent = String(body?.fileContent || '')
      const fileName = String(body?.fileName || '')
      const fileBase64 = String(body?.fileBase64 || '')
      const fileMimeType = String(body?.fileMimeType || '')
      if (!fileContent.trim() && !fileBase64.trim()) {
        return NextResponse.json({ error: 'Arquivo vazio.' }, { status: 400 })
      }

      const isPdfFile =
        fileName.toLowerCase().endsWith('.pdf') ||
        fileMimeType.toLowerCase().includes('pdf') ||
        bufferLooksLikePdf(Buffer.from(fileBase64, 'base64'))

      if (isImageMenuFile(fileName, fileMimeType)) {
        if (!fileBase64.trim()) {
          return NextResponse.json(
            { error: 'Não foi possível ler a imagem. Selecione o arquivo novamente.' },
            { status: 400 }
          )
        }
        const aiInstructions = String(body?.aiInstructions || '').trim()
        normalizedMenu = await normalizeWithVisionFromMenuImage(
          fileBase64.trim(),
          fileMimeType || 'image/png',
          tenantId,
          aiInstructions || undefined
        )
      } else if (isPdfFile) {
        if (!fileBase64.trim()) {
          return NextResponse.json(
            { error: 'Não foi possível ler o PDF enviado. Tente selecionar o arquivo novamente.' },
            { status: 400 }
          )
        }
        const pdfBuffer = Buffer.from(fileBase64, 'base64')
        if (!pdfBuffer.length) {
          return NextResponse.json({ error: 'PDF inválido ou vazio.' }, { status: 400 })
        }
        ensurePdfjsNodePolyfills()
        const { PDFParse } = await import('pdf-parse')
        const parser = new PDFParse({ data: pdfBuffer })
        const parsedPdf = await parser.getText()
        const pdfText = String(parsedPdf?.text || '').trim()
        await parser.destroy().catch(() => undefined)
        if (!pdfText) {
          return NextResponse.json(
            {
              error:
                'Não consegui extrair texto desse PDF (pode ser escaneado como imagem). Tente enviar uma foto nítida do cardápio (PNG/JPEG), CSV/JSON, ou um PDF com texto selecionável.',
            },
            { status: 400 }
          )
        }
        normalizedMenu = await normalizeWithAI(pdfText, tenantId)
      } else if (fileName.toLowerCase().endsWith('.json')) {
        const parsed = parseJsonSafe(fileContent)
        if (!parsed) {
          return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 })
        }
        normalizedMenu = parsed?.categories ? (parsed as NormalizedMenu) : await normalizeWithAI(fileContent, tenantId)
      } else {
        normalizedMenu = parseCsvLike(fileContent)
        if (normalizedMenu.categories.length === 0) {
          normalizedMenu = await normalizeWithAI(fileContent, tenantId)
        }
      }
    }

    if (!normalizedMenu && method === 'API') {
      const sourceUrl = normalizeSourceUrl(body?.sourceUrl)
      const apiKey = String(body?.apiKey || '').trim()
      if (!sourceUrl) {
        return NextResponse.json({ error: 'Informe a URL da API de origem.' }, { status: 400 })
      }
      if (!isValidUrl(sourceUrl)) {
        return NextResponse.json({ error: 'URL inválida. Verifique o endereço informado.' }, { status: 400 })
      }

      const headers: Record<string, string> = { Accept: 'application/json' }
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`

      const response = await fetch(sourceUrl, { headers, cache: 'no-store' })
      if (!response.ok) {
        return NextResponse.json({ error: `Falha ao acessar API de origem (${response.status}).` }, { status: 400 })
      }
      const text = await response.text()
      const parsed = parseJsonSafe(text)
      if (parsed?.categories) {
        normalizedMenu = parsed as NormalizedMenu
      } else {
        normalizedMenu = await normalizeWithAI(text, tenantId)
      }
    }

    if (!normalizedMenu && method === 'AI_SCRAPING') {
      const sourceUrl = normalizeSourceUrl(body?.sourceUrl)
      if (!sourceUrl) {
        return NextResponse.json({ error: 'Informe a URL da página para scraping.' }, { status: 400 })
      }
      if (!isValidUrl(sourceUrl)) {
        return NextResponse.json({ error: 'URL inválida. Verifique o endereço informado.' }, { status: 400 })
      }

      if (isIfoodMenuUrl(sourceUrl)) {
        if (!extractIfoodMerchantId(sourceUrl)) {
          return NextResponse.json(
            {
              error:
                'Link do iFood incompleto. Abra a página da loja no navegador e copie o endereço completo — ele deve terminar com um código no formato xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx (ex.: .../nome-da-loja/abc12345-...).',
            },
            { status: 400 }
          )
        }

        const ifoodPayload = await fetchIfoodMenuPayload(sourceUrl)
        if (ifoodPayload) {
          const parsedIfood = parseJsonSafe(ifoodPayload)
          const normalizedIfood = parsedIfood ? normalizeIfoodPayload(parsedIfood) : null
          const cleanedIfood = normalizedIfood ? cleanMenu(normalizedIfood) : null
          if (cleanedIfood && cleanedIfood.categories.length > 0) {
            normalizedMenu = cleanedIfood
          }
        }

        if (!normalizedMenu) {
          return NextResponse.json(
            {
              error:
                'Não foi possível carregar o cardápio desta loja no iFood. Confira se o link é da loja certa e se ela está disponível no app; tente abrir o cardápio no iFood e copiar o link novamente.',
            },
            { status: 400 }
          )
        }
      }

      if (!normalizedMenu && isCerionShopUrl(sourceUrl)) {
        const cerionMenu = await fetchCerionShopMenu(sourceUrl)
        if (cerionMenu && cerionMenu.categories.length > 0) {
          normalizedMenu = cleanMenu(cerionMenu)
        }
      }

      if (!normalizedMenu) {
      const browserUA =
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'

      // Tenta fetchers de plataformas específicas ANTES de tentar o HTML principal
      // (alguns sites como Saipos bloqueiam o HTML mas expõem API)
      const [anotaPayload, instaPayload, saiposPayload] = await Promise.all([
        fetchAnotaMenuPayload(sourceUrl),
        fetchInstaDeliveryMenuPayload(sourceUrl),
        fetchSaiposMenuPayload(sourceUrl),
      ])

      if (anotaPayload) {
        const parsedAnota = parseJsonSafe(anotaPayload)
        const normalizedAnota = parsedAnota ? normalizeAnotaPayload(parsedAnota) : null
        const cleanedAnota = normalizedAnota ? cleanMenu(normalizedAnota) : null
        if (cleanedAnota && cleanedAnota.categories.length > 0) {
          normalizedMenu = cleanedAnota
        }
      }

      if (!normalizedMenu && instaPayload) {
        const parsed = parseJsonSafe(instaPayload)
        if (parsed?.categories) {
          normalizedMenu = cleanMenu(parsed as NormalizedMenu)
        } else if (instaPayload.trim()) {
          const fromInsta = await normalizeWithAIFallback([instaPayload], tenantId)
          if (fromInsta) normalizedMenu = fromInsta
        }
      }

      // Saipos: detecta se foi sinalizado como SPA inacessível
      const isSaiposUrl = sourceUrl.toLowerCase().includes('saipos.com')
      const saiposUnsupported = saiposPayload === SAIPOS_UNSUPPORTED
      const saiposDataPayload = saiposUnsupported ? null : saiposPayload

      if (!normalizedMenu && saiposDataPayload) {
        const parsed = parseJsonSafe(saiposDataPayload)
        if (parsed?.categories) {
          normalizedMenu = cleanMenu(parsed as NormalizedMenu)
        } else if (saiposDataPayload.trim()) {
          const fromSaipos = await normalizeWithAIFallback([saiposDataPayload], tenantId)
          if (fromSaipos) normalizedMenu = fromSaipos
        }
      }

      // Saipos identificado como SPA inacessível — retorna erro específico imediatamente
      if (!normalizedMenu && isSaiposUrl && saiposUnsupported) {
        return NextResponse.json(
          {
            error:
              'O Saipos é um aplicativo JavaScript (SPA) que carrega o cardápio dinamicamente e bloqueia scraping de servidores. Para importar, exporte o cardápio como PDF ou imagem e use a opção "Arquivo".',
          },
          { status: 400 }
        )
      }

      // Fetch genérico do HTML — só executa se plataformas específicas não resolveram
      let html = ''
      let textOnly = ''
      let jsonBlocks: string[] = []
      if (!normalizedMenu) {
        const response = await fetch(sourceUrl, {
          headers: {
            'User-Agent': browserUA,
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'pt-BR,pt;q=0.9',
          },
          cache: 'no-store',
        })
        if (!response.ok) {
          // Se algum fetcher de plataforma retornou algo, usa como fallback de IA antes de falhar
          const platformFallback = saiposDataPayload || anotaPayload || instaPayload
          if (platformFallback?.trim()) {
            const fromPlatform = await normalizeWithAIFallback([platformFallback], tenantId)
            if (fromPlatform) {
              normalizedMenu = fromPlatform
            }
          }
          if (!normalizedMenu) {
            return NextResponse.json({ error: `Falha ao acessar página (${response.status}).` }, { status: 400 })
          }
        } else {
          html = await response.text()
          textOnly = stripHtmlToText(html)
          jsonBlocks = extractJsonBlocksFromHtml(html).slice(0, 8)
        }
      }

      if (!normalizedMenu) {
        const candidates = [anotaPayload || '', instaPayload || '', saiposDataPayload || '', html, textOnly, ...jsonBlocks]
        const best = await normalizeWithAIFallback(candidates, tenantId)
        if (best) {
          normalizedMenu = best
        } else {
        const endpointCandidates = extractCandidateUrlsFromHtml(html, sourceUrl)
        const endpointPayloads: string[] = []

        for (const endpointUrl of endpointCandidates) {
          try {
            const endpointResponse = await fetch(endpointUrl, {
              headers: {
                'User-Agent': browserUA,
                Accept: 'application/json,text/plain,text/html,*/*',
                'Accept-Language': 'pt-BR,pt;q=0.9',
                Referer: sourceUrl,
              },
              cache: 'no-store',
            })

            if (!endpointResponse.ok) continue
            const endpointText = await endpointResponse.text()
            if (!endpointText.trim()) continue

            endpointPayloads.push(endpointText.slice(0, 120000))
          } catch {
            // Ignora endpoint indisponível e tenta o próximo.
          }
        }

        const fromEndpoints = await normalizeWithAIFallback(endpointPayloads, tenantId)
        if (!fromEndpoints) {
          const isKnownSpa =
            sourceUrl.includes('instadelivery.com.br') ||
            sourceUrl.includes('goomer.app') ||
            sourceUrl.includes('cardapio.digital') ||
            sourceUrl.includes('saipos.com')
          return NextResponse.json(
            {
              error: isKnownSpa
                ? 'Esse site carrega o cardápio via JavaScript e não é possível ler automaticamente. Tire um print da tela do cardápio e importe pela opção "Arquivo" (imagem), ou exporte o cardápio como CSV/JSON na plataforma de origem.'
                : 'Não foi possível identificar produtos nessa URL automaticamente. Tente URL da API, arquivo (JSON/CSV) ou outra página que exiba o cardápio completo.',
            },
            { status: 400 }
          )
        }
        normalizedMenu = fromEndpoints
      }
      }
      }
    }

    if (!normalizedMenu) {
      return NextResponse.json({ error: 'Não foi possível preparar os dados para importação.' }, { status: 400 })
    }

    const cleaned = cleanMenu(normalizedMenu)
    if (cleaned.categories.length === 0) {
      return NextResponse.json({ error: 'Nenhum produto válido encontrado para importar.' }, { status: 400 })
    }

    const previewPayload = {
      categories: cleaned.categories.length,
      products: cleaned.categories.reduce((sum, c) => sum + c.products.length, 0),
      sample: cleaned.categories.slice(0, 8).map((category) => ({
        name: category.name,
        products: category.products.slice(0, 10).map((product) => ({
          name: product.name,
          price: product.price,
        })),
      })),
      menu: cleaned,
    }

    if (previewOnly) {
      return NextResponse.json({
        success: true,
        method,
        preview: previewPayload,
        message: 'Pré-visualização gerada com sucesso.',
      })
    }

    if (simulateOnly) {
      return NextResponse.json({
        success: true,
        method,
        simulated: true,
        preview: previewPayload,
        message: 'Simulação concluída. Nenhum dado foi salvo.',
      })
    }

    const result = await applyNormalizedMenuToTenant({ tenantId, menu: cleaned, overwriteExisting })

    return NextResponse.json({
      success: true,
      method,
      imported: result,
      message: 'Importação concluída com sucesso.',
    })
  } catch (error: any) {
    console.error('[menu-import] erro:', error)
    const msg = String(error?.message || '')
    const isTimeout =
      /timeout|timed out|ETIMEDOUT|ECONNRESET|504|502/i.test(msg) ||
      error?.name === 'AbortError'
    return NextResponse.json(
      {
        error: isTimeout
          ? 'A leitura do cardápio demorou demais (timeout). Tente uma foto menor/nítida ou aguarde e tente de novo — a cobrança de tokens pode ter ocorrido na tentativa anterior.'
          : error?.message || 'Erro ao importar cardápio.',
        code: isTimeout ? 'MENU_IMPORT_TIMEOUT' : undefined,
      },
      { status: isTimeout ? 504 : 500 }
    )
  }
}

