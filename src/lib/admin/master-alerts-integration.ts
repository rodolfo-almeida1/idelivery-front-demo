import { prisma } from '@/lib/prisma/client'

export type MasterAlertsIntegration = {
  withdrawalWhatsAppEnabled?: boolean
  /** Apenas dígitos (ex.: 87991206557 ou 5587991206557). */
  withdrawalWhatsAppPhone?: string | null
}

const DEFAULT_WITHDRAWAL_ALERT_PHONE =
  process.env.MASTER_WITHDRAWAL_ALERT_WHATSAPP?.replace(/\D/g, '') || '87991206557'

function normalizeAlertPhone(input?: string | null): string {
  const digits = String(input || '').replace(/\D/g, '')
  if (!digits) return DEFAULT_WITHDRAWAL_ALERT_PHONE
  if (digits.length >= 12 && digits.startsWith('55')) return digits.slice(2)
  return digits
}

export async function getMasterAlertsIntegration(): Promise<
  Required<Pick<MasterAlertsIntegration, 'withdrawalWhatsAppEnabled' | 'withdrawalWhatsAppPhone'>>
> {
  const row = await prisma.globalSettings.findUnique({
    where: { key: 'global' },
    select: { integrations: true },
  })
  const root =
    row?.integrations && typeof row.integrations === 'object'
      ? (row.integrations as Record<string, unknown>)
      : {}
  const raw = root.masterAlerts
  const alerts =
    raw && typeof raw === 'object' ? (raw as MasterAlertsIntegration) : ({} as MasterAlertsIntegration)

  return {
    withdrawalWhatsAppEnabled:
      typeof alerts.withdrawalWhatsAppEnabled === 'boolean' ? alerts.withdrawalWhatsAppEnabled : true,
    withdrawalWhatsAppPhone: normalizeAlertPhone(alerts.withdrawalWhatsAppPhone),
  }
}

export async function saveMasterAlertsIntegration(patch: MasterAlertsIntegration): Promise<void> {
  const before = await prisma.globalSettings.findUnique({
    where: { key: 'global' },
    select: { integrations: true, defaultCommission: true, defaultWithdrawalFee: true },
  })
  const root =
    before?.integrations && typeof before.integrations === 'object'
      ? (before.integrations as Record<string, unknown>)
      : {}
  const current =
    root.masterAlerts && typeof root.masterAlerts === 'object'
      ? (root.masterAlerts as MasterAlertsIntegration)
      : {}

  const next: MasterAlertsIntegration = {
    ...current,
    ...patch,
  }
  if (typeof patch.withdrawalWhatsAppPhone === 'string') {
    next.withdrawalWhatsAppPhone = normalizeAlertPhone(patch.withdrawalWhatsAppPhone)
  }

  const merged = { ...root, masterAlerts: next }

  await prisma.globalSettings.upsert({
    where: { key: 'global' },
    create: {
      key: 'global',
      defaultCommission: before?.defaultCommission ?? 5,
      defaultWithdrawalFee: before?.defaultWithdrawalFee ?? 0,
      integrations: merged as object,
    },
    update: { integrations: merged as object },
  })
}
