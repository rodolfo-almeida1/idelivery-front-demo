import { normalizeInboundText } from '@/lib/marketing/sales-agent-policy'

export function leadFirstName(raw: string): string {
  const token = normalizeInboundText(raw).split(/\s+/)[0]
  if (!token) return 'Lojista'
  return token.charAt(0).toUpperCase() + token.slice(1).toLowerCase()
}

/** Lead já foi chamado pelo primeiro nome numa mensagem anterior do agente. */
export function stripRepeatedLeadName(text: string, firstName: string): string {
  if (!firstName || firstName === 'Lojista') return text
  const escaped = firstName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  let out = text
  out = out.replace(
    new RegExp(
      `^((?:bom dia|boa tarde|boa noite|oi|olá|ola|ótimo|perfeito|entendi|claro|certo|boa pergunta)[,!]?\\s*)${escaped}[,!]?\\s*`,
      'gi'
    ),
    '$1'
  )
  out = out.replace(new RegExp(`,\\s*${escaped}(?=[,!\\s.])`, 'gi'), '')
  out = out.replace(new RegExp(`\\b${escaped}\\b[,!]?\\s*(?=[😊🙂👋]|\\n)`, 'gi'), '')
  return out.replace(/\n{3,}/g, '\n\n').trim()
}

export function clampWhatsAppSalesReply(text: string, max = 520): string {
  const t = String(text || '').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max)
  const lastNl = cut.lastIndexOf('\n')
  if (lastNl > max * 0.5) return `${cut.slice(0, lastNl).trim()}…`
  return `${cut.trim()}…`
}

export function polishSalesOutboundText(
  text: string,
  leadName: string,
  nameAlreadyUsedInSession: boolean
): string {
  const first = leadFirstName(leadName)
  let out = clampWhatsAppSalesReply(text)
  if (nameAlreadyUsedInSession) out = stripRepeatedLeadName(out, first)
  return out
}

/** Lead acha que a iDelivery é motoboy / empresa de entrega. */
export function looksLikeLogisticsMisconception(message: string): boolean {
  const text = normalizeInboundText(message).toLowerCase()
  if (text.length < 12) return false
  return (
    /\b(prestar servi[çc]o|empresa (de |para )?entrega|servi[çc]o(s)? nas entregas|motoboy|motoboys|entregador(es)? (da |da sua )?empresa)\b/i.test(
      text
    ) ||
    /\b(achei|pensei|imaginava|entendi errado|confundi).{0,50}(entrega|delivery|motoboy|log[ií]stica)\b/i.test(text) ||
    /\b(empresa para|s[oó] presta|s[oó] faz entrega|prestar servi[çc]os nas entregas)\b/i.test(text)
  )
}

/** Pergunta sobre custo por km / taxa de entrega da operação logística. */
export function looksLikeDeliveryPerKmQuestion(message: string): boolean {
  const text = normalizeInboundText(message).toLowerCase()
  return (
    /\b(quilometragem|quil[oô]metro|por km|cada km|valor (da |de )?entrega|taxa (da |de )?entrega|custo (da |de )?entrega)\b/i.test(
      text
    ) && !/\b(mensalidade|assinatura|plano mensal|7 dias|teste gr[aá]tis|software|sistema)\b/i.test(text)
  )
}

export function looksLikePreLaunchOrNewBusiness(message: string): boolean {
  const text = normalizeInboundText(message)
  return /\b(vou iniciar|vai abrir|ainda n[aã]o (abri|comecei|operei)|pretendo (abrir|inaugurar)|começando agora|ainda estou montando|distribuidora de bebidas|adega)\b/i.test(
    text
  )
}

/** "Ok" no início mas o resto é correção / esclarecimento — não é consentimento. */
export function looksLikeClarificationNotConsent(message: string): boolean {
  const text = normalizeInboundText(message)
  if (text.length < 18) return false
  return (
    looksLikeLogisticsMisconception(text) ||
    looksLikeDeliveryPerKmQuestion(text) ||
    /\b(achei|pensei|na verdade|n[aã]o [eé]|nao [eé]|confundi|entendi errado|queria dizer|s[oó] que|na real)\b/i.test(text)
  )
}
