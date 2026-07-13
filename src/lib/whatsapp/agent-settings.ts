/**
 * Configurações do atendente virtual WhatsApp por loja.
 */

import {
  brandFromStorePhrase,
  normalizeBrandArticlePreposition,
  type BrandArticlePreposition,
} from '@/lib/menu/brand-article'

/** Nome padrão do atendente iDelivery (não usar marcas de concorrentes). */
export const DEFAULT_WHATSAPP_AGENT_NAME = 'Dani'

export type WhatsAppAgentPersonality = 'HAPPY_POLITE' | 'INFORMAL' | 'FORMAL'
export type WhatsAppEmojiUsage = 'ALWAYS' | 'OCCASIONAL' | 'NEVER'
export type WhatsAppAgentAvatar = 'chef' | 'smile' | 'headset' | 'store'

export type WhatsAppAgentSettingsFields = {
  whatsappAgentName?: string | null
  /** "na" = feminino (da loja); "no" = masculino (do estabelecimento) */
  brandArticlePreposition?: string | null
  whatsappAgentAvatar?: string | null
  whatsappAgentPersonality?: string | null
  whatsappEmojiUsage?: string | null
  whatsappObjectivePersonality?: boolean | null
  whatsappAudioResponses?: boolean | null
  whatsappMenuLinkAsButton?: boolean | null
  whatsappAdvancedPersonality?: boolean | null
  whatsappAdvancedPersonalityText?: string | null
  reviewWhatsappFollowUpEnabled?: boolean | null
}

export const WHATSAPP_AGENT_AVATARS: {
  id: WhatsAppAgentAvatar
  label: string
  emoji: string
}[] = [
  { id: 'chef', label: 'Cozinha', emoji: '👨‍🍳' },
  { id: 'smile', label: 'Simpático', emoji: '😊' },
  { id: 'headset', label: 'Atendimento', emoji: '🎧' },
  { id: 'store', label: 'Loja', emoji: '🏪' },
]

export const WHATSAPP_AGENT_PERSONALITIES: {
  id: WhatsAppAgentPersonality
  label: string
}[] = [
  { id: 'HAPPY_POLITE', label: 'Feliz e educado' },
  { id: 'INFORMAL', label: 'Informal e brincalhão' },
  { id: 'FORMAL', label: 'Formal e respeitoso' },
]

export const WHATSAPP_EMOJI_USAGE_OPTIONS: {
  id: WhatsAppEmojiUsage
  label: string
}[] = [
  { id: 'ALWAYS', label: 'Sempre usar emojis' },
  { id: 'OCCASIONAL', label: 'Usar ocasionalmente' },
  { id: 'NEVER', label: 'Nunca usar emojis' },
]

export function normalizeAgentPersonality(raw: string | null | undefined): WhatsAppAgentPersonality {
  const v = String(raw || '').toUpperCase()
  if (v === 'INFORMAL') return 'INFORMAL'
  if (v === 'FORMAL') return 'FORMAL'
  return 'HAPPY_POLITE'
}

export function normalizeEmojiUsage(raw: string | null | undefined): WhatsAppEmojiUsage {
  const v = String(raw || '').toUpperCase()
  if (v === 'ALWAYS') return 'ALWAYS'
  if (v === 'NEVER') return 'NEVER'
  return 'OCCASIONAL'
}

export function normalizeAgentAvatar(raw: string | null | undefined): WhatsAppAgentAvatar {
  const v = String(raw || '').toLowerCase()
  if (v === 'smile' || v === 'headset' || v === 'store') return v
  return 'chef'
}

export function agentDisplayName(raw: string | null | undefined, storeName: string): string {
  const n = String(raw || '').trim()
  return n.length ? n : DEFAULT_WHATSAPP_AGENT_NAME
}

function resolveBrandPrep(brandArticlePreposition?: string | null): BrandArticlePreposition {
  return normalizeBrandArticlePreposition(brandArticlePreposition)
}

/** Frase de apresentação no WhatsApp (usa o nome configurado pela loja). */
export function agentIntroductionPhrase(
  agentName: string,
  storeName: string,
  brandArticlePreposition?: string | null
): string {
  const name = agentDisplayName(agentName, storeName)
  const store = String(storeName || '').trim()
  const brandPrep = resolveBrandPrep(brandArticlePreposition)
  return store ? `Sou ${name}, ${brandFromStorePhrase(store, brandPrep)}` : `Sou ${name}`
}

/** Resposta quando o cliente pergunta quem é / se é robô. */
export function buildAgentIdentityReply(
  agentName: string,
  storeName: string,
  brandArticlePreposition?: string | null
): string {
  const name = agentDisplayName(agentName, storeName)
  const store = String(storeName || '').trim()
  const brandPrep = resolveBrandPrep(brandArticlePreposition)
  return store
    ? `Sou ${name}, ${brandFromStorePhrase(store, brandPrep)}. Estou aqui para te atender mais rápido!`
    : `Sou ${name}. Estou aqui para te atender mais rápido!`
}

/** Mensagem ao reativar o bot após atendimento humano. */
export function buildBotReactivatedMessage(
  agentName: string,
  storeName: string,
  brandArticlePreposition?: string | null
): string {
  const name = agentDisplayName(agentName, storeName)
  const store = String(storeName || '').trim()
  const brandPrep = resolveBrandPrep(brandArticlePreposition)
  return store
    ? `Voltei por aqui — ${name}, ${brandFromStorePhrase(store, brandPrep)}. Em que posso ajudar?`
    : `Voltei por aqui — ${name}. Em que posso ajudar?`
}

/** Linhas extras injetadas no system prompt da IA. */
export function buildAgentPersonalityPromptLines(
  tenant: WhatsAppAgentSettingsFields,
  storeName: string
): string[] {
  const name = agentDisplayName(tenant.whatsappAgentName, storeName)
  const personality = normalizeAgentPersonality(tenant.whatsappAgentPersonality)
  const emoji = normalizeEmojiUsage(tenant.whatsappEmojiUsage)
  const objective = Boolean(tenant.whatsappObjectivePersonality)
  const menuButton = Boolean(tenant.whatsappMenuLinkAsButton)
  const advanced = Boolean(tenant.whatsappAdvancedPersonality)
  const advancedText = String(tenant.whatsappAdvancedPersonalityText || '').trim()

  const personalityLines: Record<WhatsAppAgentPersonality, string> = {
    HAPPY_POLITE:
      'Tom feliz e educado: cordial, acolhedor, sem exageros; transmita boa vontade.',
    INFORMAL:
      'Tom informal e levemente brincalhão: próximo e descontraído, sem vulgaridade nem apelidos inadequados.',
    FORMAL:
      'Tom formal e respeitoso: tratamento educado, frases completas, sem gírias.',
  }

  const emojiLines: Record<WhatsAppEmojiUsage, string> = {
    ALWAYS: 'Use emojis com moderação em quase todas as respostas (1–2 por mensagem, no máximo).',
    OCCASIONAL: 'Use emojis só quando combinar com o tom (0–1 por mensagem, no máximo).',
    NEVER: 'Não use emojis nas respostas.',
  }

  const brandPrep = resolveBrandPrep(tenant.brandArticlePreposition)
  const intro = agentIntroductionPhrase(name, storeName, brandPrep)
  const identityReply = buildAgentIdentityReply(name, storeName, brandPrep)

  const lines = [
    '=== PERSONALIDADE DO ATENDENTE (configuração da loja) ===',
    `Seu nome para o cliente: *${name}*. Você atende pelo WhatsApp ${brandFromStorePhrase(storeName, brandPrep)}.`,
    `Apresentação obrigatória (saudação, primeira vez, se perguntarem quem é): "${intro}".`,
    `Se perguntarem se é robô/IA/bot, responda: "${identityReply}"`,
    'PROIBIDO se identificar como "assistente virtual", "assistente digital" ou termos genéricos sem citar seu nome.',
    personalityLines[personality],
    emojiLines[emoji],
    objective
      ? 'Seja objetivo: respostas curtas, uma ideia principal por mensagem, sem rodeios.'
      : 'Pode ser um pouco mais explicativo quando ajudar o cliente, mas evite textos longos.',
    menuButton
      ? 'Ao enviar o link do cardápio, coloque em linha própria com rótulo claro, ex.: "📋 Cardápio digital:" na linha anterior e o URL na linha seguinte.'
      : 'Ao enviar o link do cardápio, use formato natural: "Cardápio digital: {url}".',
  ]

  if (advanced && advancedText) {
    lines.push('Instruções adicionais da loja (obedecer sem contradizer regras de segurança acima):')
    lines.push(advancedText.slice(0, 2000))
  }

  if (tenant.reviewWhatsappFollowUpEnabled) {
    lines.push(
      'Pesquisa pós-entrega: se o cliente comentar sobre o pedido recente (sabor, entrega, embalagem, atendimento), agradeça com sinceridade, demonstre que ouviu o que disse e não peça nova avaliação se ele já deu opinião.'
    )
  }

  return lines
}

/** Formata mensagem com link do cardápio conforme preferência da loja. */
export function formatMenuLinkForWhatsApp(menuUrl: string, tenant: WhatsAppAgentSettingsFields): string {
  if (!menuUrl) return ''
  if (tenant.whatsappMenuLinkAsButton) {
    return `📋 *Cardápio digital*\n${menuUrl}`
  }
  return `Cardápio digital: ${menuUrl}`
}
