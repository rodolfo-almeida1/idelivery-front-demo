import { URLS } from '@/lib/constants/domains'
import { sendBrevoTransactionalEmail } from '@/lib/email/brevo-transactional'
import { getSalesWhatsAppIntegration, sendSalesWhatsAppMessage } from '@/lib/marketing/sales-whatsapp'
import { normalizeSignupEmail } from '@/lib/auth/signup-email-verification'
import { normalizeToBrazilPhoneDigitsForUrl } from '@/lib/utils/brazil-phone'

export const ORGANIC_INVITE_VALID_DAYS = 7

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function buildOrganicInviteWelcomeEmail(input: {
  ownerName: string
  storeName: string
  email: string
  tenantSlug: string
  plainToken: string
  isResend?: boolean
  isTrial?: boolean
}): { subject: string; html: string } {
  const { ownerName, storeName, email, tenantSlug, plainToken, isResend, isTrial } = input
  const inviteUrl = `${URLS.APP}/convite/lojista?token=${encodeURIComponent(plainToken)}`
  const menuUrl = `${URLS.MENU}/${tenantSlug}`

  const intro = isResend
    ? `<p>Olá, <strong>${escapeHtml(ownerName)}</strong>!</p><p>Segue um <strong>novo link</strong> para você definir a senha do painel da loja <strong>${escapeHtml(
        storeName
      )}</strong> no iDelivery (válido por ${ORGANIC_INVITE_VALID_DAYS} dias). O link anterior deixa de valer.</p>`
    : isTrial
    ? `<p>Olá, <strong>${escapeHtml(ownerName)}</strong>! 🎉</p>` +
      `<p>Sua loja <strong>${escapeHtml(storeName)}</strong> foi criada na iDelivery! Seus <strong>7 dias grátis</strong> começam assim que você criar sua senha.</p>` +
      `<p>Clique abaixo para <strong>definir sua senha e acessar o painel</strong> (link válido por ${ORGANIC_INVITE_VALID_DAYS} dias):</p>`
    : `<p>Olá, <strong>${escapeHtml(ownerName)}</strong>!</p><p>Bem-vindo(a) ao <strong>iDelivery</strong>. Nossa equipe está preparando o seu cardápio digital e o painel da loja <strong>${escapeHtml(
        storeName
      )}</strong>.</p><p>Assim que tudo estiver pronto, você será avisado. Enquanto isso, você já pode <strong>definir a senha do seu painel</strong> pelo link abaixo (válido por ${ORGANIC_INVITE_VALID_DAYS} dias):</p>`

  const html = [
    intro,
    `<p style="margin:24px 0"><a href="${escapeHtml(inviteUrl)}" style="display:inline-block;padding:12px 20px;background:#2563eb;color:#fff;text-decoration:none;border-radius:10px;font-weight:600">Definir minha senha</a></p>`,
    `<p style="font-size:13px;color:#64748b">Se o botão não funcionar, copie e cole no navegador:<br/>${escapeHtml(
      inviteUrl
    )}</p>`,
    `<p style="font-size:13px;color:#64748b">Seu cardápio público (quando publicado): ${escapeHtml(menuUrl)}</p>`,
    `<p style="font-size:13px;color:#64748b">Login do painel: use o e-mail <strong>${escapeHtml(
      email
    )}</strong> após criar a senha.</p>`,
  ].join('')

  const subject = isResend
    ? `Novo link para definir senha — ${storeName} (iDelivery)`
    : isTrial
    ? `🚀 Sua loja ${storeName} está no ar — defina sua senha`
    : `Bem-vindo ao iDelivery — ${storeName}`

  return { subject, html }
}

export function buildOrganicInviteWhatsAppText(input: {
  ownerName: string
  storeName: string
  email: string
  isResend?: boolean
}): string {
  const { ownerName, storeName, email, isResend } = input
  const first = ownerName.split(/\s+/)[0] || 'tudo bem'
  if (isResend) {
    return [
      `Olá, *${first}*!`,
      '',
      `Reenviamos da equipe *iDelivery* o convite para definir a senha do painel da loja *${storeName}*.`,
      `Abra o e-mail *${email}* e use o link *Definir minha senha* (válido por ${ORGANIC_INVITE_VALID_DAYS} dias). O link antigo não funciona mais.`,
      '',
      '_Qualquer dúvida, é só responder._',
    ].join('\n')
  }
  return [
    `Olá, *${first}*!`,
    '',
    `Somos da equipe *iDelivery*. Sua loja *${storeName}* já está cadastrada na plataforma.`,
    'Estamos montando seu cardápio no painel; em breve você recebe novidades por aqui e por e-mail.',
    '',
    `Para *criar sua senha* do painel, abra o e-mail que enviamos para *${email}* e toque no link "Definir minha senha" (válido por ${ORGANIC_INVITE_VALID_DAYS} dias).`,
    '',
    '_Qualquer dúvida, é só responder._',
  ].join('\n')
}

export async function sendOrganicInviteOutreach(input: {
  ownerName: string
  storeName: string
  email: string
  tenantSlug: string
  plainToken: string
  phoneDigits: string
  isResend?: boolean
  isTrial?: boolean
}): Promise<{ warnings: string[] }> {
  const warnings: string[] = []
  const { subject, html } = buildOrganicInviteWelcomeEmail(input)
  const target = normalizeSignupEmail(input.email)
  if (!target) {
    warnings.push('E-mail do dono inválido.')
    return { warnings }
  }

  const mail = await sendBrevoTransactionalEmail({
    to: [target],
    subject,
    html,
  })
  if (!mail.sent) {
    warnings.push(`E-mail não enviado: ${mail.message}`)
  }

  const phone = normalizeToBrazilPhoneDigitsForUrl(input.phoneDigits)
  if (phone && phone.length >= 10) {
    const waIntegration = await getSalesWhatsAppIntegration()
    const waText = buildOrganicInviteWhatsAppText({
      ownerName: input.ownerName,
      storeName: input.storeName,
      email: target,
      isResend: input.isResend,
    })
    const wa = await sendSalesWhatsAppMessage({
      toPhone: phone,
      message: waText,
      integration: { ...waIntegration, enabled: true },
    })
    if (!wa.success) {
      warnings.push(wa.error || 'WhatsApp não enviado.')
    }
  } else {
    warnings.push('WhatsApp não enviado: telefone ausente ou inválido.')
  }

  return { warnings }
}
