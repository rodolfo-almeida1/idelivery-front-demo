import type { MarketingDispatchKind } from '@prisma/client'
import {
  DEFAULT_DISPATCH_MESSAGE_INTERVAL_SECONDS,
  normalizeDispatchMessageIntervalSeconds,
  type DispatchMessageIntervalSeconds,
} from '@/lib/marketing/disparos-safety'

export type SmartCampaignKey = 'newCustomers' | 'frequency' | 'recovery'

export type SmartCampaignState = {
  enabled: boolean
  couponId?: string | null
  lastRunAt?: string | null
  messageTemplate?: string | null
  imageUrl?: string | null
  inactiveDays?: number
}

export type MarketingDisparosSettings = {
  spamControlEnabled: boolean
  spamControlDays: number
  /** Pausa entre cada número no mesmo disparo (15, 30 ou 45 segundos). */
  messageIntervalSeconds: DispatchMessageIntervalSeconds
  smart: Record<SmartCampaignKey, SmartCampaignState>
}

export const DEFAULT_MARKETING_DISPAROS_SETTINGS: MarketingDisparosSettings = {
  spamControlEnabled: true,
  spamControlDays: 7,
  messageIntervalSeconds: DEFAULT_DISPATCH_MESSAGE_INTERVAL_SECONDS,
  smart: {
    newCustomers: { enabled: false },
    frequency: { enabled: false },
    recovery: { enabled: true, inactiveDays: 90 },
  },
}

export function parseMarketingDisparosSettings(raw: unknown): MarketingDisparosSettings {
  const base: MarketingDisparosSettings = {
    ...DEFAULT_MARKETING_DISPAROS_SETTINGS,
    smart: {
      newCustomers: { ...DEFAULT_MARKETING_DISPAROS_SETTINGS.smart.newCustomers },
      frequency: { ...DEFAULT_MARKETING_DISPAROS_SETTINGS.smart.frequency },
      recovery: { ...DEFAULT_MARKETING_DISPAROS_SETTINGS.smart.recovery },
    },
  }
  if (!raw || typeof raw !== 'object') return base
  const o = raw as Record<string, unknown>
  const smartRaw = o.smart as Record<string, unknown> | undefined

  const parseSmart = (key: SmartCampaignKey): SmartCampaignState => {
    const src = smartRaw?.[key] as Record<string, unknown> | undefined
    const def = base.smart[key]
    return {
      enabled: Boolean(src?.enabled ?? def.enabled),
      couponId: typeof src?.couponId === 'string' ? src.couponId : def.couponId ?? null,
      lastRunAt: typeof src?.lastRunAt === 'string' ? src.lastRunAt : def.lastRunAt ?? null,
      messageTemplate:
        typeof src?.messageTemplate === 'string' ? src.messageTemplate : def.messageTemplate ?? null,
      imageUrl: typeof src?.imageUrl === 'string' && src.imageUrl.trim() ? src.imageUrl : null,
      inactiveDays:
        typeof src?.inactiveDays === 'number'
          ? Math.min(365, Math.max(30, src.inactiveDays))
          : def.inactiveDays ?? 90,
    }
  }

  return {
    spamControlEnabled: Boolean(o.spamControlEnabled ?? base.spamControlEnabled),
    spamControlDays: Math.min(30, Math.max(1, Number(o.spamControlDays ?? base.spamControlDays) || 7)),
    messageIntervalSeconds: normalizeDispatchMessageIntervalSeconds(
      o.messageIntervalSeconds ?? base.messageIntervalSeconds
    ),
    smart: {
      newCustomers: parseSmart('newCustomers'),
      frequency: parseSmart('frequency'),
      recovery: parseSmart('recovery'),
    },
  }
}

export function smartKeyToDispatchKind(key: SmartCampaignKey): MarketingDispatchKind {
  switch (key) {
    case 'newCustomers':
      return 'SMART_NEW_CUSTOMERS'
    case 'frequency':
      return 'SMART_FREQUENCY'
    case 'recovery':
      return 'SMART_INACTIVE_RECOVERY'
  }
}

export const SMART_CAMPAIGN_LABELS: Record<SmartCampaignKey, string> = {
  newCustomers: 'Novos Clientes',
  frequency: 'Aumento de Frequência',
  recovery: 'Recuperação',
}
