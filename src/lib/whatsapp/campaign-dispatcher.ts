/**
 * Dispatcher de campanhas promocionais WhatsApp.
 */

import { prisma } from '@/lib/prisma/client'
import { sendWhatsAppMessage, sendWhatsAppImageMessage } from '@/lib/notifications/whatsapp'
import { logMarketingDispatch, wasRecentlyContacted } from '@/lib/marketing/dispatch-log'
import { dispatchMessageIntervalMs, isWithinSendWindow, sleep } from '@/lib/marketing/disparos-safety'
import { parseMarketingDisparosSettings } from '@/lib/marketing/disparos-types'
import {
  filterByAudienceSegment,
  listWhatsAppContactsForMarketing,
  type MarketingAudienceSegment,
} from '@/lib/marketing/segmentation'
import {
  normalizeScheduledAudience,
  normalizeScheduledContentMode,
  type ScheduledCampaignContentMode,
} from '@/lib/marketing/scheduled-campaign-types'
import { randomUUID } from 'crypto'

async function sendCampaignMessage(
  tenantId: string,
  phone: string,
  contentMode: ScheduledCampaignContentMode,
  message: string,
  imageUrl: string | null
): Promise<{ success: boolean; error?: string }> {
  if (contentMode === 'IMAGE' && imageUrl) {
    return sendWhatsAppImageMessage(tenantId, phone, imageUrl)
  }
  if (contentMode === 'IMAGE_TEXT' && imageUrl) {
    return sendWhatsAppImageMessage(tenantId, phone, imageUrl, message)
  }
  return sendWhatsAppMessage(tenantId, phone, message)
}

export async function dispatchCampaign(campaignId: string): Promise<void> {
  const campaign = await prisma.promotionalCampaign.findUnique({
    where: { id: campaignId },
    include: {
      tenant: {
        select: {
          marketingDisparosSettings: true,
          whatsappEnabled: true,
          whatsappBotActive: true,
        },
      },
    },
  })

  if (!campaign) throw new Error(`Campanha ${campaignId} não encontrada.`)
  if (!campaign.tenant.whatsappEnabled || !campaign.tenant.whatsappBotActive) {
    throw new Error('WhatsApp não está conectado ou o bot está pausado.')
  }

  const dispatchSettings = parseMarketingDisparosSettings(campaign.tenant.marketingDisparosSettings)
  const messageIntervalMs = dispatchMessageIntervalMs(dispatchSettings.messageIntervalSeconds)
  const contentMode = normalizeScheduledContentMode(campaign.contentMode)
  const audienceSegment = normalizeScheduledAudience(campaign.audienceSegment) as MarketingAudienceSegment

  if (campaign.status !== 'SCHEDULED' && campaign.status !== 'DRAFT') {
    throw new Error(`Campanha ${campaignId} não está em status DRAFT/SCHEDULED.`)
  }
  if (!isWithinSendWindow()) {
    throw new Error('Disparos permitidos apenas entre 9h e 20h (horário de Brasília).')
  }

  const spamDays = dispatchSettings.spamControlEnabled
    ? dispatchSettings.spamControlDays
    : campaign.minDaysBetweenPromos

  await prisma.promotionalCampaign.update({
    where: { id: campaignId },
    data: { status: 'RUNNING', startedAt: new Date() },
  })

  const cutoffInteraction = new Date(
    Date.now() - campaign.minDaysSinceInteraction * 24 * 60 * 60 * 1000
  )

  const contacts = await listWhatsAppContactsForMarketing(
    campaign.tenantId,
    campaign.maxRecipients ?? 500
  )
  const segmented = filterByAudienceSegment(contacts, audienceSegment, 90)

  // Filtra quem interagiu no WhatsApp dentro do período permitido
  const recentSessions = await prisma.whatsAppAiSession.findMany({
    where: {
      tenantId: campaign.tenantId,
      lastUserMessageAt: { gte: cutoffInteraction },
      contactId: { in: segmented.map((c) => c.contactId) },
    },
    select: { contactId: true },
  })
  const recentSet = new Set(recentSessions.map((s) => s.contactId))
  const eligible = segmented.filter((c) => recentSet.has(c.contactId))

  let sentCount = 0
  let failedCount = 0
  let skippedCount = 0

  for (const contact of eligible) {
    const mem = await prisma.whatsAppCustomerMemory.findUnique({
      where: { tenantId_contactId: { tenantId: campaign.tenantId, contactId: contact.contactId } },
      select: { optedOutPromo: true, phone: true },
    })
    if (mem?.optedOutPromo) {
      await createRecipientLog(campaignId, contact.contactId, mem.phone, 'SKIPPED', 'Opt-out')
      skippedCount++
      continue
    }

    if (await wasRecentlyContacted(campaign.tenantId, contact.contactId, spamDays)) {
      await createRecipientLog(
        campaignId,
        contact.contactId,
        mem?.phone ?? contact.phone,
        'SKIPPED',
        `Intervalo mínimo de ${spamDays} dias`
      )
      skippedCount++
      continue
    }

    const phone = mem?.phone ?? contact.phone

    try {
      const result = await sendCampaignMessage(
        campaign.tenantId,
        phone,
        contentMode,
        campaign.message,
        campaign.imageUrl
      )
      if (result.success) {
        await createRecipientLog(campaignId, contact.contactId, phone, 'SENT')
        await logMarketingDispatch({
          tenantId: campaign.tenantId,
          kind: 'SCHEDULED',
          promotionalCampaignId: campaignId,
          contactId: contact.contactId,
          phone,
          messageText: campaign.message,
          status: 'SENT',
        }).catch(() => {})
        sentCount++
      } else {
        await createRecipientLog(campaignId, contact.contactId, phone, 'FAILED', result.error)
        failedCount++
      }
    } catch (e) {
      await createRecipientLog(campaignId, contact.contactId, phone, 'FAILED', String(e))
      failedCount++
    }

    await sleep(messageIntervalMs)
  }

  await prisma.promotionalCampaign.update({
    where: { id: campaignId },
    data: {
      status: 'COMPLETED',
      completedAt: new Date(),
      sentCount,
      failedCount,
    },
  })
}

async function createRecipientLog(
  campaignId: string,
  contactId: string,
  phone: string | null | undefined,
  status: string,
  failReason?: string | null
) {
  await prisma.promotionalCampaignRecipient
    .create({
      data: {
        id: randomUUID(),
        campaignId,
        contactId,
        phone: phone ?? null,
        status,
        sentAt: status === 'SENT' ? new Date() : null,
        failReason: failReason ?? null,
      },
    })
    .catch(() => {})
}
