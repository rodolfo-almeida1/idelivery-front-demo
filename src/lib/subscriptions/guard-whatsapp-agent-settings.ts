import {
  hasCapability,
  minimumTierForCapability,
  type ResolvedPlanCapabilities,
} from '@/lib/subscriptions/plan-capabilities'
import { PlanUpgradeRequiredError } from '@/lib/subscriptions/tenant-capabilities'

const WHATSAPP_AGENT_SETTING_KEYS = [
  'whatsappBotActive',
  'whatsappAgentName',
  'whatsappAgentAvatar',
  'whatsappAgentPersonality',
  'whatsappEmojiUsage',
  'whatsappObjectivePersonality',
  'whatsappAudioResponses',
  'whatsappMenuLinkAsButton',
  'whatsappAdvancedPersonality',
  'whatsappAdvancedPersonalityText',
] as const

/** Bloqueia ativação/configuração do agente IA sem plano Crescimento ou superior. */
export function guardWhatsAppAgentSettingsUpdate(
  caps: ResolvedPlanCapabilities,
  data: Record<string, unknown>
): void {
  if (caps.isLegacyUnrestricted || hasCapability(caps, 'whatsappFullAgent')) return

  const touchingAgent = WHATSAPP_AGENT_SETTING_KEYS.some((key) => data[key] !== undefined)
  if (!touchingAgent) return

  if (data.whatsappBotActive === true) {
    throw new PlanUpgradeRequiredError(
      'whatsappFullAgent',
      minimumTierForCapability('whatsappFullAgent')
    )
  }

  const otherAgentFields = WHATSAPP_AGENT_SETTING_KEYS.filter((key) => key !== 'whatsappBotActive')
  if (otherAgentFields.some((key) => data[key] !== undefined)) {
    throw new PlanUpgradeRequiredError(
      'whatsappFullAgent',
      minimumTierForCapability('whatsappFullAgent')
    )
  }
}
