/**
 * Cliente pedindo para incluir refrigerante/bebida no pedido já em andamento (jeitos comuns no BR).
 */

import { EXPLICIT_STAFF_PHRASE, LOOKS_LIKE_ORDER_LINE } from '@/lib/whatsapp/ai/staff-extra-request'

const WANTS_WITHOUT_DRINK =
  /\bsem\s+(refri|refrigerante|bebida|guaran[aá]|\bcoca\b|fanta|sprite)|n[aã]o\s+quero\s+(refri|refrigerante|bebida)\b/i

/**
 * Marcas e tipos (refrigerante no WhatsApp).
 * Nota: `\b` em JS não lida bem com acentos (ex.: "guaraná" + espaço); use lookahead onde precisar.
 */
const DRINK_BRAND_OR_TYPE =
  /\b(coca[\s\-]?cola|cocacola|coca(?=\s|$|[,.!?])|fanta|sprite|pepsi|schweppes|kuat|sukita|dolly|ituba[ií]na|mineirinho|tubaina|jesus|soda\s*(ant[aá]rtica)?|guaravita|red\s*bull|monster(?:\senergy)?|burn|h2oh|h2o(?=\s|$|[,.!?])|água\s+com\s+g[aá]s|agua\s+com\s+gas|t[oô]nica|tonica|del\s*valle)(?=\s|$|[,.!?])|guaran[aá]s?(?=\s|$|[,.!?])/i

const DRINK_GENERIC = /\b(refrigerante|refri|refris|latinha|lata|gelad[ao]|bebida)\b/i

/** “2 guaraná”, “3 coca” sem item de comida na mesma frase. */
const DRINK_QTY_LINE =
  /\b\d+\s+(cocas?(\s+cola)?|fantas?|sprites?|pepsis?|latinhas?|latas?|refri|refrigerantes?|bebidas?)(?=\s|$|[,.!?])|\b\d+\s+guaran[aá]s?(?=\s|$|[,.!?])/i

const ORDER_CONTEXT =
  /\b(no\s+pedido|no\s+meu\s+pedido|nesse\s+pedido|neste\s+pedido|esse\s+pedido|junto|acompanh\w*|complement\w*|ainda\s+d[aá]\s+tempo|d[aá]\s+pra\s+incluir|d[aá]\s+tempo)\b/i

const FOOD_IN_SAME_LINE = /\b(hamb[uú]rguer|x\-?\w+|pizza|combo|por[çc][aã]o|esfiha|pastel|marmita)\b/i

export function isStaffDrinkAddonRequest(raw: string): boolean {
  const t = String(raw || '').trim()
  if (t.length < 2 || t.length > 420) return false
  if (WANTS_WITHOUT_DRINK.test(t)) return false

  const hasDrink = DRINK_BRAND_OR_TYPE.test(t) || DRINK_GENERIC.test(t)
  if (!hasDrink) return false

  if (DRINK_QTY_LINE.test(t) && !FOOD_IN_SAME_LINE.test(t)) return true

  const explicit = EXPLICIT_STAFF_PHRASE.test(t)
  const short = t.length <= 78
  const orderCtx = ORDER_CONTEXT.test(t)

  if (LOOKS_LIKE_ORDER_LINE.test(t) && !explicit && !orderCtx && !DRINK_QTY_LINE.test(t)) {
    return false
  }

  if (explicit || orderCtx) return true
  if (short) return true
  return false
}
