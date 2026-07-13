import { getRedis } from '@/lib/redis/client'
import { ConversationSequencer } from '@/lib/whatsapp/runtime-control'

const mem = new ConversationSequencer()
const REDIS_KEY_PREFIX = 'wa:convseq:'

/**
 * Contador monotônico por conversa (`tenantId:contactId`) para descartar respostas obsoletas.
 * Com `REDIS_URL`, vale entre vários workers; sem Redis, mantém o {@link ConversationSequencer} em memória do processo.
 */
export async function conversationSequenceBegin(conversationKey: string): Promise<number> {
  const redis = getRedis()
  if (redis) {
    try {
      const k = `${REDIS_KEY_PREFIX}${conversationKey}`
      const v = await redis.incr(k)
      await redis.expire(k, 86_400)
      return v
    } catch {
      /* memória */
    }
  }
  return mem.begin(conversationKey)
}

export async function conversationSequenceIsLatest(conversationKey: string, seq: number): Promise<boolean> {
  const redis = getRedis()
  if (redis) {
    try {
      const cur = await redis.get(`${REDIS_KEY_PREFIX}${conversationKey}`)
      return Number(cur) === seq
    } catch {
      /* memória */
    }
  }
  return mem.isLatest(conversationKey, seq)
}
