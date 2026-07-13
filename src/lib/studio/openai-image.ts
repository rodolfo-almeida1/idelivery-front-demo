import fs from 'fs'
import sharp from 'sharp'
import type { StudioTenantBrief } from '@/lib/studio/load-tenant-studio-context'

export type OpenAIImageSize =
  | '1024x1024'
  | '1024x1792'
  | '1792x1024'
  | '1024x1536'
  | '1536x1024'
export type OpenAIImageQuality = 'standard' | 'hd'

function getStudioModel(): string {
  return (process.env.STUDIO_OPENAI_IMAGE_MODEL || 'gpt-image-1').trim()
}

function isGptImage1(model: string): boolean {
  return model.startsWith('gpt-image')
}

/** Modelos GPT Image aceitam `POST /v1/images/edits` com referências visuais (JSON). */
export function studioModelSupportsImageEdits(model: string): boolean {
  return isGptImage1(model.trim())
}
export type StudioPromptRefinement = {
  /** Prompt final em inglês, pronto para enviar ao DALL-E 3. Quando presente, substitui todo o prompt construído localmente. */
  finalPromptEn: string
}
type StudioRenderGuardResult = {
  ok: boolean
  reason?: string
}

/** Mapeia proporção para o tamanho correto dependendo do modelo usado. */
export function studioAspectToOpenAISize(aspectRatio: string, model?: string): OpenAIImageSize {
  const m = model ?? getStudioModel()
  const gpt1 = isGptImage1(m)
  switch (aspectRatio) {
    case '16:9':
      return gpt1 ? '1536x1024' : '1792x1024'
    case '9:16':
    case '4:5':
      return gpt1 ? '1024x1536' : '1024x1792'
    default:
      return '1024x1024'
  }
}

function buildTenantKnowledgeBlock(brief: StudioTenantBrief, maxLen: number): string {
  const colorParts: string[] = []
  if (brief.primaryColor?.trim()) colorParts.push(`primária ~${brief.primaryColor.trim()}`)
  if (brief.secondaryColor?.trim()) colorParts.push(`secundária ~${brief.secondaryColor.trim()}`)
  if (brief.buttonColor?.trim()) colorParts.push(`destaque/botão ~${brief.buttonColor.trim()}`)

  const lines: string[] = [
    '[Contexto real do cadastro da loja — inspiração comercial; não copie marcas de terceiros.]',
    `Nome e identidade de referência: "${brief.tenantName}".`,
  ]
  if (brief.businessType?.trim()) {
    lines.push(`Segmento cadastrado: ${brief.businessType.trim().replace(/,/g, ' ')}.`)
  }

  const bpName = brief.brandProfileName?.trim()
  const bpDesc = brief.brandProfileDescription?.trim()
  const bpVisual = brief.brandProfileVisualNotes?.trim()
  if (bpName || bpDesc || bpVisual) {
    lines.push(
      '[Perfil de marca do Studio — refinamento sobre o cadastro da loja; não substitui produtos/promoções reais.]'
    )
    if (bpName) lines.push(`Nome do preset: "${bpName}".`)
    if (bpDesc) lines.push(`Briefing do preset: ${bpDesc}`)
    if (bpVisual) lines.push(`Direção visual / tom: ${bpVisual}`)
    lines.push(
      'Priorize coerência entre este preset e a identidade base da loja; a paleta listada abaixo já incorpora overrides do preset quando o lojista definiu.'
    )
  }

  if (colorParts.length) {
    lines.push(
      `Paleta aproximada informada pelo lojista (harmonia de cor, não precisão exata): ${colorParts.join('; ')}.`
    )
  }
  if (brief.hasLogoRegistered) {
    lines.push(
      'A loja possui logotipo cadastrado no sistema; na arte priorize composição que conviva com logo aplicada depois (área limpa e contraste). Não invente símbolos de marcas famosas de terceiros.'
    )
  }
  if (brief.productLines.length) {
    lines.push('Produtos ativos (exemplos do cardápio — use como sugestão do que a loja realmente vende):')
    brief.productLines.forEach((l) => lines.push(l))
  }
  if (brief.promotionLines.length) {
    lines.push('Promoções com período válido AGORA no sistema (destaque quando fizer sentido):')
    brief.promotionLines.forEach((l) => lines.push(l))
  }
  if (brief.campaignLines.length) {
    lines.push('Campanhas/disparos de marketing em configuração ou em andamento (tom e mensagens):')
    brief.campaignLines.forEach((l) => lines.push(l))
  }

  let text = lines.join('\n').trim()
  if (text.length > maxLen) {
    text = `${text.slice(0, Math.max(0, maxLen - 40)).trim()}… [contexto truncado]`
  }
  return text
}

export type StudioReferenceProductInput = {
  name: string
  description: string | null
  /** Preço exibido ("por"). Só quando o lojista inclui preços na referência. */
  priceBrlFormatted?: string | null
  /** Preço "de" (comparePrice), só quando maior que o preço por — como no cardápio. */
  comparePriceBrlFormatted?: string | null
}

function stripHtmlish(s: string): string {
  return s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Bloco de prompt com produtos escolhidos manualmente (nome + descrição do cardápio). */
export function buildStudioProductReferenceBlock(
  items: StudioReferenceProductInput[],
  maxLen = 2200
): string {
  if (!items.length) return ''
  const hasAnyPrice = items.some(
    (p) => p.priceBrlFormatted?.trim() || p.comparePriceBrlFormatted?.trim()
  )
  const lines: string[] = [
    '[Produtos do cardápio escolhidos pelo lojista — referência explícita]',
    hasAnyPrice
      ? 'Use como base principal de assunto, ingredientes e mensagem quando fizer sentido com [Cena] e [Copy na arte]; não substitua por outro produto não listado aqui. Quando houver preço de cardápio listado abaixo, trate como referência — se [Copy na arte] trouxer outro valor, prevalece o texto da arte.'
      : 'Use como base principal de assunto, ingredientes e mensagem quando fizer sentido com [Cena] e [Copy na arte]; não substitua por outro produto não listado aqui.',
  ]
  let n = 0
  for (let i = 0; i < items.length; i++) {
    const p = items[i]
    const name = stripHtmlish(String(p.name || '').trim()).slice(0, 160)
    if (!name) continue
    n += 1
    lines.push(`${n}) Nome: "${name}".`)
    const rawDesc = p.description != null ? stripHtmlish(String(p.description).trim()) : ''
    if (rawDesc) {
      lines.push(`   Descrição cadastrada no cardápio: ${rawDesc.slice(0, 520)}`)
    }
    const px = p.priceBrlFormatted?.trim()
    if (px) {
      lines.push(`   Preço atual no cardápio (BRL, referência): ${px}`)
    }
  }
  if (n === 0) return ''
  let text = lines.join('\n').trim()
  if (text.length > maxLen) {
    text = `${text.slice(0, Math.max(0, maxLen - 40)).trim()}… [lista truncada]`
  }
  return text
}

/** Lista compacta (pt-BR) para o refinador de prompt em inglês. */
export function buildStudioProductDigestForRefine(
  items: StudioReferenceProductInput[],
  maxLen = 2000
): string | null {
  if (!items.length) return null
  const lines: string[] = []
  for (const p of items) {
    const name = stripHtmlish(String(p.name || '').trim()).slice(0, 120)
    if (!name) continue
    const rawDesc = p.description != null ? stripHtmlish(String(p.description).trim()) : ''
    const de = p.comparePriceBrlFormatted?.trim()
    const por = p.priceBrlFormatted?.trim()
    const priceBit =
      de && por ? `preço cardápio de ${de} por ${por}` : por ? `preço cardápio ${por}` : ''
    const tail = [rawDesc ? rawDesc.slice(0, 420) : '', priceBit].filter(Boolean).join(' — ')
    lines.push(tail ? `- ${name}: ${tail}` : `- ${name}`)
  }
  const out = lines.join('\n').trim()
  if (!out) return null
  return out.length > maxLen ? `${out.slice(0, maxLen - 20).trim()}…` : out
}

export function buildStudioImagePrompt(params: {
  tenantName: string | null | undefined
  businessType: string | null | undefined
  styleMode: string
  sceneNotes: string | null | undefined
  artText: string | null | undefined
  addLogo: boolean
  trafficMargin: boolean
  /** Quando false, não pedir nem sugerir nome da loja/dados de cadastro na arte (só [Copy na arte]). */
  useTenantContext?: boolean
  /** Resumo inteligente: produtos, cores, promoções, campanhas (carregado no servidor). */
  tenantBrief?: StudioTenantBrief | null
  /** Resumo textual derivado das imagens de referência (visão multimodal no servidor). */
  referenceGuidance?: string | null
  /** Refinamento inteligente do pedido em linguagem de direção criativa. */
  promptRefinement?: StudioPromptRefinement | null
  /** Produtos do cardápio escolhidos pelo lojista (nome + descrição). */
  referenceProducts?: StudioReferenceProductInput[] | null
}): string {
  const useTenantContext = params.useTenantContext !== false

  const tenantBlock =
    params.tenantBrief && params.tenantBrief.tenantName
      ? buildTenantKnowledgeBlock(params.tenantBrief, 2300).trimEnd()
      : ''

  const productBlock = buildStudioProductReferenceBlock(params.referenceProducts ?? [])

  const brandHints: string[] = []
  if (useTenantContext) {
    brandHints.push(
      `Crie uma arte forte para divulgação diária desta marca: "${params.tenantBrief?.tenantName || params.tenantName || 'Delivery'}".`
    )
  } else {
    brandHints.push(
      'Crie uma arte comercial premium para redes sociais em estilo genérico (sem nome fantasia ou identidade de estabelecimento não solicitados).'
    )
    brandHints.push(
      'Não inclua na imagem nome da loja, slogan do cadastro, endereço, telefone ou redes sociais — apenas o texto explícito da seção [Copy na arte] e números/preços que o lojista pediu.'
    )
  }
  brandHints.push('Qualidade fotográfica e layout de anúncio premium para redes sociais.')
  brandHints.push('Sem texto ilegível, sem marca dágua estranha, sem elementos ofensivos.')
  if (params.businessType?.trim() && !params.tenantBrief?.businessType) {
    brandHints.push(`Tipo de estabelecimento: ${params.businessType.trim().replace(/,/g, ' ')}`)
  }

  const rg = params.referenceGuidance?.trim()
  const referenceBlock =
    rg && rg.length > 0
      ? `[Referências enviadas pelo lojista — interpretação visual]\n${rg.slice(0, 2000)}\n`.trimEnd()
      : ''

  let stylePhrase = ''
  if (params.styleMode === 'BRAND')
    stylePhrase = 'Visual alinhado à identidade forte da loja, cor e contraste comerciais coerentes com o cadastro.'
  else if (params.styleMode === 'TEMPLATE')
    stylePhrase = 'Layout estruturado estilo arte de rede social premium (áreas bem definidas).'
  else stylePhrase = 'Estilo contemporâneo, limpo e apetitoso; adequado ao dia a dia de delivery/cardápio.'

  const businessLower = String(params.tenantBrief?.businessType || params.businessType || '').toLowerCase()
  const isFoodBusiness =
    /(food|comida|delivery|restaurante|pizzaria|hamburg|lanche|açai|sushi|pastel|massa|café)/i.test(
      businessLower
    )

  let extra = ''
  if (params.addLogo)
    extra +=
      'Deixe espaço limpo no canto inferior direito (evite desenhar símbolo fictício de marca nessa região — a logo REAL da loja será aplicada sobre a imagem gerada em pós-processamento). '
  if (params.trafficMargin)
    extra +=
      'Rodapé com bastante área neutra inferior (margem grande) pensada para anúncios com CTAs sobrepostos. '

  /** Refinamento em inglês NÃO pode descartar contexto de loja/cardápio nem referências — o modelo de imagem só vê este texto. */
  const refinementEn = params.promptRefinement?.finalPromptEn?.trim()
  if (refinementEn) {
    const visualEn = refinementEn.slice(0, 2800)
    const chunks: string[] = []
    if (tenantBlock) {
      chunks.push(tenantBlock)
    } else if (useTenantContext && params.tenantName?.trim()) {
      chunks.push(
        `[Marca] "${params.tenantName.trim()}". Não reproduza logotipos de terceiros não solicitados.`
      )
    } else if (!useTenantContext) {
      chunks.push(
        '[Identidade — modo restrito] O lojista desativou "usar dados da loja e cardápio". Não coloque nome fantasia, dados do cadastro nem copy não pedida; use somente o texto em português já indicado no briefing e preços explícitos.'
      )
    }
    if (productBlock) {
      if (chunks.length) chunks.push('')
      chunks.push(productBlock)
    }
    if (referenceBlock) {
      if (chunks.length) chunks.push('')
      chunks.push(referenceBlock)
    }
    const renderNotes = [stylePhrase, extra.trim()].filter(Boolean).join(' ')
    if (renderNotes) {
      if (chunks.length) chunks.push('')
      chunks.push('[Notas de renderização]', renderNotes)
    }
    if (isFoodBusiness) {
      if (chunks.length) chunks.push('')
      chunks.push(
        '[Food delivery]',
        'Fotografia gastronômica comercial e apetitosa; produto principal nítido em primeiro plano quando o pedido for de item de cardápio.'
      )
    }
    chunks.push(
      '',
      '[Brief visual — English; preserve exatamente preços e textos em português indicados nos blocos acima]',
      visualEn
    )
    return chunks.join('\n').slice(0, 4600)
  }

  const sceneRaw = params.sceneNotes?.trim() ? String(params.sceneNotes).trim().slice(0, 2400) : ''
  const artRaw = params.artText?.trim() ? String(params.artText).trim().slice(0, 2400) : ''
  const scene = sceneRaw
  const art = artRaw

  const sections: string[] = []
  if (tenantBlock) {
    sections.push(tenantBlock)
  } else if (useTenantContext) {
    sections.push(
      `Referência da marca para a composição: "${params.tenantName || 'Delivery local'}". Não reproduza logotipos de terceiros.`
    )
  } else {
    sections.push(
      'Modo sem dados automáticos da loja: trate como arte genérica de divulgação. Não escreva nome fantasia, slogan do cadastro nem identificação de estabelecimento — apenas o que constar em [Copy na arte] e na [Cena]. Não reproduza logotipos de terceiros.'
    )
  }
  if (referenceBlock) {
    sections.push('')
    sections.push(referenceBlock)
  }
  if (productBlock) {
    sections.push('')
    sections.push(productBlock)
  }
  sections.push(
    '[Prioridade de instruções]',
    '1) Pedido textual do lojista ([Cena] e [Copy na arte]); 2) Produtos do cardápio explicitamente escolhidos (quando houver); 3) Direções de referência visual; 4) Estilo/embelezamento.',
    'Se houver conflito, NUNCA troque o tema principal pedido pelo lojista.'
  )
  sections.push(
    '[Estilo]',
    `${stylePhrase} ${extra}`.trim(),
    '',
    '[Cena]',
    scene || '(Sugira ambiente brasileiro de food delivery alinhado ao segmento cadastrado, apetitoso.)',
    '',
    '[Copy na arte]',
    art || '(Headline atrativa curtíssima e subtítulo opcional quando couber ao layout.)',
    '',
    '[Critérios obrigatórios de aderência]',
    'A imagem final deve representar exatamente o assunto central pedido pelo lojista, sem trocar por outro tema.',
    'Se o pedido mencionar produto específico, esse produto deve ser o elemento principal em primeiro plano.',
    'Evite pôster abstrato/genérico quando o pedido for de produto/cena objetiva.',
    'Não adicionar objetos, mascotes, marcas ou conceitos não solicitados que mudem a intenção do pedido.',
    '',
    '[Direções finais]',
    brandHints.join(' '),
    '',
    '[Texto e idioma - regra rígida]',
    'Se houver preço, moeda, números ou oferta no pedido, preserve exatamente os valores e a moeda em BRL (R$).',
    'Use somente português do Brasil no lettering principal, sem palavras em outros idiomas.',
    'Acentuação (ã, õ, ç, á, é, í, ó, ú etc.) deve aparecer correta e integrada ao contorno da letra — sem “quadradinho”, til solto ou glifo quebrado.',
    'Se usar caligrafia/cursiva decorativa, reserve-a para trechos sem diacríticos; para palavras acentuadas prefira tipografia moderna limpa (sans ou semi-serif) com suporte total a latim estendido.',
    'Evite texto decorativo pseudo-legível; prefira poucas palavras grandes e claras.',
    'Quando possível, priorize layout com área de texto limpa; não precisa desenhar todo o texto final na imagem.',
    '',
    '[Idioma] Lettering legível em português do Brasil.',
    '[Foco] Uma mensagem principal, hierarquia clara.'
  )
  if (isFoodBusiness) {
    sections.push(
      '[Regras extras para food delivery]',
      'Fotografia gastronômica realista/comercial, comida com aparência natural e apetitosa.',
      'Produto principal claramente identificável (ingredientes e textura coerentes), evitando arte conceitual desconectada do prato.'
    )
  }

  return sections.join('\n')
}

export async function refineStudioPromptIntent(params: {
  sceneNotes: string | null | undefined
  artText: string | null | undefined
  styleMode: string
  businessType?: string | null | undefined
  useTenantContext?: boolean
  /** Resumo dos produtos escolhidos (pt-BR) para o refinador alinhar o inglês. */
  referenceProductDigest?: string | null
}): Promise<StudioPromptRefinement | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim()
  if (!apiKey) return null

  const scene = String(params.sceneNotes || '').trim()
  const copy = String(params.artText || '').trim()
  const digest = String(params.referenceProductDigest || '').trim()
  if (!scene && !copy && !digest) return null

  const model = process.env.STUDIO_PROMPT_REWRITE_MODEL?.trim() || 'gpt-4o-mini'

  const systemPrompt = [
    'You are an expert image prompt engineer for commercial food & product advertisements.',
    'Your job: convert the user\'s request (written in Portuguese) into a single, clear, vivid English prompt for DALL-E 3.',
    '',
    'CRITICAL RULES:',
    '- Output ONLY valid JSON: { "finalPromptEn": "..." }',
    '- The prompt must be in English, 100-220 words, hyper-visual and specific.',
    '- Describe the product with extreme visual precision (shape, texture, color, filling, plating). NEVER use a vague name alone.',
    '- Do NOT replace the requested product with another product.',
    '- If a title/text is requested, embed it as: large elegant hand-lettered typography reading "[TITLE]" placed prominently.',
    '- For Portuguese text containing diacritics (ã, õ, ç, á, é, í, ó, ú), prefer clean modern sans-serif or semi-serif for those exact words so glyphs render correctly; use ornate script only for unaccented words or numbers.',
    '- Style: ultra-realistic professional commercial food photography. Photorealistic, NOT illustrated or AI-looking.',
    '- Lighting: natural warm light or soft studio light, shallow depth of field, bokeh background.',
    '- Quality: hyper-detailed, sharp focus on subject, magazine/editorial quality, appetizing and vivid.',
    '- Vertical 9:16 format by default unless specified. No watermarks, no fake logos.',
    ...(params.useTenantContext === false
      ? [
          '',
          'STORE / MENU CONTEXT OFF (user disabled "use store data"):',
          '- Do NOT invent specific dishes, combo names, or prices that are not explicitly written in the Portuguese scene/title fields above.',
          '- Do NOT place any store name, trade name, or fictional restaurant branding in the image unless those exact words appear in the Portuguese "Text/title" field.',
          '- If the request is vague, prefer a generic premium food-hero composition without naming products the user did not mention.',
          ...(params.referenceProductDigest?.trim()
            ? [
                '',
                'EXCEPTION — USER-PICKED CATALOG ITEMS (always authoritative):',
                '- The user message may include "Selected catalog items" in Portuguese. You MUST align the hero subject and food visuals with those exact dishes/products.',
                '- Translate those dish names into precise visual descriptions (ingredients, plating, textures).',
              ]
            : []),
        ]
      : [
          '',
          'STORE / MENU CONTEXT ON:',
          '- The final image prompt will be merged with a real catalog/promotions block in Portuguese; keep your English scene aligned with the user\'s explicit product names and do not contradict stated prices.',
          ...(params.referenceProductDigest?.trim()
            ? [
                '- If "Selected catalog items" appears in the user message, those explicit picks override generic catalog suggestions for the hero subject.',
              ]
            : []),
        ]),
    '',
    'BRAZILIAN FOOD GLOSSARY (use these exact visual descriptions):',
    '- tapioca / tapioca recheada = a flat round white crepe made from cassava (tapioca) flour, cooked on a griddle, folded in half, filled with melted cheese, meat or sweet fillings. NOT tapioca pearls. NOT bubble tea. A flat folded white crepe.',
    '- açaí = deep purple thick smoothie bowl topped with granola and banana slices.',
    '- coxinha = golden fried teardrop-shaped croquette filled with shredded chicken.',
    '- pão de queijo = small round golden cheese bread roll.',
    '- brigadeiro = round chocolate truffle coated in chocolate sprinkles.',
    '- pastel = thin golden crispy fried pastry pocket, flat and rectangular.',
    '- espetinho = grilled meat skewer.',
    '- acarajé = deep-fried black-eyed pea fritter split open with fillings.',
    '- churros = long fried dough sticks dusted with cinnamon sugar.',
    '- pizza = pizza (same as international).',
    '- hamburguer/burger = gourmet burger.',
  ].join('\n')

  const userMsg = [
    `Scene description (in Portuguese, translate faithfully): ${scene || '(none)'}`,
    `Text/title to render on the image: ${copy || '(none - no text needed)'}`,
    `Business type: ${params.businessType || 'food delivery'}`,
    params.referenceProductDigest?.trim()
      ? `Selected catalog items (Portuguese; merchant explicitly chose these — use for hero subject and food visuals):\n${params.referenceProductDigest.trim().slice(0, 2400)}`
      : '',
  ]
    .filter((x) => x.length > 0)
    .join('\n')

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMsg },
      ],
      max_tokens: 350,
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
  })

  if (!res.ok) return null
  const json = (await res.json()) as { choices?: { message?: { content?: string } }[] }
  const raw = json?.choices?.[0]?.message?.content
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as { finalPromptEn?: unknown }
    const finalPromptEn =
      typeof parsed.finalPromptEn === 'string' ? parsed.finalPromptEn.trim().slice(0, 3000) : ''
    if (!finalPromptEn) return null
    return { finalPromptEn }
  } catch {
    return null
  }
}

function appendCorrectionToPrompt(basePrompt: string, reason: string): string {
  const correctionBlock = [
    '',
    '[Correção obrigatória de nova tentativa]',
    `A tentativa anterior falhou em aderência: ${reason}.`,
    'Nesta nova geração, corrija estritamente esse ponto sem trocar o assunto principal solicitado.',
    'Priorize produto realista e texto principal legível em português do Brasil.',
  ].join('\n')
  return `${basePrompt}${correctionBlock}`.slice(0, 7000)
}

function bufferToDataUrlPng(buf: Buffer): string {
  return `data:image/png;base64,${buf.toString('base64')}`
}

async function validateRenderedImageAgainstPrompt(params: {
  imageBuffer: Buffer
  sceneNotes?: string | null
  artText?: string | null
}): Promise<StudioRenderGuardResult> {
  const apiKey = process.env.OPENAI_API_KEY?.trim()
  if (!apiKey) return { ok: true }

  const model = process.env.STUDIO_RENDER_GUARD_MODEL?.trim() || 'gpt-4o-mini'
  const imageDataUrl = bufferToDataUrlPng(params.imageBuffer)
  const userBrief = [
    'Avalie se a imagem atende o pedido do lojista. Responda APENAS JSON válido.',
    '',
    `Cena pedida: ${params.sceneNotes?.trim() || '(não informado)'}`,
    `Texto da arte pedido: ${params.artText?.trim() || '(não informado)'}`,
    '',
    'Formato de resposta obrigatório:',
    '{"ok":true|false,"reason":"motivo curto em pt-BR"}',
    '',
    'Marque ok=false se qualquer um ocorrer:',
    '- tema central diferente do solicitado',
    '- produto principal não corresponde ao pedido',
    '- texto principal ilegível, em idioma errado, ou com valores de preço diferentes do pedido',
  ].join('\n')

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'Você é um validador de aderência de criativos comerciais. Seja rígido e objetivo.',
        },
        {
          role: 'user',
          content: [
            { type: 'text', text: userBrief },
            {
              type: 'image_url',
              image_url: {
                url: imageDataUrl,
                detail: 'low',
              },
            },
          ],
        },
      ],
      max_tokens: 180,
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
  })

  if (!res.ok) {
    const err = await res.text().catch(() => '')
    console.warn('[studio render guard]', res.status, err.slice(0, 220))
    return { ok: true }
  }

  const json = (await res.json()) as {
    choices?: { message?: { content?: string } }[]
  }
  const raw = json?.choices?.[0]?.message?.content
  if (!raw || typeof raw !== 'string') return { ok: true }

  try {
    const parsed = JSON.parse(raw) as { ok?: boolean; reason?: unknown }
    return {
      ok: Boolean(parsed.ok),
      reason:
        typeof parsed.reason === 'string' && parsed.reason.trim()
          ? parsed.reason.trim().slice(0, 280)
          : undefined,
    }
  } catch {
    return { ok: true }
  }
}

const STUDIO_EDIT_MAX_IMAGES = 16
const STUDIO_EDIT_MAX_EDGE = 1536

/** Buffers JPEG (redimensionados) para `POST /v1/images/edits` em multipart. */
async function buildStudioEditImagePartBuffers(absPaths: string[]): Promise<Buffer[]> {
  const parts: Buffer[] = []
  for (const abs of absPaths.slice(0, STUDIO_EDIT_MAX_IMAGES)) {
    if (!abs || !fs.existsSync(abs)) continue
    const st = fs.statSync(abs)
    if (!st.isFile() || st.size > 12 * 1024 * 1024) continue

    let buf = await sharp(abs)
      .rotate()
      .resize({
        width: STUDIO_EDIT_MAX_EDGE,
        height: STUDIO_EDIT_MAX_EDGE,
        fit: 'inside',
        withoutEnlargement: false,
      })
      .jpeg({ quality: 85, mozjpeg: true })
      .toBuffer()

    if (buf.length > 3_200_000) {
      buf = await sharp(buf).jpeg({ quality: 72, mozjpeg: true }).toBuffer()
    }
    parts.push(buf)
  }
  if (parts.length === 0) {
    throw new Error('Nenhuma imagem de referência válida para o modo edição.')
  }
  return parts
}

/**
 * Gera imagem via `POST /v1/images/edits` com **multipart** (`image[]`), formato suportado e estável
 * (JSON com data URLs grandes costuma falhar na API).
 * Só para modelos `gpt-image-*` (ver `studioModelSupportsImageEdits`).
 */
export async function generateStudioImageBufferFromEdit(params: {
  prompt: string
  size: OpenAIImageSize
  /** Caminhos absolutos dos ficheiros de referência (uploads studio). */
  referenceAbsPaths: string[]
  model?: string
  inputFidelity?: 'low' | 'high'
}): Promise<Buffer> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) throw new Error('OPENAI_API_KEY não configurada')

  const model = (params.model || getStudioModel()).trim()
  if (!isGptImage1(model)) {
    throw new Error('Edição por imagem requer modelo gpt-image-* (ex.: gpt-image-1).')
  }

  const buffers = await buildStudioEditImagePartBuffers(params.referenceAbsPaths)
  const q = (process.env.STUDIO_OPENAI_IMAGE_QUALITY || 'medium').trim()
  const quality = ['low', 'medium', 'high'].includes(q) ? q : 'medium'
  const fidelity = params.inputFidelity ?? (buffers.length > 2 ? 'low' : 'high')

  async function doRequest(includeInputFidelity: boolean): Promise<Response> {
    const form = new FormData()
    form.append('model', model)
    form.append('prompt', params.prompt.slice(0, 32000))
    form.append('n', '1')
    form.append('size', params.size)
    form.append('quality', quality)
    form.append('output_format', 'png')
    if (includeInputFidelity) {
      form.append('input_fidelity', fidelity)
    }
    buffers.forEach((buf, i) => {
      const blob = new Blob([new Uint8Array(buf)], { type: 'image/jpeg' })
      form.append('image[]', blob, `studio-ref-${i}.jpg`)
    })
    return fetch('https://api.openai.com/v1/images/edits', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: form,
    })
  }

  let res = await doRequest(true)
  if (!res.ok) {
    let errText = await res.text().catch(() => '')
    const retryWithoutFidelity =
      res.status === 400 && /input_fidelity|unknown parameter|unknown field/i.test(errText)
    if (retryWithoutFidelity) {
      res = await doRequest(false)
    }
    if (!res.ok) {
      errText = (await res.text().catch(() => '')) || errText
      let msg = `OpenAI edits (${res.status})`
      try {
        const j = JSON.parse(errText) as { error?: { message?: string } }
        msg = j?.error?.message ? `${msg}: ${j.error.message}` : `${msg}: ${errText.slice(0, 500)}`
      } catch {
        msg = `${msg}: ${errText.slice(0, 500)}`
      }
      throw new Error(msg)
    }
  }

  const data = (await res.json()) as {
    data?: { url?: string; b64_json?: string }[]
  }
  const entry = data?.data?.[0]
  if (entry?.b64_json) {
    return Buffer.from(entry.b64_json, 'base64')
  }
  if (entry?.url) {
    const pic = await fetch(entry.url)
    if (!pic.ok) throw new Error('OpenAI edits: falha ao baixar URL da imagem')
    return Buffer.from(await pic.arrayBuffer())
  }
  throw new Error('Resposta sem imagem (b64_json nem url) da OpenAI (edits)')
}

/** Gera PNG via OpenAI Images API. Suporta gpt-image-1 (base64) e dall-e-3 (url). */
export async function generateStudioImageBuffer(params: { prompt: string; size: OpenAIImageSize }): Promise<Buffer> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) throw new Error('OPENAI_API_KEY não configurada')

  const model = getStudioModel()
  const gpt1 = isGptImage1(model)

  // gpt-image-1: quality = low | medium | high
  // dall-e-3:    quality = standard | hd
  const bodyBase: Record<string, unknown> = {
    model,
    prompt: params.prompt,
    n: 1,
    size: params.size,
  }

  if (gpt1) {
    const q = (process.env.STUDIO_OPENAI_IMAGE_QUALITY || 'medium').trim()
    bodyBase.quality = ['low', 'medium', 'high'].includes(q) ? q : 'medium'
    // gpt-image-1 retorna b64_json por padrão — não precisa de response_format
  } else {
    const rawQ = (process.env.STUDIO_OPENAI_IMAGE_QUALITY || 'standard').trim()
    bodyBase.quality = rawQ === 'hd' ? 'hd' : 'standard'
    bodyBase.response_format = 'url'
  }

  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(bodyBase),
  })

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    let msg = `OpenAI (${res.status})`
    try {
      const j = JSON.parse(errText) as { error?: { message?: string } }
      msg = j?.error?.message ? `${msg}: ${j.error.message}` : `${msg}: ${errText.slice(0, 500)}`
    } catch {
      msg = `${msg}: ${errText.slice(0, 500)}`
    }
    throw new Error(msg)
  }

  const data = (await res.json()) as {
    data?: { url?: string; b64_json?: string }[]
  }

  if (gpt1) {
    const b64 = data?.data?.[0]?.b64_json
    if (!b64) throw new Error('Resposta sem imagem (b64_json) da OpenAI')
    return Buffer.from(b64, 'base64')
  } else {
    const imageUrl = data?.data?.[0]?.url
    if (!imageUrl) throw new Error('Resposta sem URL de imagem da OpenAI')
    const pic = await fetch(imageUrl)
    if (!pic.ok) throw new Error('Falha ao baixar imagem gerada')
    return Buffer.from(await pic.arrayBuffer())
  }
}

export async function generateStudioImageBufferWithGuard(params: {
  prompt: string
  size: OpenAIImageSize
  sceneNotes?: string | null
  artText?: string | null
  enableGuard?: boolean
  allowRetry?: boolean
  /**
   * Caminhos absolutos dos ficheiros de referência (uploads studio do tenant).
   * Quando preenchido e o modelo for `gpt-image-*`, usa `/v1/images/edits` em vez de `generations`.
   */
  editReferenceAbsPaths?: string[] | null
  /** `high` preserva melhor a arte base; `low` quando há várias fotos de estilo. */
  editInputFidelity?: 'low' | 'high'
}): Promise<{
  buffer: Buffer
  attempts: number
  validation: StudioRenderGuardResult
  /** Imagem final gerada via `/v1/images/edits` (referências visuais), não só `generations`. */
  pipelineUsed: 'edits' | 'generations'
}> {
  const studioModel = getStudioModel()
  const editPaths = (params.editReferenceAbsPaths || []).filter(Boolean)
  const useEdits = editPaths.length > 0 && isGptImage1(studioModel)

  async function runOnce(prompt: string): Promise<{ buffer: Buffer; fromEdits: boolean }> {
    if (useEdits) {
      try {
        const buffer = await generateStudioImageBufferFromEdit({
          prompt,
          size: params.size,
          referenceAbsPaths: editPaths,
          model: studioModel,
          inputFidelity:
            params.editInputFidelity ?? (editPaths.length > 2 ? 'low' : 'high'),
        })
        return { buffer, fromEdits: true }
      } catch (e) {
        console.warn('[studio] edits falhou, usando generations:', e)
      }
    }
    const buffer = await generateStudioImageBuffer({ prompt, size: params.size })
    return { buffer, fromEdits: false }
  }

  const firstRun = await runOnce(params.prompt)
  const first = firstRun.buffer
  if (!params.enableGuard) {
    return {
      buffer: first,
      attempts: 1,
      validation: { ok: true },
      pipelineUsed: firstRun.fromEdits ? 'edits' : 'generations',
    }
  }
  const firstValidation = await validateRenderedImageAgainstPrompt({
    imageBuffer: first,
    sceneNotes: params.sceneNotes,
    artText: params.artText,
  })
  if (firstValidation.ok) {
    return {
      buffer: first,
      attempts: 1,
      validation: firstValidation,
      pipelineUsed: firstRun.fromEdits ? 'edits' : 'generations',
    }
  }
  if (!params.allowRetry) {
    return {
      buffer: first,
      attempts: 1,
      validation: firstValidation,
      pipelineUsed: firstRun.fromEdits ? 'edits' : 'generations',
    }
  }

  const retryPrompt = appendCorrectionToPrompt(
    params.prompt,
    firstValidation.reason || 'resultado não aderiu ao pedido'
  )
  const secondRun = await runOnce(retryPrompt)
  const second = secondRun.buffer
  const secondValidation = await validateRenderedImageAgainstPrompt({
    imageBuffer: second,
    sceneNotes: params.sceneNotes,
    artText: params.artText,
  })

  const useSecond = secondValidation.ok
  return {
    buffer: useSecond ? second : first,
    attempts: 2,
    validation: useSecond ? secondValidation : firstValidation,
    pipelineUsed: useSecond
      ? secondRun.fromEdits
        ? 'edits'
        : 'generations'
      : firstRun.fromEdits
        ? 'edits'
        : 'generations',
  }
}
