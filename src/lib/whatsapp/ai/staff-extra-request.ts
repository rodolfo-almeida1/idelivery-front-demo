/**
 * Pedidos comuns no WhatsApp (BR) que a cozinha/equipe precisa ver:
 * talheres, molhos, sachês, itens típicos de sushi, etc.
 * Mantém heurística explícita (sem LLM) para resposta rápida e custo zero.
 */

/** Frases de “pedido à equipe” reutilizadas em extras e bebidas. */
export const EXPLICIT_STAFF_PHRASE =
  /\b(n[aã]o\s+veio|n[aã]o\s+vieram|faltou|cad[eê]|cade|manda|mandar|manda\s*ai|manda\s*a[ií]|pode\s+mandar|pode\s+colocar|coloca|coloque|pode\s+por|queria\s+pedir|preciso(\s+de)?|tem\s+como|d[aá]\s+pra\s+mandar|da\s+pra\s+mandar|inclui|incluir|adiciona|adicione|bota|joga|solta|separad[oa]|à\s+parte|a\s+parte)\b/i

/** Evita disparar quando parece linha de pedido com quantidade + item. */
export const LOOKS_LIKE_ORDER_LINE =
  /\b\d+\s*x[\-\wà-ÿ]{2,}|^\s*\d+\s+[\wà-ÿ\-]{3,}|combo|por[çc][aã]o|hamb[uú]rguer|x\-?salad|x\-?bacon|pizza\b|refrigerante|suco\b|acai|a[cç]a[ií]\b/i

/** Cliente pedindo explícitamente sem o item — não é “avisar equipe”. */
const WANTS_WITHOUT_ITEM =
  /\bsem\s+(ketchup|maionese|mostarda|molho|talher|wasabi|shoyu)|n[aã]o\s+quero\s+(ketchup|maionese|mostarda|molho)/i

const UTENSIL_OR_SERVEWARE =
  /\b(talher|talheres|garfo|garfos|faca|facas|colher|colheres|hashi|hashis|pauzinho|pauzinhos|guardanapo|guardanapos|fini|palito|palitos)\b/i

const BASIC_CONDIMENTS =
  /\b(ketchup|catchup|katchup|maionese|maiones|mayo|mostarda|pimenta\b|sal\b(?!\s+grosso)|azeite|vinagre)\b/i

const SAUCE_WORD =
  /\b(molhinho|molhos?|sach[eê]|saches|sachezinho|temperinho|agridoce|agrido[cç]e)\b/i

const NAMED_SAUCES =
  /\b(barbecue|bbq|b\.b\.q|rose|ros[eê]|alho|ingl[eê]s|madeira|t[aá]rtaro|tartar|ponzu|chipotle|trufad[oa])\b/i

const SUSHI_JAPANESE_EXTRAS =
  /\b(shoyu|soy|molho\s+de\s+soja|molho\s+soja|wasabi|gengibre(\s+em\s+conserva)?|miss[oô]|missoshiru|gergelim|sesamo|s[eé]same|cebolinha|tar[eê]|tarê|molho\s+agridoce|geleia\s+de\s+pimenta|sweet\s+chili|chili\s+doce)\b/i

function isShortMessage(t: string): boolean {
  return t.length <= 88
}

/**
 * Mensagem sugere pedido de extra (talher/molho/etc.) para a equipe atender.
 */
export function isStaffExtraOrCondimentRequest(raw: string): boolean {
  const t = String(raw || '').trim()
  if (t.length < 2 || t.length > 420) return false

  if (WANTS_WITHOUT_ITEM.test(t)) return false

  const hasUtensil = UTENSIL_OR_SERVEWARE.test(t)
  const hasCondiment = BASIC_CONDIMENTS.test(t) || NAMED_SAUCES.test(t) || SUSHI_JAPANESE_EXTRAS.test(t)
  const hasSauceWord = SAUCE_WORD.test(t)
  const explicit = EXPLICIT_STAFF_PHRASE.test(t)

  const mentionsSauceOrExtra =
    hasUtensil || hasCondiment || hasSauceWord || /molho\s+de|com\s+molho/i.test(t)

  if (!mentionsSauceOrExtra) return false

  if (LOOKS_LIKE_ORDER_LINE.test(t) && !explicit && !/\b(n[aã]o\s+veio|faltou|cad[eê]|s[oó]\s+(o|os|um|uma))\b/i.test(t)) {
    return false
  }

  if (explicit && mentionsSauceOrExtra) return true
  if (isShortMessage(t) && (hasUtensil || hasCondiment || hasSauceWord)) return true

  if (explicit && (hasSauceWord || /molho\b/i.test(t))) return true

  return false
}

export function buildStaffExtraAckMessage(
  storeName: string,
  opts?: { drinksOnly?: boolean }
): string {
  if (opts?.drinksOnly) {
    return (
      `Combinado! Já notifiquei a equipe da *${storeName}* sobre a bebida no seu pedido — ` +
      `eles conferem e te respondem aqui em instantes. 🙌`
    )
  }
  return (
    `Combinado! Já notifiquei a equipe da *${storeName}* por aqui sobre talheres/molhos ou o que você pediu — ` +
    `eles conferem e te respondem no WhatsApp em instantes. 🙌`
  )
}
