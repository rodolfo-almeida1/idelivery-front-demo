/**
 * Classificação do identificador de chat WhatsApp (webhook / sessão IA).
 * Útil para diagnosticar falhas de vínculo pedido ↔ contato (@lid vs JID real).
 */
export type WhatsAppContactIdKind =
  | 'lid'
  | 's_whatsapp_net'
  | 'c_us'
  | 'g_us'
  | 'newsletter'
  | 'broadcast'
  | 'digits_only'
  | 'unknown'

export function classifyWhatsAppContactId(contactId: string): WhatsAppContactIdKind {
  const raw = String(contactId || '').trim().toLowerCase()
  if (!raw) return 'unknown'
  if (raw.includes('status@broadcast')) return 'broadcast'
  if (raw.includes('@lid')) return 'lid'
  if (raw.includes('@g.us')) return 'g_us'
  if (raw.includes('@newsletter')) return 'newsletter'
  if (raw.includes('@s.whatsapp.net')) return 's_whatsapp_net'
  if (raw.includes('@c.us')) return 'c_us'
  const digits = raw.replace(/\D/g, '')
  if (!raw.includes('@') && digits.length >= 8 && digits.length <= 15) return 'digits_only'
  return 'unknown'
}

/**
 * Retorna true apenas para conversas privadas 1:1 (contatos individuais).
 * Grupos (@g.us), comunidades/newsletters (@newsletter) e broadcasts são excluídos.
 */
export function isPrivateWhatsAppChat(contactId: string): boolean {
  const kind = classifyWhatsAppContactId(contactId)
  return (
    kind === 's_whatsapp_net' ||
    kind === 'c_us' ||
    kind === 'lid' ||
    kind === 'digits_only'
  )
}

/** Reduz identificador para log (evita vazar JID completo em produção). */
export function redactWhatsAppContactIdForLog(contactId: string): string {
  const c = String(contactId || '').trim()
  if (!c) return ''
  const at = c.indexOf('@')
  if (at === -1) {
    const d = c.replace(/\D/g, '')
    return d.length <= 4 ? '****' : `…${d.slice(-4)}`
  }
  const local = c.slice(0, at)
  const host = c.slice(at + 1)
  const tail = local.replace(/\D/g, '').slice(-4) || '****'
  return `…${tail}@${host}`
}
