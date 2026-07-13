/**
 * Envio transacional via API Resend (sem dependência npm).
 * Variáveis: RESEND_API_KEY, EMAIL_FROM (ex.: iDelivery <noreply@seudominio.com>)
 */
export type SendEmailResult = { sent: true } | { sent: false; message: string }

function escapeHtml(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

export { escapeHtml }

export async function sendResendTransactionalEmail(params: {
  to: string[]
  subject: string
  html: string
}): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  const from = process.env.EMAIL_FROM?.trim() || process.env.RESEND_FROM?.trim()
  if (!apiKey || !from) {
    return {
      sent: false,
      message: 'E-mail não configurado: defina RESEND_API_KEY e EMAIL_FROM (ou RESEND_FROM) no servidor.',
    }
  }

  const uniqueTo = [...new Set(params.to.map((e) => e.trim().toLowerCase()).filter(Boolean))]
  if (uniqueTo.length === 0) {
    return { sent: false, message: 'Nenhum destinatário válido.' }
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: uniqueTo,
        subject: params.subject,
        html: params.html,
      }),
    })

    const data = (await res.json().catch(() => ({}))) as { message?: string }
    if (!res.ok) {
      return { sent: false, message: data.message || `Resend HTTP ${res.status}` }
    }
    return { sent: true }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Falha de rede ao contactar Resend'
    return { sent: false, message: msg }
  }
}
