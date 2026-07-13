/**
 * Validação de comprovante PIX via OpenAI Vision
 * Analisa imagem OU PDF enviado pelo cliente e extrai valor, data e chave para conferência
 * Suporta: JPG, PNG, WEBP (imagem) e PDF (comprovantes de alguns bancos)
 */

const OPENAI_API_KEY = process.env.OPENAI_API_KEY

export interface PixComprovanteExtraction {
  valor: number | null
  dataHora: string | null
  chaveDestino: string | null
  isValid: boolean
  rawText?: string
}

const SYSTEM_PROMPT = `Você analisa comprovantes de pagamento PIX (imagens ou documentos PDF).
Retorne APENAS um JSON válido, sem markdown, sem explicações.
Formato: {"valor": numero_em_reais_ou_null, "dataHora": "DD/MM/YYYY HH:mm" ou null, "chaveDestino": "chave pix sem espacos" ou null, "isValid": true/false}
Regras:
- valor: extraia o valor pago em reais (número). Ex: R$ 45,90 -> 45.90
- dataHora: data e hora da transação se visível
- chaveDestino: chave PIX do destinatário (CPF, CNPJ, email, celular) - apenas dígitos/letras, sem formatação
- isValid: true apenas se o conteúdo parece ser um comprovante PIX real com valor e dados legíveis
Se não conseguir extrair algum campo, use null.
Se não for um comprovante PIX ou estiver ilegível, isValid: false.`

function parseExtractionResponse(content: string): PixComprovanteExtraction {
  const jsonMatch = content.match(/\{[\s\S]*\}/)
  const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : {}
  const valor =
    typeof parsed.valor === 'number'
      ? parsed.valor
      : typeof parsed.valor === 'string'
        ? parseFloat(String(parsed.valor).replace(',', '.'))
        : null
  return {
    valor: Number.isFinite(valor) ? valor : null,
    dataHora: parsed.dataHora || null,
    chaveDestino: parsed.chaveDestino || null,
    isValid: Boolean(parsed.isValid),
    rawText: content,
  }
}

/**
 * Analisa comprovante PIX em formato PDF (texto extraído).
 * Alguns bancos enviam PDF em vez de imagem.
 */
async function analyzePixFromText(text: string): Promise<PixComprovanteExtraction> {
  if (!OPENAI_API_KEY) {
    return { valor: null, dataHora: null, chaveDestino: null, isValid: false }
  }
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        max_tokens: 500,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: `Analise o texto abaixo extraído de um comprovante PIX (documento PDF) e extraia os dados:\n\n${text.slice(0, 8000)}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) {
      const err = await response.text()
      console.error('[Vision] OpenAI error (PDF text):', err)
      return { valor: null, dataHora: null, chaveDestino: null, isValid: false }
    }
    const data = await response.json()
    const content = data.choices?.[0]?.message?.content
    if (!content) return { valor: null, dataHora: null, chaveDestino: null, isValid: false }
    return parseExtractionResponse(content)
  } catch (e) {
    console.error('[Vision] Erro ao analisar texto PDF:', e)
    return { valor: null, dataHora: null, chaveDestino: null, isValid: false }
  }
}

/**
 * Analisa uma imagem de comprovante PIX usando OpenAI Vision.
 */
async function analyzePixFromImage(imageUrl: string): Promise<PixComprovanteExtraction> {
  if (!OPENAI_API_KEY) {
    return { valor: null, dataHora: null, chaveDestino: null, isValid: false }
  }
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        max_tokens: 500,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Analise esta imagem de comprovante PIX e extraia os dados.' },
              { type: 'image_url', image_url: { url: imageUrl, detail: 'low' } },
            ],
          },
        ],
      }),
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) {
      const err = await response.text()
      console.error('[Vision] OpenAI error (image):', err)
      return { valor: null, dataHora: null, chaveDestino: null, isValid: false }
    }
    const data = await response.json()
    const content = data.choices?.[0]?.message?.content
    if (!content) return { valor: null, dataHora: null, chaveDestino: null, isValid: false }
    return parseExtractionResponse(content)
  } catch (e) {
    console.error('[Vision] Erro ao analisar imagem:', e)
    return { valor: null, dataHora: null, chaveDestino: null, isValid: false }
  }
}

/**
 * Detecta se a URL parece ser PDF (por extensão ou tipo).
 */
function isPdfUrl(url: string): boolean {
  const u = url.toLowerCase()
  return u.includes('.pdf') || u.includes('application/pdf') || u.endsWith('/pdf')
}

/**
 * Analisa comprovante PIX - aceita IMAGEM (jpg, png, webp) ou PDF.
 * Alguns bancos enviam PDF em vez de imagem; o sistema trata ambos.
 */
export async function analyzePixComprovante(
  mediaUrl: string,
  mediaType?: string
): Promise<PixComprovanteExtraction> {
  if (!OPENAI_API_KEY) {
    console.warn('[Vision] OPENAI_API_KEY não configurada')
    return { valor: null, dataHora: null, chaveDestino: null, isValid: false }
  }

  const isPdf =
    mediaType === 'document' ||
    mediaType === 'pdf' ||
    isPdfUrl(mediaUrl)

  if (isPdf) {
    try {
      const res = await fetch(mediaUrl, { signal: AbortSignal.timeout(10000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const buffer = await res.arrayBuffer()
      const bytes = new Uint8Array(buffer)
      const text = await extractTextFromPdf(bytes)
      if (text && text.trim().length > 20) {
        return analyzePixFromText(text)
      }
      // PDF sem texto extraível (ex.: imagem escaneada) - retorna inválido; cliente pode enviar screenshot
      console.warn('[Vision] PDF sem texto extraível (pode ser imagem). Sugira ao cliente enviar screenshot.')
      return { valor: null, dataHora: null, chaveDestino: null, isValid: false }
    } catch (e) {
      console.error('[Vision] Erro ao processar PDF:', e)
      return { valor: null, dataHora: null, chaveDestino: null, isValid: false }
    }
  }

  return analyzePixFromImage(mediaUrl)
}

/**
 * Extrai texto de um PDF usando pdf-parse.
 * Suporta PDFs com texto (comprovantes de bancos que geram PDF).
 */
async function extractTextFromPdf(bytes: Uint8Array): Promise<string> {
  try {
    const { PDFParse } = await import('pdf-parse')
    const parser = new PDFParse({ data: bytes })
    try {
      const result = await parser.getText()
      return result?.text || ''
    } finally {
      await parser.destroy()
    }
  } catch {
    // Fallback: extração básica de texto bruto para PDFs simples
    const str = new TextDecoder('utf-8', { fatal: false }).decode(bytes)
    const valorMatch = str.match(/R\$\s*[\d.,]+|[\d.,]+\s*reais/i)
    const cpfMatch = str.match(/\d{3}[.\s]?\d{3}[.\s]?\d{3}[-\s]?\d{2}/)
    if (valorMatch || cpfMatch) {
      return str.slice(0, 6000)
    }
    return ''
  }
}

/**
 * Normaliza chave PIX para comparação (remove espaços, pontos, traços).
 */
export function normalizePixKey(key: string | null | undefined): string {
  if (!key || typeof key !== 'string') return ''
  return key
    .replace(/\s/g, '')
    .replace(/[.\-]/g, '')
    .replace(/\//g, '')
    .toLowerCase()
}

/**
 * Verifica se o valor do comprovante é compatível com o pedido (tolerância de R$ 0.01).
 */
export function valorCompativel(
  valorComprovante: number | null,
  valorPedido: number
): boolean {
  if (valorComprovante == null) return false
  return Math.abs(valorComprovante - valorPedido) <= 0.01
}
