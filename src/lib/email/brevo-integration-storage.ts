import { prisma } from '@/lib/prisma/client'

export type BrevoPlatformIntegrationsStored = {
  apiKey?: string | null
  senderEmail?: string | null
  senderName?: string | null
}

export async function getBrevoPlatformIntegrationsFromDatabase(): Promise<BrevoPlatformIntegrationsStored | null> {
  const row = await prisma.globalSettings.findUnique({
    where: { key: 'global' },
    select: { integrations: true },
  })
  if (!row?.integrations || typeof row.integrations !== 'object') return null
  const root = row.integrations as Record<string, unknown>
  const brevo = root.brevo
  if (!brevo || typeof brevo !== 'object') return null
  return brevo as BrevoPlatformIntegrationsStored
}

/** Máscara para exibição no painel (nunca enviar a chave completa ao cliente). */
export function maskBrevoApiKey(raw: string | null | undefined): string | null {
  const s = String(raw || '').trim()
  if (!s) return null
  if (s.length <= 14) return '••••••••'
  return `${s.slice(0, 8)}…${s.slice(-4)}`
}

/** Prioridade: variável de ambiente, depois banco. */
export function resolveBrevoApiKey(stored: BrevoPlatformIntegrationsStored | null): string | null {
  const v = process.env.BREVO_API_KEY?.trim() || stored?.apiKey?.trim() || null
  return v || null
}

function parseFromHeader(from: string): { name?: string; email: string } | null {
  const trimmed = from.trim()
  const angle = trimmed.match(/^(.+?)\s*<([^>]+)>$/)
  if (angle) {
    return { name: angle[1].replace(/^"|"$/g, '').trim(), email: angle[2].trim() }
  }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return { email: trimmed }
  }
  return null
}

/**
 * Remetente: env (BREVO_SENDER_* / EMAIL_FROM) tem prioridade sobre o painel.
 */
export function resolveBrevoSender(stored: BrevoPlatformIntegrationsStored | null): {
  name: string
  email: string
} | null {
  const explicitEmail = process.env.BREVO_SENDER_EMAIL?.trim()
  const explicitName = (process.env.BREVO_SENDER_NAME?.trim() || 'iDelivery').slice(0, 100)
  if (explicitEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(explicitEmail)) {
    return { name: explicitName, email: explicitEmail.toLowerCase() }
  }
  const from = process.env.EMAIL_FROM?.trim() || process.env.RESEND_FROM?.trim()
  if (from) {
    const parsed = parseFromHeader(from)
    if (parsed) {
      return { name: parsed.name || 'iDelivery', email: parsed.email.toLowerCase() }
    }
  }
  const dbEmail = stored?.senderEmail?.trim()
  if (dbEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dbEmail)) {
    const name = (stored?.senderName?.trim() || 'iDelivery').slice(0, 100)
    return { name, email: dbEmail.toLowerCase() }
  }
  return null
}

export function resolveBrevoFullyConfigured(stored: BrevoPlatformIntegrationsStored | null): boolean {
  return Boolean(resolveBrevoApiKey(stored) && resolveBrevoSender(stored))
}
