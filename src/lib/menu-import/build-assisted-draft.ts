/**
 * Geração de rascunho de cardápio assistido por IA.
 * Usado no onboarding mode route e no job de provisionamento trial.
 */
import { chatCompletion } from '@/lib/ai/openai'
import { ensurePdfjsNodePolyfills } from '@/lib/pdf/ensure-pdfjs-node-polyfills'

export type AssistedFileInput = {
  name?: string
  mimeType?: string
  base64?: string
  url?: string
}

export type DraftProduct = {
  name: string
  description?: string
  price: number
  pricePending?: boolean
}

export type DraftCategory = {
  name: string
  products: DraftProduct[]
}

export type AssistedMenuDraftResult = {
  categories: DraftCategory[]
  pendingPricesCount: number
  totalProducts: number
  sourceType: 'BRIEF_ONLY' | 'TEXT_FILE' | 'PDF' | 'IMAGE'
}

const SYSTEM_PROMPT =
  'Voce e um especialista em estruturação de cardapio para delivery. Retorne somente JSON com formato: ' +
  '{"categories":[{"name":"Categoria","products":[{"name":"Produto","description":"Opcional","price":0,"pricePending":true}]}]}. ' +
  'Regras: criar categorias corretas, organizar itens por contexto, se preco ausente use price=0 e pricePending=true, se tiver preco claro use pricePending=false.'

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
    const parsed = Number(value.replace(/[^\d,.-]/g, '').replace(',', '.'))
    if (Number.isFinite(parsed)) return Math.max(0, parsed)
  }
  return 0
}

export function sanitizeDraft(input: any): {
  categories: DraftCategory[]
  pendingPricesCount: number
  totalProducts: number
} {
  const rawCategories = Array.isArray(input?.categories) ? input.categories : []
  const categories: DraftCategory[] = []
  let pendingPricesCount = 0

  for (const rawCategory of rawCategories) {
    const categoryName = String(rawCategory?.name || '').trim() || 'Geral'
    const productsRaw = Array.isArray(rawCategory?.products) ? rawCategory.products : []
    const products: DraftProduct[] = []
    for (const rawProduct of productsRaw) {
      const name = String(rawProduct?.name || '').trim()
      if (!name) continue
      const parsedPrice = normalizePrice(rawProduct?.price)
      const hasPrice = rawProduct?.price != null && parsedPrice > 0
      const pricePending = rawProduct?.pricePending === true || !hasPrice
      if (pricePending) pendingPricesCount += 1
      products.push({
        name,
        description: rawProduct?.description ? String(rawProduct.description).trim() : undefined,
        price: hasPrice ? parsedPrice : 0,
        pricePending,
      })
    }
    if (products.length > 0) categories.push({ name: categoryName, products })
  }

  const totalProducts = categories.reduce((acc, c) => acc + c.products.length, 0)
  return { categories, pendingPricesCount, totalProducts }
}

export async function buildAssistedMenuDraft(input: {
  tenantId: string
  assistedBrief: string
  file?: AssistedFileInput
}): Promise<AssistedMenuDraftResult> {
  const brief = input.assistedBrief.trim()
  const file = input.file
  const mime = String(file?.mimeType || '').toLowerCase()
  const base64 = String(file?.base64 || '')
  const hasFile = Boolean(base64 && mime)

  let extractedText = ''
  let sourceType: AssistedMenuDraftResult['sourceType'] = 'BRIEF_ONLY'

  if (hasFile && mime.includes('pdf')) {
    ensurePdfjsNodePolyfills()
    const { PDFParse } = await import('pdf-parse')
    const parser = new PDFParse({ data: Buffer.from(base64, 'base64') })
    const parsed = await parser.getText()
    extractedText = String(parsed?.text || '').slice(0, 120000).trim()
    await parser.destroy().catch(() => undefined)
    sourceType = 'PDF'
  } else if (
    hasFile &&
    (mime.startsWith('text/') || mime.includes('json') || mime.includes('csv') || mime.includes('excel') || mime.includes('sheet'))
  ) {
    extractedText = Buffer.from(base64, 'base64').toString('utf-8').slice(0, 120000).trim()
    sourceType = 'TEXT_FILE'
  } else if (hasFile && mime.startsWith('image/')) {
    sourceType = 'IMAGE'
  }

  const userTextPayload = `Resumo do lojista:\n${brief || 'Nao informado'}\n\nConteudo extraido:\n${extractedText || 'Nao disponivel'}`

  let modelResponse = ''
  if (sourceType === 'IMAGE' && hasFile) {
    const apiKey = process.env.OPENAI_API_KEY
    if (!apiKey) throw new Error('OPENAI_API_KEY nao configurada')
    const raw = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.1,
        max_tokens: 2500,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: `Resumo do lojista:\n${brief || 'Nao informado'}\nAnalise a imagem e monte o cardapio estruturado.` },
              { type: 'image_url', image_url: { url: `data:${mime};base64,${base64}` } },
            ],
          },
        ],
      }),
    })
    if (!raw.ok) {
      const err = await raw.text()
      throw new Error(`Falha ao analisar imagem com IA: ${err}`)
    }
    const json = await raw.json()
    modelResponse = String(json?.choices?.[0]?.message?.content || '')
  } else {
    modelResponse = await chatCompletion({
      temperature: 0.1,
      maxTokens: 2500,
      tenantId: input.tenantId,
      usageFeature: 'onboarding_assisted_menu_draft',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userTextPayload },
      ],
    })
  }

  const parsed = parseJsonSafe(modelResponse)
  const sanitized = sanitizeDraft(parsed)
  return { ...sanitized, sourceType }
}
