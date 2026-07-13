/**
 * Envio transacional via API Brevo (sem dependência npm).
 * Credenciais: variáveis de ambiente OU integração salva no admin master (globalSettings.integrations.brevo).
 * Remetente: BREVO_SENDER_* / EMAIL_FROM (env) ou sender salvo no painel.
 */

import {
  getBrevoPlatformIntegrationsFromDatabase,
  resolveBrevoApiKey,
  resolveBrevoSender,
} from '@/lib/email/brevo-integration-storage'

export type SendEmailResult = { sent: true } | { sent: false; message: string }

export async function sendBrevoTransactionalEmail(params: {
  to: string[]
  subject: string
  html: string
}): Promise<SendEmailResult> {
  const stored = await getBrevoPlatformIntegrationsFromDatabase()
  const apiKey = resolveBrevoApiKey(stored)
  const sender = resolveBrevoSender(stored)
  if (!apiKey || !sender) {
    return {
      sent: false,
      message:
        'Brevo não configurado: defina a chave API e o remetente no Admin Master → Integrações (ou variáveis BREVO_API_KEY e remetente no servidor).',
    }
  }

  const uniqueTo = [...new Set(params.to.map((e) => e.trim().toLowerCase()).filter(Boolean))]
  if (uniqueTo.length === 0) {
    return { sent: false, message: 'Nenhum destinatário válido.' }
  }

  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': apiKey,
      },
      body: JSON.stringify({
        sender: { name: sender.name, email: sender.email },
        to: uniqueTo.map((email) => ({ email })),
        subject: params.subject,
        htmlContent: params.html,
      }),
    })

    const data = (await res.json().catch(() => ({}))) as { message?: string }
    if (!res.ok) {
      return { sent: false, message: data.message || `Brevo HTTP ${res.status}` }
    }
    return { sent: true }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Falha de rede ao contactar Brevo'
    return { sent: false, message: msg }
  }
}
