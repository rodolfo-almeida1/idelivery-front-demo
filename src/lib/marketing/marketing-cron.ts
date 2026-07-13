import { prisma } from '@/lib/prisma/client'
import { dispatchCampaign } from '@/lib/whatsapp/campaign-dispatcher'
import { runSmartCampaignForTenant } from '@/lib/marketing/smart-dispatch-engine'
import { parseMarketingDisparosSettings, type SmartCampaignKey } from '@/lib/marketing/disparos-types'
import {
  isWithinSendWindow,
  MAX_DISPATCH_GLOBAL_PER_RUN,
} from '@/lib/marketing/disparos-safety'
import { runCashbackExpiryReminders } from '@/lib/marketing/cashback-expiry-reminder'

export async function runMarketingDisparosCron(): Promise<{
  smart: Record<string, unknown>
  scheduled: { started: number }
  cashbackReminders: { sent: number }
}> {
  if (!isWithinSendWindow()) {
    return { smart: { skipped: 'outside_send_window' }, scheduled: { started: 0 }, cashbackReminders: { sent: 0 } }
  }

  const tenants = await prisma.tenant.findMany({
    where: {
      whatsappEnabled: true,
      whatsappBotActive: true,
      status: 'ACTIVE',
    },
    select: { id: true, marketingDisparosSettings: true },
    take: 100,
  })

  const smartResults: Record<string, unknown> = {}
  let globalSent = 0
  let scheduledStarted = 0

  for (const tenant of tenants) {
    if (globalSent >= MAX_DISPATCH_GLOBAL_PER_RUN) break
    const settings = parseMarketingDisparosSettings(tenant.marketingDisparosSettings)
    const tenantResult: Record<string, unknown> = {}

    for (const key of ['newCustomers', 'frequency', 'recovery'] as SmartCampaignKey[]) {
      if (!settings.smart[key].enabled) continue
      const r = await runSmartCampaignForTenant(tenant.id, key, { maxSends: 15 })
      tenantResult[key] = r
      globalSent += r.sent
      if (globalSent >= MAX_DISPATCH_GLOBAL_PER_RUN) break
    }
    smartResults[tenant.id] = tenantResult

    const due = await prisma.promotionalCampaign.findMany({
      where: {
        tenantId: tenant.id,
        status: 'SCHEDULED',
        scheduledAt: { lte: new Date() },
      },
      take: 3,
    })
    for (const c of due) {
      void dispatchCampaign(c.id).catch((e) => console.error('[marketing-cron] scheduled', e))
      scheduledStarted++
    }
  }

  const cashbackReminders = await runCashbackExpiryReminders()

  return {
    smart: smartResults,
    scheduled: { started: scheduledStarted },
    cashbackReminders,
  }
}
