import { CouponType } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { formatCurrency } from '@/lib/utils/format'
import { buildMenuUrlWithWhatsAppPhone } from '@/lib/utils/brazil-phone'
import { sendWhatsAppMessage, sendWhatsAppImageMessage } from '@/lib/notifications/whatsapp'
import {
  generateDisparoWhatsAppMessage,
  personalizeTemplate,
  fallbackDisparoMessage,
} from '@/lib/marketing/ai-disparo-message'
import {
  parseMarketingDisparosSettings,
  smartKeyToDispatchKind,
  type MarketingDisparosSettings,
  type SmartCampaignKey,
} from '@/lib/marketing/disparos-types'
import {
  filterFrequencyBoost,
  filterInactiveRecovery,
  filterNewCustomers,
  listWhatsAppContactsForMarketing,
} from '@/lib/marketing/segmentation'
import { logMarketingDispatch, wasRecentlyContacted } from '@/lib/marketing/dispatch-log'
import {
  dispatchMessageIntervalMs,
  isWithinSendWindow,
  MAX_DISPATCH_PER_TENANT_PER_RUN,
  sleep,
} from '@/lib/marketing/disparos-safety'
import { processConversationRecoveryForTenant } from '@/lib/whatsapp/conversation-recovery'

function couponLabel(type: CouponType, value: number): string {
  if (type === CouponType.PERCENTAGE) return `${value}% de desconto`
  if (type === CouponType.FREE_SHIPPING) return 'frete grátis'
  return `${formatCurrency(value)} de desconto`
}

async function loadTopProducts(tenantId: string): Promise<string[]> {
  const items = await prisma.orderItem.groupBy({
    by: ['productId'],
    where: { order: { tenantId, status: { not: 'CANCELLED' } } },
    _sum: { quantity: true },
    orderBy: { _sum: { quantity: 'desc' } },
    take: 5,
  })
  if (!items.length) return []
  const products = await prisma.product.findMany({
    where: { id: { in: items.map((i) => i.productId) } },
    select: { name: true },
  })
  return products.map((p) => p.name)
}

function pickAudience(
  key: SmartCampaignKey,
  contacts: Awaited<ReturnType<typeof listWhatsAppContactsForMarketing>>,
  inactiveDays: number
) {
  switch (key) {
    case 'newCustomers':
      return filterNewCustomers(contacts)
    case 'frequency':
      return filterFrequencyBoost(contacts)
    case 'recovery':
      return filterInactiveRecovery(contacts, inactiveDays)
  }
}

export async function runSmartCampaignForTenant(
  tenantId: string,
  key: SmartCampaignKey,
  options?: { dryRun?: boolean; maxSends?: number }
): Promise<{ sent: number; skipped: number; failed: number; notice?: string }> {
  const dryRun = options?.dryRun ?? false
  let sent = 0
  let skipped = 0
  let failed = 0

  if (!isWithinSendWindow() && !dryRun) {
    return {
      sent: 0,
      skipped: 0,
      failed: 0,
      notice: 'Disparos permitidos apenas entre 9h e 20h (horário de Brasília).',
    }
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      id: true,
      name: true,
      slug: true,
      businessType: true,
      whatsappEnabled: true,
      whatsappBotActive: true,
      whatsappClientId: true,
      whatsappBotToken: true,
      marketingDisparosSettings: true,
      whatsappRecoveryEnabled: true,
    },
  })
  if (!tenant?.whatsappEnabled || !tenant.whatsappBotActive) {
    return {
      sent: 0,
      skipped: 0,
      failed: 0,
      notice: 'WhatsApp não está conectado ou o bot está pausado. Verifique em Atendimento → WhatsApp.',
    }
  }

  const settings = parseMarketingDisparosSettings(tenant.marketingDisparosSettings)
  const messageIntervalMs = dispatchMessageIntervalMs(settings.messageIntervalSeconds)
  const smart = settings.smart[key]
  if (!smart.enabled) {
    return {
      sent: 0,
      skipped: 0,
      failed: 0,
      notice: 'Ative a campanha no card antes de disparar.',
    }
  }

  if (key === 'recovery' && tenant.whatsappRecoveryEnabled) {
    const cartRecovery = await processConversationRecoveryForTenant(tenantId, { maxSends: 10 })
    sent += cartRecovery.sent
    skipped += cartRecovery.skipped
    failed += cartRecovery.errors
  }

  const inactiveDays = smart.inactiveDays ?? 90
  const contacts = await listWhatsAppContactsForMarketing(tenantId)
  const audience = pickAudience(key, contacts, inactiveDays)
  if (audience.length === 0) {
    return {
      sent: 0,
      skipped: 0,
      failed: 0,
      notice: 'Nenhum contato elegível para esta campanha no momento.',
    }
  }
  const maxSends = Math.min(options?.maxSends ?? MAX_DISPATCH_PER_TENANT_PER_RUN, audience.length)

  let coupon: { code: string; type: CouponType; value: number } | null = null
  if (smart.couponId) {
    const c = await prisma.coupon.findFirst({
      where: { id: smart.couponId, tenantId, status: 'ACTIVE' },
      select: { code: true, type: true, value: true },
    })
    if (c) coupon = c
  }

  const topProducts = await loadTopProducts(tenantId)
  const kind = smartKeyToDispatchKind(key)
  const spamDays = settings.spamControlEnabled ? settings.spamControlDays : 3

  let template = smart.messageTemplate
  if (!template && !dryRun) {
    template = await generateDisparoWhatsAppMessage({
      tenantId,
      storeName: tenant.name,
      businessType: tenant.businessType,
      campaignKey: key,
      couponCode: coupon?.code ?? null,
      discountLabel: coupon ? couponLabel(coupon.type, coupon.value) : null,
      menuUrl: buildMenuUrlWithWhatsAppPhone(tenant.slug, 'preview'),
      topProducts,
    })
    await persistSmartTemplate(tenantId, settings, key, template)
  }

  for (const contact of audience.slice(0, maxSends)) {
    if (await wasRecentlyContacted(tenantId, contact.contactId, spamDays)) {
      skipped++
      if (!dryRun) {
        await logMarketingDispatch({
          tenantId,
          kind,
          smartKey: key,
          contactId: contact.contactId,
          phone: contact.phone,
          messageText: '',
          status: 'SKIPPED',
          skipReason: `Intervalo mínimo de ${spamDays} dias`,
        })
      }
      continue
    }

    const menuUrl = buildMenuUrlWithWhatsAppPhone(tenant.slug, contact.contactId)
    const message =
      template && template.length > 20
        ? personalizeTemplate(template, {
            customerName: contact.customerName,
            storeName: tenant.name,
            couponCode: coupon?.code,
            menuUrl,
          })
        : fallbackDisparoMessage({
            tenantId,
            storeName: tenant.name,
            businessType: tenant.businessType,
            campaignKey: key,
            customerName: contact.customerName,
            couponCode: coupon?.code,
            discountLabel: coupon ? couponLabel(coupon.type, coupon.value) : null,
            menuUrl,
          })

    if (dryRun) {
      sent++
      continue
    }

    try {
      const result = smart.imageUrl
        ? await sendWhatsAppImageMessage(tenantId, contact.phone, smart.imageUrl, message)
        : await sendWhatsAppMessage(tenantId, contact.phone, message)
      if (result.success) {
        await logMarketingDispatch({
          tenantId,
          kind,
          smartKey: key,
          contactId: contact.contactId,
          phone: contact.phone,
          messageText: message,
          couponCode: coupon?.code,
          status: 'SENT',
        })
        sent++
      } else {
        await logMarketingDispatch({
          tenantId,
          kind,
          smartKey: key,
          contactId: contact.contactId,
          phone: contact.phone,
          messageText: message,
          status: 'FAILED',
          skipReason: result.error,
        })
        failed++
      }
    } catch (e) {
      await logMarketingDispatch({
        tenantId,
        kind,
        smartKey: key,
        contactId: contact.contactId,
        phone: contact.phone,
        messageText: message,
        status: 'FAILED',
        skipReason: String(e),
      })
      failed++
    }
    await sleep(messageIntervalMs)
  }

  if (!dryRun) {
    await markSmartLastRun(tenantId, settings, key)
  }

  let notice: string | undefined
  if (sent === 0 && skipped > 0 && failed === 0) {
    notice = `Nenhum envio realizado. ${skipped} contato(s) ignorado(s) pelo controle de spam (${spamDays} dias).`
  } else if (sent === 0 && failed > 0) {
    notice = 'Nenhum envio concluído. Verifique a conexão do WhatsApp.'
  }

  return { sent, skipped, failed, notice }
}

async function persistSmartTemplate(
  tenantId: string,
  settings: MarketingDisparosSettings,
  key: SmartCampaignKey,
  template: string
) {
  settings.smart[key].messageTemplate = template
  settings.smart[key].lastRunAt = new Date().toISOString()
  await prisma.tenant.update({
    where: { id: tenantId },
    data: { marketingDisparosSettings: settings as object },
  })
}

async function markSmartLastRun(
  tenantId: string,
  settings: MarketingDisparosSettings,
  key: SmartCampaignKey
) {
  settings.smart[key].lastRunAt = new Date().toISOString()
  await prisma.tenant.update({
    where: { id: tenantId },
    data: { marketingDisparosSettings: settings as object },
  })
}

export async function runAllSmartCampaignsForTenant(tenantId: string): Promise<Record<string, unknown>> {
  const results: Record<string, unknown> = {}
  for (const key of ['newCustomers', 'frequency', 'recovery'] as SmartCampaignKey[]) {
    results[key] = await runSmartCampaignForTenant(tenantId, key)
  }
  return results
}

export async function generateAndSaveSmartTemplate(
  tenantId: string,
  key: SmartCampaignKey
): Promise<string> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      id: true,
      name: true,
      slug: true,
      businessType: true,
      marketingDisparosSettings: true,
    },
  })
  if (!tenant) throw new Error('Loja não encontrada')

  const settings = parseMarketingDisparosSettings(tenant.marketingDisparosSettings)
  const smart = settings.smart[key]
  let coupon: { code: string; type: CouponType; value: number } | null = null
  if (smart.couponId) {
    const c = await prisma.coupon.findFirst({
      where: { id: smart.couponId, tenantId, status: 'ACTIVE' },
      select: { code: true, type: true, value: true },
    })
    if (c) coupon = c
  }

  const topProducts = await loadTopProducts(tenantId)
  const message = await generateDisparoWhatsAppMessage({
    tenantId,
    storeName: tenant.name,
    businessType: tenant.businessType,
    campaignKey: key,
    couponCode: coupon?.code ?? null,
    discountLabel: coupon ? couponLabel(coupon.type, coupon.value) : null,
    menuUrl: buildMenuUrlWithWhatsAppPhone(tenant.slug, 'preview'),
    topProducts,
  })

  settings.smart[key].messageTemplate = message
  await prisma.tenant.update({
    where: { id: tenantId },
    data: { marketingDisparosSettings: settings as object },
  })
  return message
}
