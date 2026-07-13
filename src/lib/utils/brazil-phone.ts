import { DOMAINS } from '@/lib/constants/domains'

/** Apenas dígitos. */
export function normalizeDigits(value: string): string {
  return String(value || '').replace(/\D/g, '')
}

/**
 * MSISDN BR para URLs (?wa=) e validação: 55 + DDD + número (12 ou 13 dígitos).
 * Retorna null se for LID (@lid), ID interno longo do WhatsApp, ou formato inválido.
 * (Ex.: 55217007668617317@c.us não é telefone — é identificador interno.)
 */
export function getBrazilPhoneDigitsForPublicUrl(contactId: string): string | null {
  const raw = String(contactId || '')
  if (raw.toLowerCase().includes('@lid')) return null
  const beforeAt = raw.includes('@') ? raw.split('@')[0] : raw
  let d = normalizeDigits(beforeAt)
  if (!d) return null
  if (d.startsWith('0')) d = d.slice(1)
  if (!d.startsWith('55') && d.length >= 10 && d.length <= 11) d = `55${d}`
  if (d.length > 13) return null
  if (d.length < 12) return null
  if (!d.startsWith('55')) return null
  const ddd = parseInt(d.slice(2, 4), 10)
  if (Number.isNaN(ddd) || ddd < 11 || ddd > 99) return null
  return d
}

/**
 * Todas as variantes só com dígitos para casar `order.customerPhone` / `contactPhone`
 * com qualquer formato comum no BR: (87) 99120-6557, 87991206557, 8791206557,
 * +5587991206557, +55 87 91206-6557, 558791206557, etc. (com e sem 55, com e sem 9º dígito).
 */
export function buildBrazilOrderPhoneDigitVariants(raw: string): string[] {
  const out = new Set<string>()
  let d = normalizeDigits(String(raw || ''))
  if (!d) return []
  if (d.startsWith('0')) d = d.slice(1)

  const addNationalPair = (national10or11: string) => {
    const n = normalizeDigits(national10or11)
    if (n.length < 10 || n.length > 11) return
    out.add(n)
    out.add(`55${n}`)
  }

  const expandMobileNine = (national: string) => {
    if (national.length < 10 || national.length > 11) return
    addNationalPair(national)
    if (national.length === 10) {
      addNationalPair(national.slice(0, 2) + '9' + national.slice(2))
    } else if (national.length === 11 && national[2] === '9') {
      addNationalPair(national.slice(0, 2) + national.slice(3))
    }
  }

  if (d.startsWith('55')) {
    const rest = d.slice(2)
    if (rest.length >= 10 && rest.length <= 11) {
      expandMobileNine(rest)
    } else {
      out.add(d)
      if (rest.length >= 8) out.add(rest)
    }
  } else if (d.length >= 10 && d.length <= 11) {
    expandMobileNine(d)
  } else {
    out.add(d)
    if (d.length >= 8 && d.length <= 11 && !d.startsWith('55')) {
      out.add(`55${d}`)
    }
  }

  return [...out].filter((v) => normalizeDigits(v).length >= 8)
}

/**
 * Valor único gravado em `Order.sourceWhatsAppContactId` para casar com o cliente no WhatsApp.
 * Prioriza MSISDN 55… quando o número é válido; senão mantém JID (@s.whatsapp.net, @lid, etc.).
 */
export function orderSourceWhatsAppLinkValue(contactIdOrPhone: string): string {
  const raw = String(contactIdOrPhone || '').trim()
  if (!raw) return ''
  if (raw.toLowerCase().includes('@lid')) {
    return raw.includes('@') ? raw : `${raw}@lid`
  }
  const waMsisdn = getBrazilPhoneDigitsForPublicUrl(raw)
  if (waMsisdn) return waMsisdn
  let d = normalizeDigits(raw)
  if (!d) return raw.includes('@') ? raw : ''
  if (d.startsWith('0')) d = d.slice(1)
  if (!d.startsWith('55') && d.length >= 10 && d.length <= 11) d = `55${d}`
  if (d.length >= 12 && d.startsWith('55')) return d
  if (raw.includes('@')) return raw
  return d
}

/** Normaliza dígitos já conhecidos como telefone (ex. coluna phone na memória). */
export function normalizeToBrazilPhoneDigitsForUrl(rawDigits: string): string | null {
  let d = normalizeDigits(rawDigits)
  if (!d) return null
  if (d.startsWith('0')) d = d.slice(1)
  if (!d.startsWith('55') && d.length >= 10 && d.length <= 11) d = `55${d}`
  if (d.length > 13 || d.length < 12 || !d.startsWith('55')) return null
  const ddd = parseInt(d.slice(2, 4), 10)
  if (Number.isNaN(ddd) || ddd < 11 || ddd > 99) return null
  return d
}

/**
 * Formata dígitos (com ou sem 55) para máscara comum em inputs: (DD) 9XXXX-XXXX ou (DD) XXXX-XXXX.
 */
export function formatBrazilPhoneForInput(raw: string): string {
  let n = normalizeDigits(raw)
  if (n.startsWith('55') && n.length >= 12) n = n.slice(2)
  if (n.length > 11) n = n.slice(-11)
  if (n.length === 11) {
    return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`
  }
  if (n.length === 10) {
    return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`
  }
  return String(raw || '').trim()
}

/**
 * Telefone para pré-preencher checkout vindo do carrinho IA: prioriza o informado no finalize, senão o número do WhatsApp.
 */
export function resolveCheckoutPrefillPhoneFromWhatsAppCart(
  contactId: string,
  orderSnapshot: unknown
): string | null {
  const snap = orderSnapshot as { customerPhone?: string | null } | null | undefined
  const fromSnap = snap?.customerPhone ? normalizeDigits(snap.customerPhone) : ''
  if (fromSnap.length >= 10) {
    return formatBrazilPhoneForInput(fromSnap)
  }
  const fromWa = getBrazilPhoneDigitsForPublicUrl(contactId)
  if (fromWa) {
    return formatBrazilPhoneForInput(fromWa)
  }
  return null
}

/**
 * Link do cardápio com `?wa=` e `#wa=` — alguns apps (incl. WhatsApp) removem query string do link;
 * o fragmento costuma permanecer no navegador.
 */
export function buildMenuUrlWithWhatsAppPhone(
  slug: string,
  contactId: string,
  menuHost: string = DOMAINS.MENU
): string {
  const d = getBrazilPhoneDigitsForPublicUrl(contactId)
  const base = `https://${menuHost}/${slug}`
  if (!d) return base
  const enc = encodeURIComponent(d)
  return `${base}?wa=${enc}#wa=${enc}`
}

/** Mesmo que buildMenuUrlWithWhatsAppPhone, mas com dígitos já validados (ex.: memória do cliente). */
export function buildMenuUrlWithBrazilDigits(slug: string, phoneDigits: string, menuHost: string = DOMAINS.MENU): string {
  const d = normalizeToBrazilPhoneDigitsForUrl(phoneDigits)
  const base = `https://${menuHost}/${slug}`
  if (!d) return base
  const enc = encodeURIComponent(d)
  return `${base}?wa=${enc}#wa=${enc}`
}

/** Anexa `wa` em query e fragmento a uma URL que já pode ter query (ex.: checkout com aiCartToken). */
export function appendWaQueryParamToUrl(url: string, contactId: string): string {
  const d = getBrazilPhoneDigitsForPublicUrl(contactId)
  if (!d) return url
  const enc = encodeURIComponent(d)
  const sep = url.includes('?') ? '&' : '?'
  return `${url}${sep}wa=${enc}#wa=${enc}`
}

export function appendWaQueryParamWithDigits(url: string, phoneDigits: string): string {
  const d = normalizeToBrazilPhoneDigitsForUrl(phoneDigits)
  if (!d) return url
  const enc = encodeURIComponent(d)
  const sep = url.includes('?') ? '&' : '?'
  return `${url}${sep}wa=${enc}#wa=${enc}`
}

/**
 * Cliente: obtém o número vindo do WhatsApp via `?wa=` ou `#wa=` (use só no browser).
 */
export function extractWaFromWindow(): string | null {
  if (typeof window === 'undefined') return null
  try {
    const q = new URLSearchParams(window.location.search).get('wa')
    const nd = q ? normalizeDigits(q) : ''
    // Rejeita IDs longos colados por engano (só MSISDN BR)
    if (nd.length >= 10 && nd.length <= 13) return q
  } catch {
    /* ignore */
  }
  const hash = window.location.hash?.replace(/^#/, '') || ''
  if (!hash) return null
  if (hash.startsWith('wa=')) {
    const v = decodeURIComponent(hash.slice(3).split('&')[0] || '')
    const nd = normalizeDigits(v)
    if (nd.length >= 10 && nd.length <= 13) return v
  }
  try {
    const hp = new URLSearchParams(hash.startsWith('?') ? hash.slice(1) : hash)
    const w = hp.get('wa')
    const wn = w ? normalizeDigits(w) : ''
    if (wn.length >= 10 && wn.length <= 13) return w || null
  } catch {
    /* ignore */
  }
  return null
}
