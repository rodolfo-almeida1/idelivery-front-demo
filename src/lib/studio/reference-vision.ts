import {
  normalizeStudioReferenceInputs,
  resolveStudioReferenceFilePath,
  studioFileToVisionImagePart,
} from '@/lib/studio/reference-images'

type ChatContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string; detail: 'low' } }

/** Resume imagens de referência em texto para enriquecer o prompt do gerador de imagens. */
export async function synthesizeStudioReferenceGuidance(params: {
  tenantId: string
  tenantName: string | null | undefined
  /** Quando false, não expõe nome da loja ao modelo de visão (evita vazamento no prompt final). */
  includeStoreIdentity?: boolean
  useReferenceArt: boolean
  referenceArtUrl: string | null | undefined
  referencePhotoUrls: unknown
  sceneNotes: string | null | undefined
  artText: string | null | undefined
  referencePoseFreedom?: boolean
}): Promise<string | null> {
  const urls = normalizeStudioReferenceInputs({
    tenantId: params.tenantId,
    useReferenceArt: params.useReferenceArt,
    referenceArtUrl: params.referenceArtUrl,
    referencePhotoUrls: params.referencePhotoUrls,
  })
  if (urls.length === 0) return null

  const apiKey = process.env.OPENAI_API_KEY?.trim()
  if (!apiKey) return null

  const visionModel =
    process.env.STUDIO_REFERENCE_VISION_MODEL?.trim() || 'gpt-4o-mini'

  const parts: ChatContentPart[] = []
  const baseHint =
    params.useReferenceArt && params.referenceArtUrl?.trim()
      ? 'A PRIMEIRA imagem é a "arte base": o resultado deve manter hierarquia e composição gerais dessa arte, aplicando apenas as mudanças pedidas pelo lojista (texto/copy e orientação de cena). Quando algo não estiver especificado, modernize discreto preservando foco único.'
      : 'Não há arte base obrigatória: use todas as imagens como referências de estilo/produtos/ambiência.'
  const poseHint = params.referencePoseFreedom
    ? '\nPreferência EXTRA: há pessoas/personagens nas referências quando aplicável — é permitido ajustar ângulos de corpo/rosto/expressões de forma discreta quando isso não conflitar com a orientação pedida pelo lojista.\n'
    : ''

  const includeStore = params.includeStoreIdentity !== false
  parts.push({
    type: 'text',
    text: [
      includeStore
        ? `Loja: "${params.tenantName || 'Delivery'}".`
        : 'Contexto cadastral automático DESLIGADO: não sugira nem priorize nome fantasia da loja na arte; siga apenas cena/copy abaixo e o conteúdo visual das imagens.',
      baseHint,
      poseHint,
      '',
      'Orientação de cena / layout (prioridade alta quando conflitar com aparência das refs):',
      params.sceneNotes?.trim() || '(nenhuma)',
      '',
      'Texto/copy desejado na NOVA arte (prioridade alta):',
      params.artText?.trim() ||
        (includeStore
          ? '(definir título chamativo curto + subtítulo opcional em português do Brasil)'
          : '(nenhuma copy extra — não invente nome de estabelecimento; use só o que a cena pedir explicitamente)'),
      '',
      'Tarefa: escreva em português do Brasil até 14 linhas com prefixo "- ". Cada linha deve ser técnica e objetiva para orientar UM gerador de imagens (cores, iluminação, estilo fotográfico, plano/composição, elementos a incluir/evitar). NÃO cite "DALL-E", "OpenAI" ou nomes de modelos. Se houver marca ou logotipo visível na referência, diga apenas "marcas de exemplo — não reproduza literalmente símbolos de terceiros".',
      ...(includeStore
        ? []
        : [
            'Regra extra: não oriente incluir nome fantasia, slogan institucional ou dados de cadastro na arte, a menos que já constem no texto/copy acima.',
          ]),
    ].join('\n'),
  })

  for (const u of urls) {
    const p = resolveStudioReferenceFilePath(u, params.tenantId)
    if (!p) continue
    const img = studioFileToVisionImagePart(p)
    if (img) parts.push(img)
  }

  if (parts.filter((x) => x.type === 'image_url').length === 0) return null

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: visionModel,
      messages: [
        {
          role: 'system',
          content:
            'Você é diretor de arte de performance digital para delivery. Resposta só em bullets curtos conforme solicitado.',
        },
        {
          role: 'user',
          content: parts,
        },
      ],
      max_tokens: 700,
      temperature: 0.45,
    }),
    cache: 'no-store',
  })

  if (!res.ok) {
    const t = await res.text().catch(() => '')
    console.warn('[studio reference vision]', res.status, t.slice(0, 300))
    return null
  }

  const json = (await res.json()) as {
    choices?: { message?: { content?: string } }[]
  }
  const text =
    typeof json?.choices?.[0]?.message?.content === 'string'
      ? json.choices[0].message.content.trim()
      : ''
  if (!text) return null
  return text.length > 1800 ? `${text.slice(0, 1770)}…` : text
}
