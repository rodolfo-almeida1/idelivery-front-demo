/** Linha gravada em `order.internalNotes` com o BR Code PIX (base64) para link curto de copiar. */
export const MP_PIX_COPIA_B64_PREFIX = '[MP_PIX_COPIA_B64]'
export const MP_PIX_WHATSAPP_SENT_MARKER = '[MP_PIX_WHATSAPP_SENT]'

export function appendMercadoPagoPixCopiaToNotes(
  current: string | null | undefined,
  qrCode: string
): string {
  const b64 = Buffer.from(qrCode, 'utf8').toString('base64')
  const line = `${MP_PIX_COPIA_B64_PREFIX}${b64}`
  const base = (current || '').replace(/\r/g, '').trimEnd()
  const withoutOld = base
    .split('\n')
    .filter((l) => !l.startsWith(MP_PIX_COPIA_B64_PREFIX))
    .join('\n')
  const merged = [withoutOld, line].filter(Boolean).join('\n')
  return merged.slice(0, 4000)
}

export function parsePixCopiaFromNotes(notes: string | null | undefined): string | null {
  if (!notes) return null
  const lines = notes.split('\n')
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i]
    if (l.startsWith(MP_PIX_COPIA_B64_PREFIX)) {
      try {
        return Buffer.from(l.slice(MP_PIX_COPIA_B64_PREFIX.length), 'base64').toString('utf8')
      } catch {
        return null
      }
    }
  }
  return null
}

export function notesIncludePixWhatsAppSent(notes: string | null | undefined): boolean {
  return Boolean(notes?.includes(MP_PIX_WHATSAPP_SENT_MARKER))
}

export function markPixWhatsAppSent(current: string | null | undefined): string {
  const base = (current || '').trimEnd()
  if (base.includes(MP_PIX_WHATSAPP_SENT_MARKER)) return base
  return [base, MP_PIX_WHATSAPP_SENT_MARKER].filter(Boolean).join('\n').slice(0, 4000)
}

/** Lembrete de remarketing: pedido PIX criado e ainda não pago (cron ~10 min). */
export const PIX_ABANDON_REMINDER_SENT_MARKER = '[PIX_ABANDON_REMINDER_SENT]'

export function notesIncludePixAbandonReminderSent(notes: string | null | undefined): boolean {
  return Boolean(notes?.includes(PIX_ABANDON_REMINDER_SENT_MARKER))
}

export function markPixAbandonReminderSent(current: string | null | undefined): string {
  const base = (current || '').trimEnd()
  if (base.includes(PIX_ABANDON_REMINDER_SENT_MARKER)) return base
  return [base, PIX_ABANDON_REMINDER_SENT_MARKER].filter(Boolean).join('\n').slice(0, 4000)
}
