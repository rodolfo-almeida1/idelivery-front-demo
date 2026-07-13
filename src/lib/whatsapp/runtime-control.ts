export type InboundIntent =
  | 'order'
  | 'menu'
  | 'status'
  | 'human_handoff'
  | 'greeting'
  | 'unknown'

export function classifyInboundIntent(msg: string): InboundIntent {
  const text = String(msg || '').trim()
  if (!text) return 'unknown'
  if (/\b(atendente|humano|pessoa|suporte|falar com algu[ée]m)\b/i.test(text)) return 'human_handoff'
  if (/\b(card[aá]pio|cardapio|menu|cat[aá]logo|catalogo)\b/i.test(text)) return 'menu'
  if (/\b(status|situa[cç][aã]o|andamento|pedido|entrega|chega|previs[aã]o)\b/i.test(text)) return 'status'
  if (/\b(quero|gostaria|faz|fa[cç]a|pedir|pe[cç]o|adiciona|coloca|inclui)\b/i.test(text)) return 'order'
  if (/^(oi+|ol[aá]|bom dia|boa tarde|boa noite|opa|e ai|eai)[!.,\s]*$/i.test(text)) return 'greeting'
  return 'unknown'
}

export function buildSafeFallbackMessage(input: {
  intent: InboundIntent
  tenantName: string
  menuUrl: string
  instabilityMessage: string
  /** Cliente com pedido recente (cardápio / loja) — não insistir em “primeiro cardápio” após oscilação */
  hasRecentLinkedOrder?: boolean
}): string {
  const { intent, tenantName, menuUrl, instabilityMessage, hasRecentLinkedOrder } = input
  if (hasRecentLinkedOrder) {
    if (intent === 'menu') {
      return `Tive uma oscilação rápida aqui. Segue de novo o cardápio da *${tenantName}*:\n${menuUrl}`
    }
    if (intent === 'order') {
      return (
        `${instabilityMessage}\n\n` +
        `Se você já montou pedido pelo cardápio digital, ele segue com a loja — pode mandar o número do pedido ou a dúvida que eu retomo assim que estabilizar.`
      )
    }
    return (
      `${instabilityMessage}\n\n` +
      `Se você já fez pedido pelo cardápio, ele continua com a loja; quando tudo estabilizar, posso ajudar com status por aqui de novo.`
    )
  }
  if (intent === 'menu') {
    return `Tive uma oscilação rápida aqui. Segue o cardápio da *${tenantName}*:\n${menuUrl}\n\nPara novo pedido, escolha no cardápio digital.`
  }
  if (intent === 'order') {
    return `Tive uma oscilação rápida aqui. Para não te passar nada errado, monta por este cardápio e eu continuo daqui:\n${menuUrl}`
  }
  return instabilityMessage
}

/**
 * Sequência por conversa para descartar respostas antigas.
 * Mantém somente o request mais recente ativo para cada chave de conversa.
 */
export class ConversationSequencer {
  private readonly map = new Map<string, number>()

  begin(conversationKey: string): number {
    const next = (this.map.get(conversationKey) ?? 0) + 1
    this.map.set(conversationKey, next)
    return next
  }

  isLatest(conversationKey: string, seq: number): boolean {
    return (this.map.get(conversationKey) ?? 0) === seq
  }
}
