/**
 * Provisiona instância Evolution por tenant (`whatsappClientId` = instanceName).
 */
import { createEvolutionBotClient } from '@/lib/whatsapp/evolution-session'

export interface BotClient {
  id: string
  name: string
  apiKey: string
  isActive: boolean
}

export async function createBotClient(
  _botApiUrl: string,
  name: string,
  tenantId: string,
  _masterKey?: string
): Promise<{ success: boolean; data?: BotClient; error?: string }> {
  return createEvolutionBotClient(name, tenantId)
}
