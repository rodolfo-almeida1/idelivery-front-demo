import { URLS } from '@/lib/constants/domains'
import { formatCurrency } from '@/lib/utils/format'
import { getMasterAlertsIntegration } from '@/lib/admin/master-alerts-integration'
import {
  getSalesWhatsAppIntegration,
  sendSalesWhatsAppMessage,
  withSalesWhatsAppDefaults,
} from '@/lib/marketing/sales-whatsapp'

const PIX_KEY_TYPE_LABELS: Record<string, string> = {
  CPF: 'CPF',
  CNPJ: 'CNPJ',
  EMAIL: 'E-mail',
  PHONE: 'Telefone',
  RANDOM: 'Chave aleatória',
  EVP: 'Chave aleatória',
}

export function formatWithdrawalPixKeyTypeLabel(pixKeyType?: string | null): string {
  const key = String(pixKeyType || 'CPF').toUpperCase()
  return PIX_KEY_TYPE_LABELS[key] || key
}

export function buildMasterWithdrawalAlertMessage(input: {
  tenantName: string
  amount: number
  netAmount: number
  pixKey: string
  pixKeyType?: string | null
  pixBeneficiaryTaxId?: string | null
  withdrawalId: string
}): string {
  const pixType = formatWithdrawalPixKeyTypeLabel(input.pixKeyType)
  const lines = [
    '💰 *Nova solicitação de saque*',
    '',
    `🏪 *Loja:* ${input.tenantName}`,
    `💵 *Valor solicitado:* ${formatCurrency(input.amount)}`,
    `✅ *Valor líquido:* ${formatCurrency(input.netAmount)}`,
    `🔑 *Chave PIX (${pixType}):*`,
    input.pixKey.trim(),
  ]

  const beneficiary = String(input.pixBeneficiaryTaxId || '').replace(/\D/g, '')
  if (beneficiary.length === 11 || beneficiary.length === 14) {
    lines.push(`🪪 *CPF/CNPJ do titular:* ${beneficiary}`)
  }

  lines.push(
    '',
    `📋 *Painel:* ${URLS.APP}/admin/withdrawals`,
    `🆔 ID: \`${input.withdrawalId.slice(0, 12)}…\``
  )

  return lines.join('\n')
}

/** Avisa o admin master no WhatsApp quando uma loja solicita saque. */
export async function notifyMasterWithdrawalRequestWhatsApp(input: {
  withdrawalId: string
  tenantName: string
  amount: number
  netAmount: number
  pixKey: string
  pixKeyType?: string | null
  pixBeneficiaryTaxId?: string | null
}): Promise<{ sent: boolean; error?: string }> {
  try {
    const alerts = await getMasterAlertsIntegration()
    if (!alerts.withdrawalWhatsAppEnabled) {
      return { sent: false, error: 'alert_disabled' }
    }
    if (!alerts.withdrawalWhatsAppPhone || alerts.withdrawalWhatsAppPhone.length < 10) {
      return { sent: false, error: 'alert_phone_missing' }
    }

    const integration = withSalesWhatsAppDefaults(await getSalesWhatsAppIntegration())
    if (!integration.enabled) {
      return { sent: false, error: 'sales_whatsapp_disabled' }
    }

    const message = buildMasterWithdrawalAlertMessage(input)
    const result = await sendSalesWhatsAppMessage({
      toPhone: alerts.withdrawalWhatsAppPhone,
      message,
      integration,
      humanized: false,
    })

    if (!result.success) {
      console.warn('[notifyMasterWithdrawalRequestWhatsApp]', result.error)
      return { sent: false, error: result.error || 'send_failed' }
    }

    return { sent: true }
  } catch (e) {
    console.warn('[notifyMasterWithdrawalRequestWhatsApp]', e)
    return { sent: false, error: e instanceof Error ? e.message : 'unknown_error' }
  }
}
